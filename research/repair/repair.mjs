// Finite, single-site repair search. Trusted local Flow source and data only.
// This is not general program synthesis, a sandbox, or a proof over unseen inputs.
import {validateSpec,explore,MAX_BYTES} from '../exploration/engine.mjs';
import {canonical,parse} from '../g2/dist/session.js';
import {FlowError,ArchiveAbort} from '../g2/dist/kernel.js';
import {isDeepStrictEqual} from 'node:util';
export const VERSION='flow-behavioral-repair-1-preview';
const own=(o,k)=>Object.hasOwn(o,k);
const requireThat=(condition,code)=>{if(!condition)throw Error(code);};
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const identifier=s=>typeof s==='string'&&/^[A-Za-z_][A-Za-z_0-9]{0,63}$/.test(s);
function validate(input,request){
 const {spec,total}=validateSpec(input);
 requireThat(!own(spec,'candidate'),'E_REPAIR_EXPECT_SINGLE_PROGRAM');
 // A bounded prefix of a domain is not enough for acceptance in this profile.
 requireThat(total<=spec.maxScenarios,'E_REPAIR_DOMAIN_INCOMPLETE');
 canonical(request,100000);const q=structuredClone(request);
 requireThat(keys(q,['requirement','anchor','alternatives','maxCandidates']),'E_REPAIR_REQUEST');
 requireThat(spec.requirements.some(r=>r.id===q.requirement),'E_REPAIR_REQUIREMENT');
 requireThat(typeof q.anchor==='string'&&q.anchor.length>0&&q.anchor.length<=4096,'E_REPAIR_ANCHOR');
 const offset=spec.baseline.indexOf(q.anchor);
 requireThat(offset>=0&&spec.baseline.indexOf(q.anchor,offset+1)<0,'E_REPAIR_ANCHOR_NOT_UNIQUE');
 requireThat(Array.isArray(q.alternatives)&&q.alternatives.length>=1&&q.alternatives.length<=16&&integer(q.maxCandidates,1,16),'E_REPAIR_BUDGET');
 const ids=new Set(),replacements=new Set();
 for(const a of q.alternatives){
  requireThat(keys(a,['id','replacement'])&&identifier(a.id)&&!ids.has(a.id)&&typeof a.replacement==='string'&&a.replacement.length<=4096&&!replacements.has(a.replacement),'E_REPAIR_ALTERNATIVE');
  ids.add(a.id);replacements.add(a.replacement);
 }
 return {spec,total,request:q,offset};
}
const check=(row,side,id)=>row[side].checks.find(c=>c.id===id);
const allPass=a=>a.status==='complete'&&a.checks.every(c=>c.status==='pass');
const known=a=>a.status==='complete'&&a.checks.every(c=>['pass','fail'].includes(c.status));
function proposal(s,q,a,offset){return s.baseline.slice(0,offset)+a.replacement+s.baseline.slice(offset+q.anchor.length);}
function preflight(source,s){
 if(source.length>100000)return {outcome:'invalid-candidate',diagnostic:'E_SOURCE_SIZE'};
 let p;
 try{p=parse(source);}catch(e){if(e?.constructor!==Error)throw e;return {outcome:'invalid-candidate',diagnostic:'E_PARSE',message:e.message};}
 if(s.observe.some(n=>!own(p.signals,n)&&!p.derives.some(d=>d.name===n)))return {outcome:'invalid-candidate',diagnostic:'E_PUBLIC_INTERFACE'};
 return null;
}
function issues(report,protectedIndices,targets,q){
 const executionIssues=[],requirementIssues=[],changedProtected=[],changedObligations=[];let targetResolved=0;
 for(const row of report.rows){
  const c=row.candidate;
  if(c.status!=='complete')executionIssues.push({index:row.index,status:c.status,diagnostic:c.diagnostic});
  for(const z of c.checks){
   if(z.status!=='pass')requirementIssues.push({index:row.index,id:z.id,status:z.status,reason:z.reason});
   const before=check(row,'baseline',z.id);
   if(own(before,'triggered')&&before.triggered!==z.triggered)changedObligations.push({index:row.index,id:z.id,before:before.triggered,after:z.triggered});
  }
  if(protectedIndices.has(row.index)&&row.comparison.status!=='unchanged')changedProtected.push({index:row.index,status:row.comparison.status,differences:row.comparison.differences});
  if(targets.has(row.index)&&c.status==='complete'&&check(row,'candidate',q.requirement).status==='pass')targetResolved++;
 }
 const accepted=report.summary.enumerationComplete&&executionIssues.length===0&&requirementIssues.length===0&&changedProtected.length===0&&changedObligations.length===0;
 const uncertain=executionIssues.some(z=>z.status==='infrastructure-abort')||requirementIssues.some(z=>z.status==='inconclusive');
 return {outcome:accepted?'accepted':uncertain?'not-established':'rejected',targetResolved,executionIssues,requirementIssues,changedProtected,changedObligations,summary:report.summary};
}
/** Fixed order, first acceptable candidate. Protected behaviors are those
 * where the original completed and passed ALL declared requirements. Equality
 * is the existing Exploration projection (barriers, outputs, requests, and
 * requirement statuses), NOT equivalence of arbitrary program executions.
 * All candidates must pass all requirements over the full declared domain.
 */
