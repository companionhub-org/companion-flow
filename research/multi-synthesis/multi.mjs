// Bounded, atomic multi-site synthesis. Only trusted local JSON data.
import {prepare as prepareSingle} from '../synthesis/synthesis.mjs';
import {apply,sites,EditError} from '../change/ast.mjs';
import {passing,known,snapshot,assessScenario} from '../change/change.mjs';
import {validateSpec,reproduceScenario,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical,parse} from '../g2/dist/session.js';
import {FlowError,ArchiveAbort} from '../g2/dist/kernel.js';
import {isDeepStrictEqual as equal} from 'node:util';
export const VERSION='flow-multi-synthesis-1-preview';
const own=Object.hasOwn,eq=(a,b)=>canonical(a)===canonical(b);
const need=(x,c)=>{if(!x)throw Error(c);};
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const prefix=(a,b)=>a.length<=b.length&&a.every((v,i)=>v===b[i]);
export function prepare(input,request){
 const {spec,total}=validateSpec(input);need(!own(spec,'candidate')&&total<=32&&total<=spec.maxScenarios,'E_MULTI_DOMAIN');
 canonical(request,100000);const q=structuredClone(request);
 need(keys(q,['requirement','sites','maxCandidates','preserve'])&&int(q.maxCandidates,1,64)&&Array.isArray(q.sites)&&int(q.sites.length,2,3),'E_MULTI_REQUEST');
 const pools=q.sites.map(site=>{need(keys(site,['target','grammar','maxAlternatives']),'E_MULTI_SITE');const p=prepareSingle(spec,{requirement:q.requirement,target:site.target,grammar:site.grammar,maxCandidates:site.maxAlternatives,preserve:q.preserve});return {target:site.target,grammarSize:p.grammarSize,alternatives:p.changeRequest.alternatives.map(a=>a.replacement)};});
 for(let i=0;i<pools.length;i++)for(let j=0;j<i;j++){const a=pools[i].target.path,b=pools[j].target.path;need(!prefix(a,b)&&!prefix(b,a),'E_OVERLAPPING_SITES');}
 return {spec,request:q,total,pools,poolSize:pools.reduce((n,p)=>n*(p.alternatives.length+1),1)-1,poolCoversGrammar:pools.every(p=>p.grammarSize===p.alternatives.length)};
}
// Deterministic order: number of edits, then lexicographic site subset, then per-site enumeration.
function* sets(pools){
 function* choose(start,left,chosen){if(!left){yield chosen;return;}for(let i=start;i<=pools.length-left;i++)yield* choose(i+1,left-1,[...chosen,i]);}
 function* product(chosen,pos,edits){if(pos===chosen.length){yield edits;return;}const site=chosen[pos];for(let j=0;j<pools[site].alternatives.length;j++)yield* product(chosen,pos+1,[...edits,{site,alternative:j}]);}
 for(let k=1;k<=pools.length;k++)for(const subset of choose(0,k,[]))yield* product(subset,0,[]);
}
// Pure operation. No intermediate program is executed or committed. Reject overlapping or stale paths.
export function applySet(source,edits){
 canonical(edits,100000);need(Array.isArray(edits)&&int(edits.length,1,3),'E_EDIT_SET');
 const available=sites(source);for(const e of edits)need(keys(e,['target','replacement'])&&available.some(s=>eq(s,e.target)),'E_STALE_OR_INVALID_SITE');
 for(let i=0;i<edits.length;i++)for(let j=0;j<i;j++){const a=edits[i].target.path,b=edits[j].target.path;need(!prefix(a,b)&&!prefix(b,a),'E_OVERLAPPING_SITES');}
 const expected=parse(source);let changed=source;
 for(const e of edits){changed=apply(changed,e.target,e.replacement);let obj=expected;for(const k of e.target.path.slice(0,-1))obj=obj[k];obj[e.target.path.at(-1)]=structuredClone(e.replacement);}
 need(eq(parse(changed),expected),'E_MULTI_ROUNDTRIP');return changed;
}
function search(p,exhaustive){
 const {spec:s,request:q,total,pools}=p,indices=Array.from({length:total},(_,i)=>i);
 const original=indices.map(i=>reproduceScenario(s,i).baseline),protectedIndices=indices.filter(i=>passing(original[i])),targets=indices.filter(i=>original[i].summary.status==='complete'&&original[i].summary.checks.some(c=>c.id===q.requirement&&c.status==='fail'));
 const active=[0],trials=[],seen=new Map();let termination=null,selected=null,candidateRuns=0,duplicates=0;
 if(!original.every(known))termination='original-not-established';else if(!targets.length)termination='no-target-violation';
 else for(const set of sets(pools)){
  if(trials.length===q.maxCandidates)break;
  const id=trials.length+1,trial={id,edits:set,activeBefore:exhaustive?[]:[...active],evaluated:[],outcome:null,witness:null};trials.push(trial);
  let source;
  try{source=applySet(s.baseline,set.map(e=>({target:pools[e.site].target,replacement:pools[e.site].alternatives[e.alternative]})));}
  catch(e){if(!(e instanceof EditError))throw e;trial.outcome='invalid-edit';trial.diagnostic=e.message;continue;}
  // Exact normalized full-source identity only. No observational or algebraic merging.
  if(seen.has(source)){duplicates++;trial.outcome='duplicate';trial.duplicateOf=seen.get(source);continue;}seen.set(source,id);
  const order=exhaustive?indices:[...active,...indices.filter(i=>!active.includes(i))],rows=Array(total);let failure=null,uncertain=null;
  for(const i of order){
   candidateRuns++;trial.evaluated.push(i);let r;
   try{r=reproduceScenario({...s,baseline:source},i).baseline;}
   catch(e){if(!(e instanceof FlowError)&&!(e instanceof ArchiveAbort))throw e;uncertain??={index:i,diagnostic:e instanceof FlowError?e.code:e.message};continue;}
   rows[i]=r;const a=assessScenario(s,q,original[i],r,i,protectedIndices.includes(i));
   if(a.uncertain){uncertain??={index:i,issues:a.issues};continue;}
   if(a.issues.length){failure??={index:i,issues:a.issues};if(!active.includes(i)&&!exhaustive)active.push(i);if(!exhaustive)break;}
  }
  if(failure){trial.outcome='rejected';trial.witness=failure;continue;}
  if(uncertain){trial.outcome='not-established';trial.witness=uncertain;continue;}
  need(trial.evaluated.length===total&&rows.filter(Boolean).length===total,'E_MULTI_COVERAGE');
  trial.outcome='accepted';selected={id,edits:set,source,rows:rows.map(snapshot),witness:{index:targets[0],before:original[targets[0]].trace,after:rows[targets[0]].trace}};termination='accepted-in-finite-domain';break;
 }
 const untried=p.poolSize-trials.length,unresolved=trials.filter(t=>t.outcome==='not-established').length;
 if(!termination)termination=untried?'budget-exhausted':unresolved?'search-not-established':'no-acceptable-candidate-in-pool';
 return {version:VERSION,summary:{termination,domainSize:total,poolSize:p.poolSize,poolCoversGrammar:p.poolCoversGrammar,attempted:trials.length,untried,poolExhausted:untried===0,unresolved,duplicates,protectedScenarios:protectedIndices,targetScenarios:targets,selected:selected?.id??null,baselineRuns:total,candidateRuns,learnedIndices:active.slice(1),globalCorrectnessEstablished:false},pools,original:original.map(snapshot),trials,selected};
}
export function synthesize(s,q){return search(prepare(s,q),false);}
export function reference(s,q){return search(prepare(s,q),true);}
export function encode(s,q,result){const p=prepare(s,q);const text=JSON.stringify({version:VERSION,spec:p.spec,request:p.request,result});need(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;}
export function verify(doc,s,q){need(s!==undefined&&q!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');const p=prepare(s,q);need(keys(doc,['version','spec','request','result'])&&doc.version===VERSION&&eq(doc.spec,p.spec)&&eq(doc.request,p.request),'E_MULTI_BINDING');const r=search(p,false);need(equal(doc,JSON.parse(encode(s,q,r))),'E_MULTI_EVIDENCE');const ref=search(p,true);need(equal(r.selected,ref.selected)&&r.summary.termination===ref.summary.termination&&equal(r.trials.map(t=>t.outcome),ref.trials.map(t=>t.outcome)),'E_MULTI_REFERENCE');return {status:'verified',scope:'bound-multi-site-and-exhaustive-consistency',summary:r.summary,referenceCandidateRuns:ref.summary.candidateRuns};}
// Reconstruct a concrete rejection; this reruns the trusted search, never trusts a supplied transcript.
export function witness(s,q,id){const p=prepare(s,q),r=search(p,false),t=r.trials.find(t=>t.id===id);need(t?.outcome==='rejected','E_NOT_REJECTED');const source=applySet(p.spec.baseline,t.edits.map(e=>({target:p.pools[e.site].target,replacement:p.pools[e.site].alternatives[e.alternative]})));const i=t.witness.index,before=reproduceScenario(p.spec,i).baseline,after=reproduceScenario({...p.spec,baseline:source},i).baseline;const a=assessScenario(p.spec,p.request,before,after,i,passing(before));need(!a.uncertain&&equal(a.issues,t.witness.issues),'E_WITNESS');return {id,index:i,issues:a.issues,before:before.trace,after:after.trace};}
