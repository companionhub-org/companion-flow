// Bounded, policy-bound improvement of a passing version. No automatic publication.
import {canonical,parse} from '../g2/dist/session.js';
import {prepare as prepareSingle} from '../synthesis/synthesis.mjs';
import {applySet} from '../multi-synthesis/multi.mjs';
import {EditError} from '../change/ast.mjs';
import {pareto} from '../optimization/optimize.mjs';
import {assess,hash,validatePolicy} from '../evolution/evolution.mjs';
import {validateSpec,reproduceScenario,MAX_BYTES} from '../exploration/engine.mjs';
export const VERSION='flow-evolution-search-1-preview';
const need=(v,c)=>{if(!v)throw Error(c);};
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const eq=(a,b)=>canonical(a)===canonical(b);
const prefix=(a,b)=>a.length<=b.length&&a.every((v,i)=>v===b[i]);
const bytes=v=>{const s=canonical(v,MAX_BYTES);need(Buffer.byteLength(s,'utf8')<=MAX_BYTES,'E_EVSEARCH_SIZE');return s;};
function prepare(policy,before,input){
 const p=validatePolicy(policy),{spec,total}=validateSpec({...p.spec,baseline:before});
 canonical(input,150000);const q=structuredClone(input);
 need(keys(q,['sites','maxCandidates','objectives'])&&int(q.maxCandidates,1,16)&&Array.isArray(q.sites)&&int(q.sites.length,1,3),'E_EVSEARCH_REQUEST');
 const pools=q.sites.map(s=>{need(keys(s,['target','grammar','maxAlternatives']),'E_EVSEARCH_SITE');
 // requirement is a generator schema binding only; acceptance uses the entire fixed policy.
 const g=prepareSingle(spec,{requirement:spec.requirements[0].id,target:s.target,grammar:s.grammar,maxCandidates:s.maxAlternatives,preserve:[]});
 return {target:s.target,grammarSize:g.grammarSize,alternatives:g.changeRequest.alternatives.map(a=>a.replacement)};});
 for(let i=0;i<pools.length;i++)for(let j=0;j<i;j++)need(!prefix(pools[i].target.path,pools[j].target.path)&&!prefix(pools[j].target.path,pools[i].target.path),'E_EVSEARCH_OVERLAP');
 need(Array.isArray(q.objectives)&&int(q.objectives.length,1,4),'E_EVSEARCH_OBJECTIVES');const ids=new Set();
 for(const o of q.objectives){need(keys(o,['id','direction','aggregate','metric'])&&typeof o.id==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(o.id)&&!ids.has(o.id)&&['min','max'].includes(o.direction)&&['min','max','sum'].includes(o.aggregate),'E_EVSEARCH_OBJECTIVE');ids.add(o.id);
 const m=o.metric;need((keys(m,['kind','name'])&&m.kind==='final'&&spec.observe.includes(m.name))||(keys(m,['kind'])&&['outputCount','lastOutputTime'].includes(m.kind)),'E_EVSEARCH_METRIC');}
 return {p,spec,total,q,pools,poolSize:pools.reduce((n,x)=>n*(x.alternatives.length+1),1)-1,poolCoversGrammar:pools.every(x=>x.grammarSize===x.alternatives.length)};
}
function* sets(pools){
 function* choose(start,left,a){if(!left){yield a;return;}for(let i=start;i<=pools.length-left;i++)yield*choose(i+1,left-1,[...a,i]);}
 function* product(sub,i,a){if(i===sub.length){yield a;return;}const site=sub[i];for(let j=0;j<pools[site].alternatives.length;j++)yield*product(sub,i+1,[...a,{site,alternative:j}]);}
 for(let k=1;k<=pools.length;k++)for(const sub of choose(0,k,[]))yield*product(sub,0,[]);
}
function score(spec,total,source,os){
 const rows=Array.from({length:total},(_,i)=>reproduceScenario({...spec,baseline:source},i).baseline);
 need(rows.every(r=>r.summary.status==='complete'&&r.summary.checks.every(c=>c.status==='pass')),'E_EVSEARCH_SCORE_EXECUTION');
 return os.map(o=>{const m=o.metric,xs=rows.map(r=>m.kind==='final'?r.summary.final[m.name]:m.kind==='outputCount'?r.projection.outputs.length:r.projection.outputs.at(-1)?.at);
 if(!xs.every(x=>typeof x==='number'&&Number.isFinite(x)))return null;
 const v=o.aggregate==='min'?Math.min(...xs):o.aggregate==='max'?Math.max(...xs):xs.reduce((a,b)=>a+b,0);return Number.isFinite(v)?(Object.is(v,-0)?0:v):null;});
}
/** Compare against current passing version, not genesis. All accepted candidates use assess(). */
export function search(policy,before,input){
 const {p,spec,total,q,pools,poolSize,poolCoversGrammar}=prepare(policy,before,input);
 const original=assess(p,before,before);need(original.status==='accepted-in-finite-domain','E_EVSEARCH_BASELINE');
 const values=score(spec,total,before,q.objectives),baseline={id:0,source:before,edits:[],values};
 const ranked=values.includes(null)?[]:[baseline],trials=[],seen=new Map([[canonical(parse(before)),0]]);
 for(const edits of sets(pools)){
  if(trials.length>=q.maxCandidates)break;const t={id:trials.length+1,edits,outcome:null};trials.push(t);let source;
  try{source=applySet(before,edits.map(e=>({target:pools[e.site].target,replacement:pools[e.site].alternatives[e.alternative]})));}
  catch(e){if(!(e instanceof EditError))throw e;t.outcome='invalid-edit';t.diagnostic=e.message;continue;}
  const key=canonical(parse(source));if(seen.has(key)){t.outcome='duplicate';t.duplicateOf=seen.get(key);continue;}seen.set(key,t.id);
  // Exceptions abort search; never silently certify a partial result.
  const a=assess(p,before,source);t.assessment=a;
  if(a.status!=='accepted-in-finite-domain'){t.outcome='policy-not-accepted';continue;}
  t.values=score(spec,total,source,q.objectives);
  if(t.values.includes(null)){t.outcome='feasible-unscored';continue;}
  t.outcome='feasible-ranked';ranked.push({id:t.id,source,edits,values:t.values});
 }
 const count=x=>trials.filter(t=>t.outcome===x).length,untried=poolSize-trials.length,unresolved=count('invalid-edit')+count('feasible-unscored')+Number(values.includes(null)),frontier=pareto(ranked,q.objectives);
 const established=untried===0&&unresolved===0;
 return {version:VERSION,summary:{termination:untried?'budget-exhausted':unresolved?'search-not-established':'frontier-established-in-pool',domainSize:total,poolSize,poolCoversGrammar,attempted:trials.length,untried,unresolved,duplicates:count('duplicate'),rejected:count('policy-not-accepted'),ranked:ranked.length,frontierEstablishedInPool:established,frontierEstablishedInDeclaredGrammar:established&&poolCoversGrammar,globalCorrectnessEstablished:false},objectives:q.objectives,pools,baseline,trials,frontier};
}
function current(store,policy,head){
 need(typeof head==='string'&&/^[0-9a-f]{64}$/.test(head),'E_EVSEARCH_HEAD');
 const p=validatePolicy(policy),h=store.inspect(head);need(h.policyId===hash(p)&&h.records.length>0,'E_EVSEARCH_POLICY_BINDING');return {p,before:h.records.at(-1).source,policyId:h.policyId};
}
export function plan(store,policy,head,request){const {p,before,policyId}=current(store,policy,head);const doc={version:VERSION,policyId,parent:head,request:structuredClone(request),result:search(p,before,request)};bytes(doc);return doc;}
export function encode(doc){return bytes(doc);}
export function verify(store,policy,head,request,doc){bytes(doc);const fresh=plan(store,policy,head,request);need(eq(doc,fresh),'E_EVSEARCH_EVIDENCE');return {status:'verified',scope:'bound-current-policy-and-finite-search',summary:fresh.result.summary};}
export function commit(store,policy,head,request,doc,id){
 verify(store,policy,head,request,doc);need(doc.result.summary.frontierEstablishedInPool,'E_EVSEARCH_INCOMPLETE');
 const selected=doc.result.frontier.find(x=>x.id===id);need(int(id,1,16)&&selected,'E_EVSEARCH_SELECTION');
 // Existing store independently rechecks policy and performs no-clobber publication.
 return store.propose(head,selected.source);
}
