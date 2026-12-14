// Trusted local finite experiments. Separate document profile; no legacy changes.
import {validateSpec,reproduceScenario,reproduceLiveScenario,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical,replayBatch} from '../g2/dist/session.js';
import {temporalCheck} from '../temporal/monitor.mjs';
export const VERSION='flow-future-contract-1-preview';
const need=(ok,code)=>{if(!ok)throw Error(code);};
const own=Object.hasOwn;
const eq=(a,b)=>canonical(a)===canonical(b);
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
const int=x=>Number.isSafeInteger(x)&&x>=0;
const scalar=x=>x===null||typeof x==='boolean'||typeof x==='string'&&x.length<=4096||typeof x==='number'&&Number.isFinite(x);
const ident=x=>typeof x==='string'&&/^[A-Za-z_][A-Za-z_0-9]{0,127}$/.test(x);
const RULES=['queue','effects','obligations','candidate-drained'];
export function validate(input,request){
 const {spec,total}=validateSpec(input);need(own(spec,'candidate'),'E_COMPARISON_REQUIRED');need(spec.maxScenarios<=32,'E_FUTURE_DOMAIN');
 canonical(request,100000);const q=structuredClone(request);
 need(keys(q,['rules','probes'])&&Array.isArray(q.rules)&&q.rules.length<=RULES.length&&q.rules.every(x=>RULES.includes(x))&&new Set(q.rules).size===q.rules.length,'E_FUTURE_RULES');
 need(Array.isArray(q.probes)&&q.probes.length<=4&&q.rules.length+q.probes.length>0,'E_FUTURE_PROBES');
 const ids=new Set();for(const p of q.probes){need(keys(p,['id','stages'])&&ident(p.id)&&!ids.has(p.id)&&Array.isArray(p.stages)&&p.stages.length>=1&&p.stages.length<=4,'E_PROBE');ids.add(p.id);let cut=spec.suffix.at(-1).until;
 for(const s of p.stages){need(keys(s,['until','inputs'])&&int(s.until)&&s.until>cut&&Array.isArray(s.inputs)&&s.inputs.length<=32,'E_PROBE_STAGE');
 for(const a of s.inputs){need(a&&int(a.at)&&a.at>cut,'E_PROBE_TIME');if(a.kind==='inject')need(keys(a,['kind','name','args','at'])&&ident(a.name)&&Array.isArray(a.args)&&a.args.length<=32&&a.args.every(scalar),'E_PROBE_INPUT');else need(keys(a,['kind','id','ok','value','at'])&&a.kind==='respond'&&int(a.id)&&typeof a.ok==='boolean'&&scalar(a.value),'E_PROBE_INPUT');}cut=s.until;}}
 return {spec,total,request:q};
}
// Only called for a completed trace at a closed cut. Independent FIFO scan;
// deadlines at the cut are already closed, and hence not outstanding.
export function openObligations(spec,t){
 need(t.position.status==='complete'&&t.position.frontier!==null,'E_OPEN_CUT');const cut=t.position.frontier;
 return spec.requirements.filter(r=>r.scope==='response').map(r=>{
 const pending=[];let head=0;
 for(const z of t.records){if(z.status!=='commit'||!z.state)continue;const at=z.state.time[0];
 while(head<pending.length&&pending[head].deadline<at)head++;
 for(const value of z.outputs??[]){if(value===r.trigger&&at>=r.from&&at<=r.through)pending.push({time:z.state.time,value,deadline:at+r.within});else if(value===r.response&&head<pending.length)head++;}}
 while(head<pending.length&&pending[head].deadline<=cut)head++;
 return {id:r.id,openTriggerWindow:cut<r.through?{from:Math.max(r.from,cut+1),through:r.through}:null,outstanding:pending.slice(head)};
 });
}
function residual(s,t){return {queue:t.finalState.queue,effects:t.finalState.pending??[],obligations:openObligations(s,t)};}
function values(s,state){return Object.fromEntries(s.observe.map(n=>[n,own(state.memory,n)?state.memory[n]:state.derived[n]]));}
function continuation(s,parent,probe){
 const prefixLength=parent.recordCount();const child=parent.forkAtBarrier(probe.stages);const barriers=[];
 while(child.position().status==='paused'){const old=child.position().stage;const pos=child.advanceToBarrier();if(pos.stage!==old)barriers.push({until:pos.frontier,values:values(s,child.state())});}
 const trace=child.trace(),records=trace.records.slice(prefixLength);
 // Only response monitors are re-evaluated here: final/commit predicates keep
 // their original experiment horizon, and state-window monitors are not extended.
 const responses=s.requirements.filter(r=>r.scope==='response').map(r=>temporalCheck(r,trace,null,null,s.observe));
 const observation={responses,status:trace.position.status,diagnostic:trace.position.diagnostic,frontier:trace.position.frontier,barriers,outputs:records.flatMap(r=>(r.outputs??[]).map(value=>({time:r.state.time,value}))),requests:records.flatMap(r=>(r.requests??[]).map(request=>({time:r.state.time,request})))};
 return {trace,observation};
}
function check(id,status,detail){return {id,status,...detail};}
function candidateRequirements(run){const checks=run.summary.checks;return check('candidate-requirements',checks.some(c=>c.status==='fail')?'fail':run.summary.status==='complete'&&checks.every(c=>c.status==='pass')?'pass':'inconclusive',{execution:run.summary.status,checks});}
function row(s,q,i){const r=reproduceLiveScenario(s,i),a=r.baseline,b=r.candidate;const closed=a.summary.status==='complete'&&b.summary.status==='complete';
 const checks=[candidateRequirements(b)];
 const residuals=closed?{baseline:residual(s,a.trace),candidate:residual(s,b.trace)}:null;
 for(const rule of q.rules){if(!closed){checks.push(check(rule,'inconclusive',{reason:'cut-not-closed'}));continue;}
 const before=residuals.baseline,after=residuals.candidate;
 const pass=rule==='candidate-drained'?after.queue.length===0&&after.effects.length===0:eq(before[rule],after[rule]);checks.push(check(rule,pass?'pass':'fail',{reason:pass?'contract-matches':'residual-difference'}));}
 const probes=[];
 if(closed&&q.probes.length){const before=a.session,after=b.session;for(const p of q.probes){const x=continuation(s,before,p).observation,y=continuation(s,after,p).observation;const comparable=x.status==='complete'&&y.status==='complete';const differences=comparable?['barriers','outputs','requests'].filter(k=>!eq(x[k],y[k])):[];const responseFailure=y.responses.some(c=>c.status==='fail');const responseUnknown=y.responses.some(c=>c.status==='inconclusive');
 const executionDifference=x.status==='complete'&&['faulted','rejected'].includes(y.status);if(executionDifference)differences.push('candidate-execution');if(responseFailure)differences.push('candidate-response');
 const status=differences.length?'fail':comparable&&!responseUnknown?'pass':'inconclusive';probes.push({id:p.id,status,differences,baseline:x,candidate:y});}}
 else for(const p of q.probes)probes.push({id:p.id,status:'inconclusive',reason:'cut-not-closed'});
 const all=[...checks,...probes];return {index:i,choices:r.choices,historyComparison:r.comparison.status,cut:{baseline:a.summary.status,candidate:b.summary.status},status:all.some(c=>c.status==='fail')?'fail':all.every(c=>c.status==='pass')?'pass':'inconclusive',checks,residuals,probes};
}
export function analyze(input,request){const {spec:s,total,request:q}=validate(input,request);const visited=Math.min(total,s.maxScenarios),rows=[];
 for(let i=0;i<visited;i++)rows.push(row(s,q,i));
 const passing=rows.filter(r=>r.status==='pass').length,failing=rows.filter(r=>r.status==='fail').length,inconclusive=visited-passing-failing;
 return {version:VERSION,summary:{domainSize:total,visited,unvisited:total-visited,passing,failing,inconclusive,historyUnchanged:rows.filter(r=>r.historyComparison==='unchanged').length,hiddenDifferences:rows.filter(r=>r.historyComparison==='unchanged'&&[...r.checks.filter(c=>c.id!=='candidate-requirements'),...r.probes].some(c=>c.status==='fail')).length,verdict:failing?'violations-found':visited===total&&passing===visited?'all-pass-in-finite-domain':'not-established',globalEquivalenceEstablished:false},rows};
}
export function witness(input,request,index,probeId){const {spec:s,total,request:q}=validate(input,request);need(int(index)&&index<total,'E_INDEX');const r=reproduceScenario(s,index);const p=q.probes.find(p=>p.id===probeId);need(p,'E_PROBE_ID');need(r.baseline.summary.status==='complete'&&r.candidate.summary.status==='complete','E_OPEN_CUT');return {index,probeId,baseline:continuation(s,replayBatch(r.baseline.trace),p),candidate:continuation(s,replayBatch(r.candidate.trace),p)};}
export function encode(input,request,result){const {spec,request:q}=validate(input,request);const text=JSON.stringify({version:VERSION,spec,request:q,result});need(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;}
export function verify(doc,input,request){need(input!==undefined&&request!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');const {spec,request:q}=validate(input,request);need(keys(doc,['version','spec','request','result'])&&doc.version===VERSION&&eq(doc.spec,spec)&&eq(doc.request,q),'E_FUTURE_BINDING');const result=analyze(spec,q);need(eq(doc,JSON.parse(encode(spec,q,result))),'E_FUTURE_EVIDENCE');return {status:'verified',scope:'bound-finite-future-contract-consistency',summary:result.summary};}