export function repair(input,request){
 const {spec:s,total,request:q,offset}=validate(input,request);
 const original=explore(s);
 requireThat(original.summary.enumerationComplete&&original.rows.length===total,'E_REPAIR_INTERNAL_COVERAGE');
 const protectedIndices=new Set(original.rows.filter(r=>allPass(r.baseline)).map(r=>r.index));
 const targets=new Set(original.rows.filter(r=>r.baseline.status==='complete'&&check(r,'baseline',q.requirement).status==='fail').map(r=>r.index));
 const trials=[];let selected=null;let termination;
 if(!original.rows.every(r=>known(r.baseline)))termination='original-not-established';
 else if(!targets.size)termination='no-target-violation';
 else{
  for(const a of q.alternatives.slice(0,q.maxCandidates)){
   const source=proposal(s,q,a,offset);const invalid=preflight(source,s);
   if(invalid){trials.push({id:a.id,...invalid});continue;}
   let report;
   try{report=explore({...s,candidate:source});}
   catch(e){
    // A failed initialization or engine limit cannot establish acceptance.
    // Do not hide unexpected exceptions or call them evidence of incorrectness.
    if(!(e instanceof FlowError)&&!(e instanceof ArchiveAbort))throw e;
    trials.push({id:a.id,outcome:'evaluation-unavailable',diagnostic:e instanceof FlowError?e.code:e.message});continue;
   }
   requireThat(report.rows.length===total&&report.rows.every((r,i)=>r.index===original.rows[i].index&&isDeepStrictEqual(r.baseline,original.rows[i].baseline)),'E_REPAIR_BASELINE_DRIFT');
   const outcome=issues(report,protectedIndices,targets,q);
   trials.push({id:a.id,...outcome});
   if(outcome.outcome==='accepted'){selected={id:a.id,source,report};termination='accepted-in-finite-domain';break;}
  }
  if(!termination)termination=trials.length<q.alternatives.length?'budget-exhausted':trials.some(t=>['not-established','evaluation-unavailable'].includes(t.outcome))?'search-not-established':'no-acceptable-candidate-in-list';
 }
 return {version:VERSION,summary:{termination,domainSize:total,protectedScenarios:[...protectedIndices],targetViolationScenarios:[...targets],candidatesAvailable:q.alternatives.length,candidatesTried:trials.length,candidatesUntried:q.alternatives.length-trials.length,maxCandidates:q.maxCandidates,selected:selected?.id??null,globalCorrectnessEstablished:false},original,trials,selected};
}
export function encode(input,request,result){
 const {spec,request:q}=validate(input,request);const text=JSON.stringify({version:VERSION,spec,request:q,result});
 requireThat(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;
}
export function verifyDocument(doc,trustedSpec,trustedRequest){
 requireThat(trustedSpec!==undefined&&trustedRequest!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');
 requireThat(keys(doc,['version','spec','request','result'])&&doc.version===VERSION,'E_REPAIR_DOCUMENT');
 const a=validate(trustedSpec,trustedRequest),b=validate(doc.spec,doc.request);
 requireThat(canonical(a.spec)===canonical(b.spec)&&canonical(a.request)===canonical(b.request),'E_REPAIR_BINDING');
 const result=repair(a.spec,a.request);
 requireThat(isDeepStrictEqual(doc,JSON.parse(encode(a.spec,a.request,result))),'E_REPAIR_EVIDENCE');
 return {status:'verified',scope:'bound-finite-repair-search-consistency',summary:result.summary};
}
