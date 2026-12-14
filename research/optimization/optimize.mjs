// Bounded Pareto search over atomic repair sets. Trusted local data only.
import {prepare as prepareMulti,applySet} from '../multi-synthesis/multi.mjs';
import {EditError} from '../change/ast.mjs';
import {passing,known,assessScenario} from '../change/change.mjs';
import {reproduceScenario,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical} from '../g2/dist/session.js';
import {FlowError,ArchiveAbort} from '../g2/dist/kernel.js';
import {isDeepStrictEqual as equal} from 'node:util';
export const VERSION='flow-behavioral-optimization-1-preview';
const need=(x,c)=>{if(!x)throw Error(c);};
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const eq=(a,b)=>canonical(a)===canonical(b);
export function prepare(s,input){
 canonical(input,150000);const request=structuredClone(input);
 need(keys(request,['search','objectives']),'E_OPT_REQUEST');
 const p=prepareMulti(s,request.search),os=request.objectives;
 need(Array.isArray(os)&&os.length>=1&&os.length<=4,'E_OPT_OBJECTIVES');
 const ids=new Set();for(const o of os){
  need(keys(o,['id','direction','aggregate','metric'])&&typeof o.id==='string'&&/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/.test(o.id)&&!ids.has(o.id),'E_OPT_OBJECTIVE');ids.add(o.id);
  need(['min','max'].includes(o.direction)&&['min','max','sum'].includes(o.aggregate),'E_OPT_AGGREGATE');
  const m=o.metric;need((keys(m,['kind','name'])&&m.kind==='final'&&p.spec.observe.includes(m.name))||(keys(m,['kind'])&&['outputCount','lastOutputTime'].includes(m.kind)),'E_OPT_METRIC');
 }
 return {...p,request,objectives:os,search:p.request};
}
// Same enumeration as multi-synthesis: cardinality, site subset, alternatives.
function* sets(pools){
 function* choose(start,left,chosen){if(!left){yield chosen;return;}for(let i=start;i<=pools.length-left;i++)yield* choose(i+1,left-1,[...chosen,i]);}
 function* product(chosen,pos,edits){if(pos===chosen.length){yield edits;return;}const site=chosen[pos];for(let j=0;j<pools[site].alternatives.length;j++)yield* product(chosen,pos+1,[...edits,{site,alternative:j}]);}
 for(let k=1;k<=pools.length;k++)for(const subset of choose(0,k,[]))yield* product(subset,0,[]);
}
function score(rows,os){
 const values=[],undefinedObjectives=[];
 for(const o of os){const m=o.metric;const xs=rows.map(r=>m.kind==='final'?r.summary.final[m.name]:m.kind==='outputCount'?r.projection.outputs.length:r.projection.outputs.at(-1)?.at);
  let v=null;if(xs.every(x=>typeof x==='number'&&Number.isFinite(x))){const x=o.aggregate==='min'?Math.min(...xs):o.aggregate==='max'?Math.max(...xs):xs.reduce((a,b)=>a+b,0);if(Number.isFinite(x))v=Object.is(x,-0)?0:x;}
  if(v===null)undefinedObjectives.push(o.id);values.push(v);
 }
 return {values,undefinedObjectives};
}
// Equal vectors do not dominate each other. Retain every distinct feasible program on the front.
export function dominates(a,b,os){let strict=false;for(let i=0;i<os.length;i++){const x=a[i],y=b[i];if(os[i].direction==='min'?x>y:x<y)return false;if(x!==y)strict=true;}return strict;}
export function pareto(candidates,os){return candidates.filter(a=>!candidates.some(b=>dominates(b.values,a.values,os)));}
function search(p,exhaustive){
 const {spec:s,search:q,total,pools,objectives:os}=p,indices=Array.from({length:total},(_,i)=>i);
 const original=indices.map(i=>reproduceScenario(s,i).baseline),protectedIndices=indices.filter(i=>passing(original[i])),targets=indices.filter(i=>original[i].summary.status==='complete'&&original[i].summary.checks.some(c=>c.id===q.requirement&&c.status==='fail'));
 const active=[0],trials=[],seen=new Map(),ranked=[];let termination=null,candidateRuns=0;
 if(!original.every(known))termination='original-not-established';else if(!targets.length)termination='no-target-violation';
 else for(const set of sets(pools)){
  if(trials.length===q.maxCandidates)break;
  const id=trials.length+1,t={id,edits:set,evaluated:[],outcome:null};trials.push(t);let source;
  try{source=applySet(s.baseline,set.map(e=>({target:pools[e.site].target,replacement:pools[e.site].alternatives[e.alternative]})));}
  catch(e){if(!(e instanceof EditError))throw e;t.outcome='invalid-edit';t.diagnostic=e.message;continue;}
  if(seen.has(source)){t.outcome='duplicate';t.duplicateOf=seen.get(source);continue;}seen.set(source,id);
  const order=exhaustive?indices:[...active,...indices.filter(i=>!active.includes(i))],rows=Array(total);let failure=null,uncertain=null;
  for(const i of order){candidateRuns++;t.evaluated.push(i);let r;
   try{r=reproduceScenario({...s,baseline:source},i).baseline;}
   catch(e){if(!(e instanceof FlowError)&&!(e instanceof ArchiveAbort))throw e;uncertain??={index:i,diagnostic:e instanceof FlowError?e.code:e.message};continue;}
   rows[i]=r;const a=assessScenario(s,q,original[i],r,i,protectedIndices.includes(i));
   if(a.uncertain){uncertain??={index:i,issues:a.issues};continue;}
   if(a.issues.length){failure??={index:i,issues:a.issues};if(!active.includes(i)&&!exhaustive)active.push(i);if(!exhaustive)break;}
  }
  if(failure){t.outcome='rejected';t.witness=failure;continue;}
  if(uncertain){t.outcome='not-established';t.witness=uncertain;continue;}
  need(t.evaluated.length===total&&rows.filter(Boolean).length===total,'E_OPT_COVERAGE');
  const {values,undefinedObjectives}=score(rows,os);t.values=values;
  if(undefinedObjectives.length){t.outcome='feasible-unscored';t.undefinedObjectives=undefinedObjectives;continue;}
  t.outcome='feasible-ranked';ranked.push({id,source,edits:set,values});
 }
 const untried=p.poolSize-trials.length,count=x=>trials.filter(t=>t.outcome===x).length,invalidEdits=count('invalid-edit'),unresolved=count('not-established')+invalidEdits,unscored=count('feasible-unscored'),frontier=pareto(ranked,os);
 if(!termination)termination=untried?'budget-exhausted':unresolved||unscored?'search-not-established':frontier.length?'frontier-established-in-pool':'no-feasible-candidate-in-pool';
 const complete=termination==='frontier-established-in-pool';
 return {version:VERSION,summary:{termination,domainSize:total,poolSize:p.poolSize,poolCoversGrammar:p.poolCoversGrammar,attempted:trials.length,untried,poolExhausted:untried===0,ranked:ranked.length,unscored,unresolved,invalidEdits,duplicates:count('duplicate'),frontierSize:frontier.length,frontierEstablishedInPool:complete,frontierEstablishedInDeclaredGrammar:complete&&p.poolCoversGrammar,protectedScenarios:protectedIndices,targetScenarios:targets,baselineRuns:total,candidateRuns,learnedIndices:active.slice(1),globalCorrectnessEstablished:false},objectives:os,pools,trials,frontier};
}
export function optimize(s,q){return search(prepare(s,q),false);}
export function reference(s,q){return search(prepare(s,q),true);}
export function encode(s,q,result){const p=prepare(s,q);const text=JSON.stringify({version:VERSION,spec:p.spec,request:p.request,result});need(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;}
export function verify(doc,s,q){need(s!==undefined&&q!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');const p=prepare(s,q);need(keys(doc,['version','spec','request','result'])&&doc.version===VERSION&&eq(doc.spec,p.spec)&&eq(doc.request,p.request),'E_OPT_BINDING');const r=search(p,false);need(equal(doc,JSON.parse(encode(s,q,r))),'E_OPT_EVIDENCE');const ref=search(p,true);const decisions=x=>x.trials.map(t=>[t.outcome,t.values??null,t.duplicateOf??null]);need(equal(r.frontier,ref.frontier)&&equal(decisions(r),decisions(ref))&&r.summary.termination===ref.summary.termination,'E_OPT_REFERENCE');return {status:'verified',scope:'bound-finite-pareto-consistency',summary:r.summary,referenceCandidateRuns:ref.summary.candidateRuns,frontier:r.frontier.map(({id,values})=>({id,values}))};}
// Obtain full traces for any ranked or unscored feasible program, at one concrete scenario.
export function inspect(s,q,id,index){const p=prepare(s,q),r=search(p,false),t=r.trials.find(x=>x.id===id);need(['feasible-ranked','feasible-unscored'].includes(t?.outcome),'E_NOT_FEASIBLE');need(Number.isSafeInteger(index)&&index>=0&&index<p.total,'E_OPT_INDEX');const source=applySet(p.spec.baseline,t.edits.map(e=>({target:p.pools[e.site].target,replacement:p.pools[e.site].alternatives[e.alternative]})));const before=reproduceScenario(p.spec,index).baseline,after=reproduceScenario({...p.spec,baseline:source},index).baseline;const a=assessScenario(p.spec,p.search,before,after,index,passing(before));need(!a.uncertain&&!a.issues.length,'E_OPT_INSPECT');return {id,index,source,before,after};}
