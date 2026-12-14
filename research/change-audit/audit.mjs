// Local, bounded, deterministic regression audit. No model or host code execution.
import {parse,BatchSession,canonical} from '../g2/dist/session.js';
import {FlowError,ArchiveAbort} from '../g2/dist/kernel.js';
import {sites,printProgram,expr,EditError} from '../change/ast.mjs';
import {indexPrefixes} from '../exploration/prefix-cache.mjs';
const V='flow-change-audit-1-preview', own=Object.hasOwn;
const need=(v,c)=>{if(!v)throw Error(c)};
const same=(a,b)=>canonical(a)===canonical(b);
const keys=(x,req,opt=[])=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&req.every(k=>own(x,k))&&Object.keys(x).every(k=>req.includes(k)||opt.includes(k));
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const ident=n=>typeof n==='string'&&/^[A-Za-z_][A-Za-z_0-9]{0,127}$/.test(n);
const scalar=x=>x===null||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x)||typeof x==='string'&&x.length<=1024;
const LIMITS={fuel:20000,perTransaction:3000,queue:128,microstep:128,string:1024,journal:256,outputs:100,recordChars:100000,historyChars:1000000,programChars:100000,stateChars:100000,pendingEffects:32,outputChars:10000};
function validate(input){canonical(input,400000);const s=structuredClone(input);
 need(keys(s,['baseline','candidate','observe','cases'],['maxTrials','capabilities','prefix']),'E_AUDIT_SPEC');
 for(const k of ['baseline','candidate'])need(typeof s[k]==='string'&&s[k].length<=20000,'E_AUDIT_SOURCE');
 need(Array.isArray(s.observe)&&s.observe.length>=1&&s.observe.length<=16&&s.observe.every(ident)&&new Set(s.observe).size===s.observe.length,'E_AUDIT_OBSERVE');
 need(Array.isArray(s.cases)&&s.cases.length>=1&&s.cases.length<=16,'E_AUDIT_CASES');
 need(int(s.maxTrials??0,0,16),'E_AUDIT_TRIALS');
 need(s.prefix===undefined||Array.isArray(s.prefix)&&s.prefix.length<=7,'E_AUDIT_PREFIX');
 const ids=new Set();for(const c of s.cases){need(keys(c,['id','plan'],['expect'])&&ident(c.id)&&!ids.has(c.id),'E_AUDIT_CASE');ids.add(c.id);
  need(Array.isArray(c.plan)&&c.plan.length>=1&&c.plan.length+(s.prefix?.length??0)<=8,'E_AUDIT_PLAN');c.plan=[...(s.prefix??[]),...c.plan];let last=-1;
  for(const p of c.plan){need(keys(p,['until','inputs'])&&int(p.until,last+1,1000000)&&Array.isArray(p.inputs)&&p.inputs.length<=32,'E_AUDIT_STAGE');for(const a of p.inputs){need(a&&int(a.at,last+1,1000000),'E_AUDIT_TIME');if(a.kind==='inject')need(keys(a,['kind','name','args','at'])&&ident(a.name)&&Array.isArray(a.args)&&a.args.length<=16&&a.args.every(scalar),'E_AUDIT_INPUT');else need(keys(a,['kind','id','ok','value','at'])&&a.kind==='respond'&&int(a.id,0,1000000)&&typeof a.ok==='boolean'&&scalar(a.value),'E_AUDIT_INPUT');}last=p.until;}
  if(c.expect!==undefined){need(keys(c.expect,[],Object.keys(c.expect??{}))&&Object.keys(c.expect).length<=16&&Object.entries(c.expect).every(([k,v])=>ident(k)&&scalar(v)),'E_AUDIT_EXPECT');}
 }
 delete s.prefix;return s;
}
function values(st,names){return Object.fromEntries(names.map(n=>[n,own(st.memory,n)?st.memory[n]:st.derived[n]]));}
function run(s,source,shared=true){const p=parse(source),names=new Set([...Object.keys(p.signals),...p.derives.map(d=>d.name)]);need(s.observe.every(n=>names.has(n))&&s.cases.every(c=>Object.keys(c.expect??{}).every(n=>names.has(n)||source===s.baseline)),'E_AUDIT_INTERFACE');
 const paths=shared?indexPrefixes(s.cases.length,i=>({suffix:s.cases[i].plan})):null;
 // First stage is part of the cache key; no hidden initialization or added barrier.
 // Use a local bounded map for proper prefixes (up to eight entries).
 const cache=new Map(),rows=[];let work=0;
 for(let i=0;i<s.cases.length;i++){const c=s.cases[i],path=paths?.[i]??[];let session=null,depth=0,barriers=[];
  for(let j=path.length-1;j>=0;j--){const hit=cache.get(path[j]);if(hit){session=hit.session;barriers=hit.barriers;depth=j+1;cache.delete(path[j]);cache.set(path[j],hit);break;}}
  function extend(end){const suffix=c.plan.slice(depth,end),prev=session?.position().progress??0;session=session?session.forkAtBarrier(suffix):new BatchSession(p,suffix,LIMITS,s.capabilities??{});barriers=barriers.slice();while(session.position().status==='paused'){const before=session.position().stage;const pos=session.advanceToBarrier();if(pos.stage!==before)barriers.push({until:pos.frontier,values:values(session.state(),s.observe)});}work+=session.position().progress-prev;depth=end;}
  for(let j=depth;j<path.length;j++){if(path[j].uses<2)break;extend(j+1);if(session.position().status!=='complete'){// full plan required for fault evidence
    session=null;depth=0;barriers=[];break;}
   cache.set(path[j],{session,barriers});if(cache.size>8)cache.delete(cache.keys().next().value);}
  extend(c.plan.length);const trace=session.trace();const observation={status:trace.position.status,diagnostic:trace.position.diagnostic,barriers,outputs:trace.records.flatMap(r=>(r.outputs??[]).map(value=>({time:r.state.time,value}))),requests:trace.records.flatMap(r=>(r.requests??[]).map(q=>({time:r.state.time,capability:q.capability,payload:q.payload})))};
  const expected=Object.fromEntries(Object.keys(c.expect??{}).filter(n=>names.has(n)).map(n=>[n,values(trace.finalState,[n])[n]]));rows.push({observation,expected});
 }
 return {rows,work};
}
function compare(s,base,current){return s.cases.map((c,i)=>{const a=base.rows[i].observation,b=current.rows[i].observation;let differences=[],status='pass';
 if(a.status!=='complete'||b.status==='infrastructure-abort')status='unknown';else if(b.status!=='complete'){status='fail';differences=['execution'];}else{differences=['barriers','outputs','requests'].filter(k=>!same(a[k],b[k]));if(!same(c.expect??{},current.rows[i].expected))differences.push('expectation');if(differences.length)status='fail';}
 const firstBarrier= differences.includes('barriers')?a.barriers.findIndex((v,j)=>!same(v,b.barriers[j])):null;
 return {id:c.id,status,differences,firstBarrier,baseline:a,candidate:b,expected:current.rows[i].expected};});}
