// Calibration-only external contract. No arbitrary JS or Python candidates are executed here.
import {BatchSession,parse,canonical} from '../g2/dist/session.js';
import {TASKS} from '../evaluation/tasks.mjs';
import {LIMITS,project} from '../evaluation/evaluate.mjs';
export const PUBLIC={
 'reactive-diamond':['stock','total'],
 'event-order':['x'],
 'temporal-boundaries':['x'],
 'transaction-rollback':['x','ratio'],
 'alternative-effects':['reading','corrected','accepted','difference']
};
const same=(a,b)=>canonical(a)===canonical(b);
const timeOf=r=>r.time?.[0];
function visible(r,fields){
 if(!r||!r.memory||!r.derived)throw Error('Missing state observation');
 return Object.fromEntries(fields.map(n=>{
  const m=Object.hasOwn(r.memory,n),d=Object.hasOwn(r.derived,n);
  if(m===d)throw Error('Missing or ambiguous public variable: '+n);
  return [n,m?r.memory[n]:r.derived[n]];
 }));
}
// The contract is finite: named values initially and at specified time boundaries,
// ordered output and request streams (time, value), fault class/time, final public values.
// Internal IDs, microsteps, state layout, silent transitions and future work outside
// the horizon are not observable. No claim about unbounded liveness or trace equivalence.
export function behavior(task,trace,sampleTimes){
 const fields=PUBLIC[task],records=trace.records;
 const initial=records.find(r=>r.kind==='bootstrap')??records.find(r=>r.kind==='initialize');
 const steps=records.filter(r=>r.kind==='transition'||r.kind==='fault');
 const observations=steps.filter(r=>r.memory&&r.derived&&Number.isSafeInteger(timeOf(r)));
 const samples=sampleTimes.map(t=>({t,values:visible(observations.filter(r=>timeOf(r)<=t).at(-1)??initial,fields)}));
 const outputs=records.flatMap(r=>r.output.map(value=>({t:timeOf(r),value})));
 const requests=records.flatMap(r=>r.requests.map(q=>({t:timeOf(r),service:q.capability,payload:q.payload})));
 const fault=steps.find(r=>r.kind==='fault');
 return {initial:visible(initial,fields),samples,outputs,requests,status:trace.status==='complete'?'complete':trace.status==='faulted'?'faulted':trace.status, fault:fault?{t:timeOf(fault),reason:fault.code==='E_DIV_ZERO'?'division-by-zero':fault.code}:null,final:visible(trace.final,fields)};
}
export function expectedCase(task,c){
 const reference=TASKS[task].oracle(c);
 const times=c.plan.flatMap(stage=>stage.inputs.map(a=>a.at));
 if(task==='temporal-boundaries')times.push(2,5);
 if(task==='alternative-effects')times.push(2,6);
 // This particular rollback contract terminates at the first invalid setValue.
 const faultAt=task==='transaction-rollback'?c.plan.flatMap(s=>s.inputs).find(a=>a.args[0]===0)?.at:undefined;
 if(faultAt===undefined)times.push(c.plan.at(-1).until);
 else { for(let i=times.length-1;i>=0;i--)if(times[i]>faultAt)times.splice(i,1); }
 const sampleTimes=[...new Set(times)].sort((a,b)=>a-b);
 return {sampleTimes,expected:behavior(task,reference,sampleTimes)};
}
export function assess(task,candidate){
 const def=TASKS[task];
 if(!def||!Object.hasOwn(PUBLIC,task))throw Error('Unknown task');
 return def.cases.map(c=>{
  try {
   if(!candidate||!['flow','ir'].includes(candidate.format))throw Error('Unsupported candidate format');
   const p=candidate.format==='flow'?parse(candidate.program):candidate.program;
   let plan=c.plan;
   // A public calibration response targets the unique outstanding mock request,
   // not a particular internal runtime allocation ID. Resolve the correlation at
   // the predeclared barrier and replay the fixed plan with that ID.
   if(task==='alternative-effects'){
    const prefix=new BatchSession(p,plan.slice(0,1),LIMITS,def.capabilities);
    while(prefix.position().status==='paused')prefix.advance(64);
    const pending=(prefix.state().pending??[]).filter(q=>q.capability==='mock'&&q.status==='pending');
    if(prefix.position().status!=='complete'||pending.length!==1)throw Error('Expected one outstanding calibration request at 2 ms');
    plan=plan.map((s,i)=>i===0?s:{...s,inputs:s.inputs.map(a=>a.kind==='respond'?{...a,id:pending[0].id}:a)});
   }
   const session=new BatchSession(p,plan,LIMITS,def.capabilities??{});
   while(session.position().status==='paused')session.advance(64);
   const {sampleTimes,expected}=expectedCase(task,c);
   const actual=behavior(task,project(session.trace()),sampleTimes);
   return {case:c.id,pass:same(actual,expected),actual,expected};
  }catch(e){return {case:c.id,pass:false,error:e.code??e.message};}
 });
}
