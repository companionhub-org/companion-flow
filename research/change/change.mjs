import {validateSpec,reproduceScenario,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical} from '../g2/dist/session.js';
import {FlowError,ArchiveAbort} from '../g2/dist/kernel.js';
import {isDeepStrictEqual as equal} from 'node:util';
import {sites,apply,EditError} from './ast.mjs';
export const VERSION='flow-structural-change-1-preview';
const need=(v,code)=>{if(!v)throw Error(code);};
const own=Object.hasOwn;
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const ident=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z_0-9]{0,63}$/.test(s);
const eq=(a,b)=>canonical(a)===canonical(b);
const channels=['final','barriers','outputs','outputValues','requests'];
function validate(input,request){const {spec,total}=validateSpec(input);need(!own(spec,'candidate'),'E_SINGLE_PROGRAM');need(total<=spec.maxScenarios&&total<=32,'E_CHANGE_DOMAIN');canonical(request,100000);const q=structuredClone(request);
 need(keys(q,['requirement','target','alternatives','maxCandidates','preserve']),'E_CHANGE_REQUEST');need(spec.requirements.some(r=>r.id===q.requirement),'E_REQUIREMENT');need(sites(spec.baseline).some(s=>eq(s,q.target)),'E_STALE_OR_INVALID_SITE');
 need(Array.isArray(q.alternatives)&&q.alternatives.length>=1&&q.alternatives.length<=8&&Number.isSafeInteger(q.maxCandidates)&&q.maxCandidates>=1&&q.maxCandidates<=8,'E_CHANGE_BUDGET');const ids=new Set(),values=new Set();for(const a of q.alternatives){need(keys(a,['id','replacement'])&&ident(a.id)&&!ids.has(a.id)&&!values.has(canonical(a.replacement)),'E_ALTERNATIVE');ids.add(a.id);values.add(canonical(a.replacement));}
 need(Array.isArray(q.preserve)&&q.preserve.length<=10,'E_PRESERVE');const rules=new Set();for(const p of q.preserve){need(keys(p,['scope','channel'])&&['all','passing'].includes(p.scope)&&channels.includes(p.channel)&&!rules.has(canonical(p)),'E_PRESERVE');rules.add(canonical(p));}return {spec,total,request:q};}
export const passing=r=>r.summary.status==='complete'&&r.summary.checks.every(c=>c.status==='pass');
export const known=r=>r.summary.status==='complete'&&r.summary.checks.every(c=>['pass','fail'].includes(c.status));
export const snapshot=r=>({summary:r.summary,projection:r.projection});
function channel(r,k){return k==='final'?r.summary.final:k==='outputValues'?r.projection.outputs.map(o=>o.value):r.projection[k];}
function triggers(spec,r){return spec.requirements.filter(x=>x.scope==='response').map(x=>({id:x.id,occurrences:r.projection.outputs.filter(o=>o.value===x.trigger&&o.at>=x.from&&o.at<=x.through)}));}
function run(spec,index){return reproduceScenario(spec,index).baseline;}
// The exhaustive and guided evaluators share exactly the same per-scenario policy.
export function assessScenario(s,q,before,r,i,protectedScenario){
 const issues=[];let uncertain=false;
 if(!passing(r)){issues.push({index:i,kind:'requirements-or-execution',status:r.summary.status,checks:r.summary.checks.filter(c=>c.status!=='pass')});if(r.summary.status==='infrastructure-abort'||r.summary.checks.some(c=>c.status==='inconclusive'))uncertain=true;}
 if(protectedScenario&&!eq(before.projection,r.projection))issues.push({index:i,kind:'protected-behavior'});
 for(const rule of q.preserve)if((rule.scope==='all'||protectedScenario)&&!eq(channel(before,rule.channel),channel(r,rule.channel)))issues.push({index:i,kind:'preservation',...rule});
 if(!eq(triggers(s,before),triggers(s,r)))issues.push({index:i,kind:'trigger-history'});
 return {issues,uncertain};
}
export function change(input,request){const {spec:s,total,request:q}=validate(input,request);const original=Array.from({length:total},(_,i)=>run(s,i));const targets=original.flatMap((r,i)=>r.summary.status==='complete'&&r.summary.checks.some(c=>c.id===q.requirement&&c.status==='fail')?[i]:[]);const protectedIndices=original.flatMap((r,i)=>passing(r)?[i]:[]);let termination,selected=null;const trials=[];
 if(!original.every(known))termination='original-not-established';else if(!targets.length)termination='no-target-violation';else for(const a of q.alternatives.slice(0,q.maxCandidates)){
 let source;try{source=apply(s.baseline,q.target,a.replacement);}catch(e){if(!(e instanceof EditError))throw e;trials.push({id:a.id,outcome:'invalid-edit',diagnostic:e.message});continue;}
 let rs;try{rs=Array.from({length:total},(_,i)=>run({...s,baseline:source},i));}catch(e){if(!(e instanceof FlowError)&&!(e instanceof ArchiveAbort))throw e;trials.push({id:a.id,outcome:'not-established',diagnostic:e instanceof FlowError?e.code:e.message});continue;}
 const issues=[];let uncertain=false;
 for(const [i,r] of rs.entries()){
  const a=assessScenario(s,q,original[i],r,i,protectedIndices.includes(i));
  issues.push(...a.issues);uncertain ||= a.uncertain;
 }
 const outcome=issues.length?uncertain?'not-established':'rejected':'accepted';trials.push({id:a.id,outcome,issues,scenariosEvaluated:rs.length});
 if(outcome==='accepted'){selected={id:a.id,source,rows:rs.map(snapshot),witness:{index:targets[0],before:original[targets[0]].trace,after:rs[targets[0]].trace}};termination='accepted-in-finite-domain';break;}
 }
 if(!termination)termination=trials.length<q.alternatives.length?'budget-exhausted':trials.some(t=>t.outcome==='not-established')?'search-not-established':'no-acceptable-candidate-in-list';
 return {version:VERSION,summary:{termination,domainSize:total,protectedScenarios:protectedIndices,targetScenarios:targets,tried:trials.length,untried:q.alternatives.length-trials.length,selected:selected?.id??null,globalCorrectnessEstablished:false},original:original.map(snapshot),trials,selected};}
export function encode(input,request,result){const {spec,request:q}=validate(input,request);const text=JSON.stringify({version:VERSION,spec,request:q,result});need(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;}
export function verify(doc,s,q){need(s!==undefined&&q!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');const a=validate(s,q);need(keys(doc,['version','spec','request','result'])&&doc.version===VERSION&&eq(doc.spec,a.spec)&&eq(doc.request,a.request),'E_CHANGE_BINDING');const r=change(a.spec,a.request);need(equal(doc,JSON.parse(encode(a.spec,a.request,r))),'E_CHANGE_EVIDENCE');return {status:'verified',scope:'bound-finite-structural-change-consistency',summary:r.summary};}