// Compare aligned AST sites, keeping only deepest compatible changed sites.
// Structural insertions/removals may have no aligned site; never infer causality.
function changedSites(a,b){const old=new Map(sites(a).map(x=>[JSON.stringify(x.path),x])),out=[];for(const site of sites(b)){const before=old.get(JSON.stringify(site.path));if(before&&before.kind===site.kind&&!same(before.expected,site.expected))out.push({path:site.path,kind:site.kind,from:site.expected,to:before.expected});}
 return out.filter(x=>!out.some(y=>y.path.length>x.path.length&&x.path.every((k,i)=>k===y.path[i])&&x.kind==='expression'&&((own(x.from,'op')&&own(x.to,'op')&&x.from.op===x.to.op)||(own(x.from,'if')&&own(x.to,'if')))));
}
function restore(source,edits){
 const loc={expressions:new WeakMap(),durations:new WeakMap()},p=parse(source,loc),patches=[];
 for(const x of edits){let parent=p;for(const k of x.path.slice(0,-1))parent=parent[k];const k=x.path.at(-1);const span=x.kind==='duration'?loc.durations.get(parent):loc.expressions.get(parent[k]);
  if(span)patches.push({...span,text:x.kind==='duration'?`${x.to} ms`:expr(x.to)});parent[k]=structuredClone(x.to);}
 // Token offsets preserve unrelated formatting/comments. Verify the complete
 // IR before using the local patch; fallback to the existing checked printer.
 let result=source;if(patches.length===edits.length){for(const q of patches.sort((a,b)=>b.start-a.start))result=result.slice(0,q.start)+q.text+result.slice(q.end);let valid=false;try{valid=same(parse(result),p)}catch{}if(!valid)result=printProgram(p);}else result=printProgram(p);
 if(result.length>20000)throw new EditError('E_AUDIT_SOURCE');return result;
}
export function audit(input,{shared=true}={}){const s=validate(input),base=run(s,s.baseline,shared),current=run(s,s.candidate,shared),rows=compare(s,base,current),edits=changedSites(s.baseline,s.candidate),trials=[];let selected=null,work=base.work+current.work;
 const failing=rows.filter(r=>r.status==='fail').map(r=>r.id),unknown=rows.filter(r=>r.status==='unknown').map(r=>r.id);
 if(failing.length&&!unknown.length&&s.maxTrials){for(const e of edits.slice(0,s.maxTrials)){let source;try{source=restore(s.candidate,[e]);const r=run(s,source,shared);work+=r.work;const result=compare(s,base,r);const failures=result.filter(z=>z.status!=='pass').map(z=>z.id);trials.push({edit:e,status:failures.length?'not-accepted':'accepted',remaining:failures,resolved:failing.filter(id=>!failures.includes(id))});if(!failures.length){selected={source,edit:e,rows:result};break;}}catch(err){if(!(err instanceof EditError||err instanceof FlowError||err instanceof ArchiveAbort))throw err;trials.push({edit:e,status:'unavailable',diagnostic:err.message});}}}
 const report={version:V,verdict:failing.length?'differences-found':unknown.length?'not-established':'preserved-in-declared-cases',rows,changedSites:edits,trials,selected,globalEquivalenceEstablished:false};canonical(report,16000000);return {report,work};}
export function verify(input,report){need(same(audit(input).report,report),'E_AUDIT_EVIDENCE');return {status:'verified',scope:'finite-change-audit-consistency'};}
