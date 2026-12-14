// Finite, deterministic enumeration on the existing G2 profile. Trusted local JSON only.
import {BatchSession,parse,canonical} from '../g2/dist/session.js';
import {isDeepStrictEqual} from 'node:util';
import {indexPrefixes,PrefixCache} from './prefix-cache.mjs';
import {temporalCheck} from '../temporal/monitor.mjs';
export const VERSION='flow-exploration-1-preview';
export const DOCUMENT='flow-exploration-document-1-preview';
export const TEMPORAL_VERSION='flow-exploration-2-preview';
export const TEMPORAL_DOCUMENT='flow-exploration-document-2-preview';
export const STATE_VERSION='flow-exploration-3-preview';
export const STATE_DOCUMENT='flow-exploration-document-3-preview';
const documentVersion=s=>s.version===STATE_VERSION?STATE_DOCUMENT:s.version===TEMPORAL_VERSION?TEMPORAL_DOCUMENT:DOCUMENT;
export const MAX_BYTES=40_000_000;
const ceilings={fuel:100000,perTransaction:10000,queue:1000,microstep:1000,string:4096,journal:256,outputs:1000,recordChars:100000,historyChars:1000000,programChars:100000,stateChars:100000,pendingEffects:128,outputChars:100000};
const own=(o,k)=>Object.hasOwn(o,k);
const eq=(a,b)=>canonical(a)===canonical(b);
const ident=x=>typeof x==='string'&&x.length<=128&&/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(x);
const integer=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const scalar=x=>x===null||typeof x==='boolean'||typeof x==='string'&&x.length<=4096||typeof x==='number'&&Number.isFinite(x);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function need(ok,path,msg){if(!ok)throw new Error(`E_SPEC ${path}: ${msg}`);}
function fields(o,required,optional,path){need(object(o)&&required.every(k=>own(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k)),path,'invalid fields');}
function array(a,min,max,path){need(Array.isArray(a)&&a.length>=min&&a.length<=max,path,`expected ${min}..${max} elements`);}
function inputs(a,prev,path){array(a,0,32,path);for(const v of a){need(object(v),path,'input object');if(v.kind==='inject'){fields(v,['kind','name','args','at'],[],path);need(ident(v.name)&&Array.isArray(v.args)&&v.args.every(scalar),path,'invalid inject');}else{fields(v,['kind','id','ok','value','at'],[],path);need(v.kind==='respond'&&integer(v.id)&&typeof v.ok==='boolean'&&scalar(v.value),path,'invalid respond');}need(integer(v.at)&&v.at>prev,path,'input at or before closed barrier');}}
function stages(p,prev,path){array(p,1,8,path);for(const s of p){fields(s,['until','inputs'],[],path);need(integer(s.until)&&s.until>prev,path,'nonincreasing barriers');inputs(s.inputs,prev,path);prev=s.until;}return prev;}
function operand(o,names,path){need(object(o),path,'operand object');if(own(o,'ref')){fields(o,['ref'],[],path);need(names.has(o.ref),path,'unknown public reference');}else{fields(o,['lit'],[],path);need(scalar(o.lit),path,'scalar literal');}}
function predicate(p,names,scope,depth=0){const path='requirements.predicate';need(depth<=8&&object(p),path,'invalid predicate/depth');if(own(p,'all')||own(p,'any')){const k=own(p,'all')?'all':'any';fields(p,[k],[],path);array(p[k],1,8,path);p[k].forEach(q=>predicate(q,names,scope,depth+1));}else if(own(p,'not')){fields(p,['not'],[],path);predicate(p.not,names,scope,depth+1);}else if(own(p,'quiescent')){fields(p,['quiescent'],[],path);need(scope==='final'&&typeof p.quiescent==='boolean',path,'quiescence is final-only');}else{fields(p,['op','left','right'],[],path);need(['eq','lt','lte','gt','gte'].includes(p.op),path,'invalid operator');operand(p.left,names,path);operand(p.right,names,path);}}
export function validateSpec(input){
 canonical(input,250000);const s=structuredClone(input);
 fields(s,['version','baseline','prefix','suffix','axes','observe','requirements','maxScenarios','maxWitnesses'],['candidate','limits','capabilities'],'$');
 need([VERSION,TEMPORAL_VERSION,STATE_VERSION].includes(s.version),'version','unsupported');
 for(const k of ['baseline','candidate'])if(own(s,k))need(typeof s[k]==='string'&&s[k].length<=100000,k,'invalid source');
 const cut=stages(s.prefix,-1,'prefix');stages(s.suffix,cut,'suffix');
 array(s.axes,1,6,'axes');let total=1;const axes=new Set();
 for(const a of s.axes){fields(a,['name','stage','choices'],[],'axis');need(ident(a.name)&&!axes.has(a.name)&&integer(a.stage,0,s.suffix.length-1),'axis','invalid name/stage');axes.add(a.name);array(a.choices,1,32,'choices');total*=a.choices.length;need(total<=1000000,'axes','domain exceeds 1M combinations');const labels=new Set();for(const c of a.choices){fields(c,['label','inputs'],[],'choice');need(ident(c.label)&&!labels.has(c.label),'choice','invalid or repeated label');labels.add(c.label);inputs(c.inputs,a.stage===0?cut:s.suffix[a.stage-1].until,'choice.inputs');}}
 array(s.observe,1,16,'observe');const names=new Set(s.observe);need(names.size===s.observe.length&&s.observe.every(ident),'observe','invalid or duplicate public name');
 array(s.requirements,1,16,'requirements');const ids=new Set();for(const r of s.requirements){
  need(object(r)&&ident(r.id)&&!ids.has(r.id),'requirement','invalid id');ids.add(r.id);
  if(['commits','final'].includes(r.scope)){fields(r,['id','scope','predicate'],[],'requirement');predicate(r.predicate,names,r.scope);}
  else {need([TEMPORAL_VERSION,STATE_VERSION].includes(s.version),'requirement','temporal scope requires version 2 or 3');
    need(s.version===STATE_VERSION?r.scope!=='always':!['always_state','always_commits'].includes(r.scope),'requirement','explicit always scope requires version 3; version 3 forbids ambiguous always');
    if(['eventually','always','always_state','always_commits'].includes(r.scope)){fields(r,['id','scope','from','through','predicate'],[],'requirement');predicate(r.predicate,names,r.scope);}
    else {need(r.scope==='response','requirement','invalid scope');fields(r,['id','scope','from','through','within','trigger','response'],[],'requirement');need(integer(r.within)&&scalar(r.trigger)&&scalar(r.response)&&r.trigger!==r.response&&integer(r.through)&&r.within<=Number.MAX_SAFE_INTEGER-r.through,'requirement','invalid response markers or deadline');}
    need(integer(r.from)&&integer(r.through)&&r.from<=r.through,'requirement','invalid window');
  }
 }
 need(integer(s.maxScenarios,1,128)&&integer(s.maxWitnesses,0,3),'budget','invalid scenario/witness cap');
 if(own(s,'limits')){need(object(s.limits),'limits','object required');for(const [k,v] of Object.entries(s.limits))need(own(ceilings,k)&&integer(v,1,ceilings[k]),'limits','invalid or over ceiling');}
 if(own(s,'capabilities')){need(object(s.capabilities),'capabilities','object required');for(const [k,v] of Object.entries(s.capabilities))need(ident(k)&&['scalar','number','string','boolean','null'].includes(v),'capabilities','invalid grant');}
 return {spec:s,total};
}
// Lexicographic mixed-radix enumeration, last axis fastest. No random sampling or reduction.
function selection(s,index){const indices=Array(s.axes.length);let n=index;for(let i=indices.length-1;i>=0;i--){indices[i]=n%s.axes[i].choices.length;n=Math.floor(n/s.axes[i].choices.length);}const suffix=structuredClone(s.suffix);const choices=s.axes.map((a,i)=>{const c=a.choices[indices[i]];suffix[a.stage].inputs.push(...structuredClone(c.inputs));return {axis:a.name,label:c.label};});return {index,choices,suffix};}
function publicValues(state,names){return Object.fromEntries(names.map(n=>[n,own(state.memory,n)?state.memory[n]:state.derived[n]]));}
function runToEnd(session,names,slice){const barriers=[];while(session.position().status==='paused'){const before=session.position(); // Stop at each barrier, even when caller groups work into larger scheduling slices.
 const after=session.advanceToBarrier(slice);if(after.stage!==before.stage)barriers.push({until:after.frontier,values:publicValues(session.state(),names)});
 }return barriers;}
