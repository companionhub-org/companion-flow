// Developer calibration only. Data-only Flow text/IR; no native code execution.
import {BatchSession,parse,canonical} from '../g2/dist/session.js';
import {TASKS} from './tasks.mjs';
const equal=(a,b)=>canonical(a)===canonical(b);
export const LIMITS=Object.freeze({journal:128,historyChars:500000,fuel:50000});
function item(i){if(!i)return null;if(i.kind==='event')return {kind:i.kind,name:i.name,args:i.args};if(i.kind==='result')return {kind:i.kind,id:i.id,ok:i.ok,value:i.value};return {kind:i.kind};}
export function project(t){return {records:t.records.filter(r=>r.kind!=='boundary').map(r=>({kind:r.kind,time:r.state?.time??null,memory:r.state?.memory??null,derived:r.state?.derived??null,output:r.outputs??[],item:item(r.item),requests:r.requests??[],code:r.code??null})),actions:t.actions,status:t.position.status,diagnostic:t.position.diagnostic,frontier:t.position.frontier,final:{time:t.finalState.time,memory:t.finalState.memory,derived:t.finalState.derived,lifecycle:t.finalState.lifecycle,queue:t.finalState.queue,pending:t.finalState.pending??[]}};}
const classify=e=>e?.code==='E_LIMIT'?'RESOURCE_LIMIT':e?.code==='E_DIV_ZERO'||e?.code==='E_TYPE'||e?.code==='E_NUM'?'RUNTIME_ERROR':e?.code?'INVALID':'INCONCLUSIVE';
export function evaluate(task,candidate){
 if(!Object.hasOwn(TASKS,task))throw Error('Unknown evaluator task');const def=TASKS[task];let p;
 try{canonical(candidate,250000);if(!candidate||Object.keys(candidate).length!==2||!Object.hasOwn(candidate,'format')||!Object.hasOwn(candidate,'program'))throw Error('Expected only format and program');if(candidate.format==='flow'&&typeof candidate.program==='string')p=parse(candidate.program);else if(candidate.format==='ir'&&candidate.program&&typeof candidate.program==='object'&&!Array.isArray(candidate.program))p=candidate.program;else throw Error('Expected Flow source or data IR');}catch(e){return {task,status:'INVALID',passed:0,total:def.cases.length,cases:def.cases.map(c=>({id:c.id,status:'INVALID',diagnostic:e.message}))};}
 const cases=def.cases.map(c=>{
  const exp=def.oracle(c);let actual;
  try{const s=new BatchSession(p,c.plan,LIMITS,def.capabilities??{});while(s.position().status==='paused')s.advance(64);actual=project(s.trace());}
  catch(e){return {id:c.id,status:classify(e),diagnostic:e.code??e.message};}
  if(equal(actual,exp))return {id:c.id,status:'PASS'};
  let status='FAIL';if(actual.status==='infrastructure-abort'||actual.diagnostic==='E_LIMIT')status='RESOURCE_LIMIT';else if(actual.status==='faulted')status='RUNTIME_ERROR';else if(actual.status==='rejected')status='FAIL';
  const index=Array.from({length:Math.max(actual.records.length,exp.records.length)},(_,i)=>i).find(i=>!actual.records[i]||!exp.records[i]||!equal(actual.records[i],exp.records[i]));
  return {id:c.id,status,diagnostic:actual.diagnostic,firstDifferentRecord:index??null,expectedRecord:index===undefined?null:exp.records[index]??null,actualRecord:index===undefined?null:actual.records[index]??null,expectedFinal:exp.final,actualFinal:actual.final,expectedStatus:exp.status,actualStatus:actual.status};
 });
 const passed=cases.filter(c=>c.status==='PASS').length;
 // Every planned case stays in denominator, even invalid/aborted cases.
 const status=passed===cases.length?'PASS':['INVALID','RESOURCE_LIMIT','RUNTIME_ERROR','FAIL','INCONCLUSIVE'].find(s=>cases.some(c=>c.status===s));return {task,status,passed,total:cases.length,cases};
}
