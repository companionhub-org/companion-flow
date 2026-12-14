// Finite counterexample-guided enumeration. Trusted local specifications only.
// No grammar pruning, no host code generation, no claim of global correctness.
import {prepare,synthesize} from '../synthesis/synthesis.mjs';
import {apply,EditError} from '../change/ast.mjs';
import {passing,known,snapshot,assessScenario} from '../change/change.mjs';
import {reproduceScenario,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical} from '../g2/dist/session.js';
import {FlowError,ArchiveAbort} from '../g2/dist/kernel.js';
import {isDeepStrictEqual as equal} from 'node:util';
export const VERSION='flow-guided-synthesis-1-preview';
const need=(ok,code)=>{if(!ok)throw Error(code);};
const eq=(a,b)=>canonical(a)===canonical(b);
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
export function guided(input,request){
 const p=prepare(input,request),s=p.spec,q=p.changeRequest;
 const total=s.axes.reduce((n,a)=>n*a.choices.length,1);
 const indices=Array.from({length:total},(_,i)=>i);
 const original=indices.map(i=>reproduceScenario(s,i).baseline);
 const protectedIndices=indices.filter(i=>passing(original[i]));
 const targets=indices.filter(i=>original[i].summary.status==='complete'&&original[i].summary.checks.some(c=>c.id===q.requirement&&c.status==='fail'));
 // Seed is fixed before examining any candidate. Learn only definite failing indices.
 const active=[0],trials=[];let selected=null,termination=null,candidateRuns=0;
 if(!original.every(known))termination='original-not-established';
 else if(!targets.length)termination='no-target-violation';
 else for(const a of q.alternatives){
  const trial={id:a.id,activeBefore:[...active],evaluated:[],outcome:null,witness:null};trials.push(trial);
  let source;
  try{source=apply(s.baseline,q.target,a.replacement);}catch(e){if(!(e instanceof EditError))throw e;trial.outcome='invalid-edit';trial.diagnostic=e.message;continue;}
  const order=[...active,...indices.filter(i=>!active.includes(i))],rows=Array(total);let unresolved=null;
  for(const i of order){
   candidateRuns++;trial.evaluated.push(i);
   let r;
   try{r=reproduceScenario({...s,baseline:source},i).baseline;}
   catch(e){if(!(e instanceof FlowError)&&!(e instanceof ArchiveAbort))throw e;unresolved??={index:i,diagnostic:e instanceof FlowError?e.code:e.message};continue;}
   rows[i]=r;
   const a=assessScenario(s,q,original[i],r,i,protectedIndices.includes(i));
   if(a.uncertain){unresolved??={index:i,issues:a.issues};continue;}
   if(a.issues.length){
    trial.outcome='rejected';trial.witness={index:i,issues:a.issues,before:original[i].trace,after:r.trace};
    if(!active.includes(i))active.push(i);
    break;
   }
  }
  if(trial.outcome==='rejected')continue;
  if(unresolved){trial.outcome='not-established';trial.witness=unresolved;continue;}
  // Acceptance is gated on all indices being evaluated with no mismatch or uncertainty.
  need(trial.evaluated.length===total&&rows.filter(Boolean).length===total,'E_GUIDED_COVERAGE');
  trial.outcome='accepted';selected={id:a.id,source,rows:rows.map(snapshot),witness:{index:targets[0],before:original[targets[0]].trace,after:rows[targets[0]].trace}};
  termination='accepted-in-finite-domain';break;
 }
 const attempted=trials.length,untried=p.grammarSize-attempted,unresolved=trials.filter(t=>t.outcome==='not-established').length;
 if(!termination)termination=untried>0?'budget-exhausted':unresolved?'search-not-established':'no-acceptable-candidate-in-grammar';
 return {version:VERSION,summary:{termination,grammarSize:p.grammarSize,attempted,untried,searchComplete:untried===0,unresolved,domainSize:total,protectedScenarios:protectedIndices,targetScenarios:targets,selected:selected?.id??null,baselineRuns:total,candidateRuns,learnedIndices:active.slice(1),globalCorrectnessEstablished:false},generated:p.changeRequest.alternatives,original:original.map(snapshot),trials,selected};
}
export function encode(input,request,result){const p=prepare(input,request);const text=JSON.stringify({version:VERSION,spec:p.spec,request:p.request,result});need(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;}
export function verify(doc,s,q){
 need(s!==undefined&&q!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');const p=prepare(s,q);
 need(keys(doc,['version','spec','request','result'])&&doc.version===VERSION&&eq(doc.spec,p.spec)&&eq(doc.request,p.request),'E_GUIDED_BINDING');
 const r=guided(p.spec,p.request);need(equal(doc,JSON.parse(encode(p.spec,p.request,r))),'E_GUIDED_EVIDENCE');
 // Second strategy: exhaustive reference evaluates all scenarios for each candidate.
 // This is cross-strategy consistency, not an independent runtime implementation.
 const ref=synthesize(p.spec,p.request);
 need(equal(r.selected,ref.evaluation.selected),'E_GUIDED_REFERENCE');
 return {status:'verified',scope:'bound-guided-and-exhaustive-consistency',summary:r.summary,referenceTermination:ref.summary.termination};
}