function createParent(source,s,slice){const p=parse(source);for(const n of s.observe)need(own(p.signals,n)||p.derives.some(d=>d.name===n),'observe',`missing public name ${n}`);const session=new BatchSession(p,s.prefix,{...ceilings,...s.limits},s.capabilities??{});const barriers=runToEnd(session,s.observe,slice);return {session,barriers,trace:session.trace()};}
// Strong Kleene Boolean semantics; null means incomparable (not a false assertion).
function evaluatePredicate(p,values,state){
 if(own(p,'all')){const xs=p.all.map(q=>evaluatePredicate(q,values,state));return xs.includes(false)?false:xs.includes(null)?null:true;}
 if(own(p,'any')){const xs=p.any.map(q=>evaluatePredicate(q,values,state));return xs.includes(true)?true:xs.includes(null)?null:false;}
 if(own(p,'not')){const v=evaluatePredicate(p.not,values,state);return v===null?null:!v;}
 if(own(p,'quiescent'))return (state.queue.length===0&&(state.pending??[]).length===0)===p.quiescent;
 const get=o=>own(o,'ref')?values[o.ref]:o.lit;const a=get(p.left),b=get(p.right);if(p.op==='eq')return a===b;
 if(typeof a!=='number'||typeof b!=='number')return null;
 return p.op==='lt'?a<b:p.op==='lte'?a<=b:p.op==='gt'?a>b:a>=b;
}
function requirements(s,t){return s.requirements.map(r=>{
 if(['eventually','always','always_state','always_commits','response'].includes(r.scope))return temporalCheck(r,t,publicValues,evaluatePredicate,s.observe);
 const complete=t.position.status==='complete';const samples=r.scope==='final'?(complete?[{record:null,state:t.finalState}]:[]):t.records.flatMap((z,i)=>z.status==='commit'&&z.state?[{record:i,state:z.state}]:[]);
 let observed=0,unknown=0;
 for(const {record,state} of samples){const values=publicValues(state,s.observe);observed++;const value=evaluatePredicate(r.predicate,values,state);
 if(value===null)unknown++;
 if(value===false)return {id:r.id,status:'fail',reason:'observed-violation',observed,unknown,counterexample:{record,time:state.time,values,queued:state.queue.length,pending:(state.pending??[]).length}};}
 const pass=complete&&observed>0&&unknown===0;
 return {id:r.id,status:pass?'pass':'inconclusive',reason:pass?'all-selected-observations-match':unknown?'incomparable-operand':'incomplete-or-empty-observations',observed,unknown,counterexample:null};
});}
function result(s,parent,suffix,slice,live=false){let session=parent.session,t=parent.trace,barriers=parent.barriers,executed=false;if(parent.session.position().status==='complete'){const child=parent.session.forkAtBarrier(suffix);barriers=[...barriers,...runToEnd(child,s.observe,slice)];t=child.trace();session=child;executed=true;}
 const checks=requirements(s,t);const summary={executed,status:t.position.status,diagnostic:t.position.diagnostic,frontier:t.position.frontier,final:publicValues(t.finalState,s.observe),queued:t.finalState.queue.length,pending:(t.finalState.pending??[]).length,checks};
 const projection={barriers,outputs:t.records.flatMap(r=>(r.outputs??[]).map(value=>({at:r.state.time[0],value}))),requests:t.records.flatMap(r=>(r.requests??[]).map(q=>({at:r.state.time[0],capability:q.capability,payload:q.payload})))};
 return {trace:t,summary,projection,...(live?{session}:{})};}
