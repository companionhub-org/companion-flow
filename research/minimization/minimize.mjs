// Deterministic deletion-only reduction of a selected finite scenario.
// Trusted local data; no execution of arbitrary JS or changes to Kernel.
import {validateSpec,reproduceScenario,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical} from '../g2/dist/session.js';
import {isDeepStrictEqual} from 'node:util';
export const VERSION='flow-counterexample-minimization-1-preview';
const ensure=(ok,code)=>{if(!ok)throw Error(code);};
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
function requestFor(s,total,request){
 canonical(request,10000);const r=structuredClone(request);
 ensure(keys(r,['index','target','requirement','maxExecutions']),'E_MIN_REQUEST');
 ensure(integer(r.index,0,total-1)&&integer(r.maxExecutions,1,256),'E_MIN_BUDGET_OR_INDEX');
 ensure(['baseline','candidate','regression'].includes(r.target)&&(r.target==='baseline'||Object.hasOwn(s,'candidate')),'E_MIN_TARGET');
 ensure(s.requirements.some(q=>q.id===r.requirement),'E_MIN_REQUIREMENT');return r;
}
// Use mixed-radix indexing exactly as the public Exploration contract. Fixed
// prefix and base suffix inputs remain immutable. Each selected axis occurrence
// has an identity even when two inputs are structurally identical.
function select(s,index){
 const digits=Array(s.axes.length);let n=index;
 for(let i=digits.length-1;i>=0;i--){digits[i]=n%s.axes[i].choices.length;n=Math.floor(n/s.axes[i].choices.length);}
 const fixed=structuredClone(s);const removable=[];
 fixed.axes.forEach((a,i)=>{const c=a.choices[digits[i]];a.choices=[c];c.inputs.forEach((input,j)=>removable.push({id:`${i}:${j}`,axis:a.name,choice:c.label,stage:a.stage,input:structuredClone(input)}));});
 return {fixed,removable};
}
function restrict(fixed,ids){const s=structuredClone(fixed);const keep=new Set(ids);s.axes.forEach((a,i)=>{a.choices[0].inputs=a.choices[0].inputs.filter((_,j)=>keep.has(`${i}:${j}`));});return s;}
function observe(run,r){const get=k=>{const a=run[k].summary;const c=a.checks.find(x=>x.id===r.requirement);return {execution:a.status,diagnostic:a.diagnostic,status:c.status,reason:c.reason};};
 return { ...(r.target!=='candidate'?{baseline:get('baseline')}:{}), ...(r.target!=='baseline'?{candidate:get('candidate')}:{}) };
}
function decide(obs,r,reason){const target=obs[r.target==='baseline'?'baseline':'candidate'];
 if(Object.values(obs).some(a=>a.execution==='infrastructure-abort'))return 'unknown';
 if(Object.values(obs).some(a=>a.execution!=='complete'))return 'excluded-execution';
 if(r.target==='regression'&&obs.baseline.status!=='pass')return 'not-reproduced';
 return target.status==='fail'&&target.reason===reason?'reproduced':'not-reproduced';
}
/** Deletion-only delta debugging. 1-minimal means no single remaining allowed
 * occurrence can be deleted while retaining the operational target predicate.
 * It does not assert global cardinality minimality, causal necessity, or proof
 * over a different input domain. Budget counts paired scenario evaluations,
 * including the original; individual program runs may be twice that count. */
export function minimize(input,request){
 const {spec:s,total}=validateSpec(input);const r=requestFor(s,total,request);
 const {fixed,removable}=select(s,r.index);let kept=removable.map(x=>x.id);
 const original=reproduceScenario(s,r.index);let best={...original,index:0};
 const origin=observe(original,r);const reason=origin[r.target==='baseline'?'baseline':'candidate'].reason;
 ensure(decide(origin,r,reason)==='reproduced','E_MIN_NO_TARGET_VIOLATION');
 const trials=[];let evaluations=1;let granularity=2;let termination='budget-exhausted';
 while(true){
  if(kept.length===0){termination='one-minimal';break;}
  const chunkSize=Math.ceil(kept.length/granularity);let reduced=false,unknown=false,exhausted=false;
  for(let start=0;start<kept.length;start+=chunkSize){
   if(evaluations>=r.maxExecutions){exhausted=true;break;}
   const removed=kept.slice(start,start+chunkSize);const next=kept.filter(id=>!removed.includes(id));
   // Any unexpected exception stops the run, not a false negative trial.
   const trial=reproduceScenario(restrict(fixed,next),0);evaluations++;
   const observation=observe(trial,r),outcome=decide(observation,r,reason);
   trials.push({removed,outcome,observation});
   if(outcome==='unknown')unknown=true;
   if(outcome==='reproduced'){kept=next;best=trial;granularity=Math.max(2,granularity-1);reduced=true;break;}
  }
  if(reduced)continue;
  if(exhausted)break;
  if(chunkSize===1){termination=unknown?'unresolved-neighbor':'one-minimal';break;}
  granularity=Math.min(kept.length,granularity*2);
 }
 const reducedSpec=restrict(fixed,kept);
 // The original record may have a nonzero domain index; reduced uses index 0. Its trace is still
 // exactly the chosen singleton plan. Do not spend an uncounted extra run.
 const retained=new Set(kept);
 return {version:VERSION,target:{kind:r.target,requirement:r.requirement,reason},
  summary:{originalInputs:removable.length,retainedInputs:kept.length,removedInputs:removable.length-kept.length,evaluations,maxExecutions:r.maxExecutions,termination,globalMinimumEstablished:false,unknownTrials:trials.filter(t=>t.outcome==='unknown').length},
  occurrences:removable,retained:kept,removed:removable.filter(x=>!retained.has(x.id)).map(x=>x.id),trials,original,reducedSpec,reduced:best};
}
export function encode(input,request,result){
 const {spec,total}=validateSpec(input);const r=requestFor(spec,total,request);
 const text=JSON.stringify({version:VERSION,spec,request:r,result});ensure(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;
}
/** Verify both independently supplied spec and request, then all search trials
 * and final traces by deterministic re-execution. Not authenticity. */
export function verifyDocument(doc,trustedSpec,trustedRequest){
 ensure(trustedSpec!==undefined&&trustedRequest!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');
 ensure(keys(doc,['version','spec','request','result'])&&doc.version===VERSION,'E_MIN_DOCUMENT');
 const {spec,total}=validateSpec(trustedSpec);const r=requestFor(spec,total,trustedRequest);
 ensure(canonical(validateSpec(doc.spec).spec)===canonical(spec)&&canonical(requestFor(spec,total,doc.request))===canonical(r),'E_MIN_BINDING');
 const actual=minimize(spec,r);const expected=JSON.parse(encode(spec,r,actual));
 ensure(isDeepStrictEqual(doc,expected),'E_MIN_EVIDENCE');
 return {status:'verified',scope:'bound-deletion-search-consistency',target:actual.target,summary:actual.summary,retained:actual.retained};
}