function compare(a,b){const newViolations=[],resolvedViolations=[];for(let i=0;i<a.summary.checks.length;i++){const x=a.summary.checks[i],y=b.summary.checks[i];if(x.status==='pass'&&y.status==='fail')newViolations.push(x.id);if(x.status==='fail'&&y.status==='pass')resolvedViolations.push(x.id);}
 const comparable=a.summary.status==='complete'&&b.summary.status==='complete';const differences=comparable?Object.keys(a.projection).filter(k=>!eq(a.projection[k],b.projection[k])):[];
 if(comparable&&a.summary.checks.some((c,i)=>c.status!==b.summary.checks[i].status))differences.push('requirements');
 return {status:comparable?(differences.length?'changed':'unchanged'):'indeterminate',differences,newViolations,resolvedViolations,newExecutionFailure:a.summary.status==='complete'&&b.summary.status!=='complete',resolvedExecutionFailure:a.summary.status!=='complete'&&b.summary.status==='complete'};}
function totals(rows,k,unvisited){const a=rows.map(r=>r[k]);const counts={visited:a.length,branchesExecuted:a.filter(x=>x.executed).length,complete:a.filter(x=>x.status==='complete').length,faulted:a.filter(x=>x.status==='faulted').length,rejected:a.filter(x=>x.status==='rejected').length,archiveAbort:a.filter(x=>x.status==='infrastructure-abort').length,violating:a.filter(x=>x.checks.some(c=>c.status==='fail')).length,passing:a.filter(x=>x.status==='complete'&&x.checks.every(c=>c.status==='pass')).length};return {...counts,verdict:counts.violating?'violations-found':unvisited===0&&counts.passing===a.length?'all-pass-in-finite-domain':'not-established'};}
function exploreImpl(input,slice,shared){const {spec:s,total}=validateSpec(input);need(integer(slice,1,10000),'slice','invalid');const baseline=createParent(s.baseline,s,slice),candidate=own(s,'candidate')?createParent(s.candidate,s,slice):null;const rows=[],witnesses=[];let interestingCount=0;const selected=Math.min(total,s.maxScenarios);
 const paths=shared&&s.suffix.length>1?indexPrefixes(selected,i=>selection(s,i)):null;
 const caches=paths?[new PrefixCache(paths),new PrefixCache(paths)]:null;
 const extend=(parent,stages)=>{const session=parent.session.forkAtBarrier(stages);const barriers=[...parent.barriers,...runToEnd(session,s.observe,slice)];return {session,barriers};};
 const finish=(parent,suffix)=>result(s,parent,suffix,slice);
 const run=(parent,suffix,i,k)=>caches?caches[k].continue(i,parent,suffix,extend,finish):finish(parent,suffix);
 for(let i=0;i<selected;i++){const {choices,suffix}=selection(s,i);const a=run(baseline,suffix,i,0),b=candidate?run(candidate,suffix,i,1):null;const row={index:i,choices,baseline:a.summary,...(b?{candidate:b.summary,comparison:compare(a,b)}:{})};rows.push(row);
 const runs=[a,b].filter(Boolean);const rank=b&&row.comparison.newViolations.length?1:b&&row.comparison.newExecutionFailure?2:runs.some(x=>x.summary.checks.some(c=>c.status==='fail'))?3:runs.some(x=>x.summary.status!=='complete'||x.summary.checks.some(c=>c.status!=='pass'))?4:b&&(row.comparison.status!=='unchanged'||row.comparison.resolvedViolations.length)?5:0;
 if(rank){interestingCount++;if(s.maxWitnesses>0&&(witnesses.length<s.maxWitnesses||rank<witnesses.at(-1).rank)){witnesses.push({rank,index:i,choices,suffix,baseline:a.trace,...(b?{candidate:b.trace}:{})});witnesses.sort((x,y)=>x.rank-y.rank||x.index-y.index);if(witnesses.length>s.maxWitnesses)witnesses.pop();}}}

 const unvisited=total-selected;const summary={domainSize:total,visited:selected,unvisited,enumerationComplete:unvisited===0,interestingScenarios:interestingCount,witnessesRetained:witnesses.length,witnessesOmitted:interestingCount-witnesses.length,baseline:totals(rows,'baseline',unvisited)};
 if(candidate){const cs=rows.map(r=>r.comparison);Object.assign(summary,{candidate:totals(rows,'candidate',unvisited),comparison:{unchanged:cs.filter(c=>c.status==='unchanged').length,changed:cs.filter(c=>c.status==='changed').length,indeterminate:cs.filter(c=>c.status==='indeterminate').length,newViolationScenarios:cs.filter(c=>c.newViolations.length).length,resolvedViolationScenarios:cs.filter(c=>c.resolvedViolations.length).length,newExecutionFailures:cs.filter(c=>c.newExecutionFailure).length,resolvedExecutionFailures:cs.filter(c=>c.resolvedExecutionFailure).length}});}
 return {version:s.version,summary,rows,witnesses,prefixes:{baseline:baseline.trace,...(candidate?{candidate:candidate.trace}:{})}};
}
// Keep the original execution strategy as the reference verifier and fallback.
export function explore(input,slice=64){return exploreImpl(input,slice,false);}
// Same evidence schema and result, with exact stage-prefix reuse.
export function exploreShared(input,slice=64){return exploreImpl(input,slice,true);}
/** Reconstruct one indexed combination, even if a previous bounded enumeration omitted it.
 * This is a new execution, not a claim that the earlier report visited the index. */
export function reproduceScenario(input,index,slice=64){return reproduce(input,index,slice,false);}
// Trusted sessions produced by this very execution; never restore from external traces.
export function reproduceLiveScenario(input,index,slice=64){return reproduce(input,index,slice,true);}
function reproduce(input,index,slice,live){
 const {spec:s,total}=validateSpec(input);need(integer(index,0,total-1),'index','outside finite domain');need(integer(slice,1,10000),'slice','invalid');
 const {choices,suffix}=selection(s,index);
 const a=result(s,createParent(s.baseline,s,slice),suffix,slice,live);
 const b=own(s,'candidate')?result(s,createParent(s.candidate,s,slice),suffix,slice,live):null;
 return {version:s.version,index,choices,suffix,baseline:a,...(b?{candidate:b,comparison:compare(a,b)}:{})};
}
export function encode(input,result){const {spec}=validateSpec(input);const text=JSON.stringify({version:documentVersion(spec),spec,result});if(Buffer.byteLength(text,'utf8')>MAX_BYTES)throw new Error('E_EVIDENCE_SIZE');return text;}
// Full consistency check, pinned to an external specification. Not authenticity or formal proof.
export function verifyDocument(doc,trustedSpec){if(trustedSpec===undefined)throw new Error('E_EXPECTED_SPEC');fields(doc,['version','spec','result'],[],'document');if(doc.version!==documentVersion(validateSpec(trustedSpec).spec)||!eq(validateSpec(doc.spec).spec,validateSpec(trustedSpec).spec))throw new Error('E_SPEC_BINDING');const actual=explore(trustedSpec);const expected=JSON.parse(encode(trustedSpec,actual));if(!isDeepStrictEqual(doc,expected))throw new Error('E_EVIDENCE');return {status:'verified',scope:'finite-experiment-consistency',summary:actual.summary};}
