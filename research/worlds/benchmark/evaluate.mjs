// Evaluator-owned task, inputs and oracle. Candidates supply only source or data IR.
// Run only trusted candidate data in a resource-isolated environment for external submissions.
import {readFileSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {BatchSession,parse,canonical} from '../../g2/dist/session.js';
const cap=250_000;
export const TASK='inventory-1';
export const TASK_TEXT='Initially stock = 10. Define signal stock, derived value double = stock * 2, event adjust(delta). For each event, add delta to stock and print the new double. Do not schedule any extra events, timers or effects. Inputs can be negative, simultaneous or admitted out of chronological order. Execution order: increasing delivery time, then admission order.';
const publicCases=[[],[{at:2,delta:3}],[{at:4,delta:2},{at:1,delta:-5},{at:1,delta:7}]];
// Published reproducibility fixtures, NOT secret tests. An actual study must keep its
// final cases outside model-visible prompts, and freeze their digest before collection.
const holdoutCases=Array.from({length:20},(_,i)=>Array.from({length:1+i%7},(_,j)=>({at:1+(i*3+j*7)%9,delta:(i*11+j*5)%25-12})));
const equal=(a,b)=>canonical(a)===canonical(b);
export function evaluate(candidate,{holdout=true}={}){
  let p;
  try{
    canonical(candidate,cap);
    if(!candidate||Object.keys(candidate).length!==2||!Object.hasOwn(candidate,'format')||!Object.hasOwn(candidate,'program'))throw Error('Candidate must contain only format and program');
    if(candidate.format==='flow'&&typeof candidate.program==='string')p=parse(candidate.program);
    else if(candidate.format==='ir'&&candidate.program&&typeof candidate.program==='object')p=candidate.program;
    else throw Error('Expected flow text or IR data');
  }catch(e){return {task:TASK,status:'invalid',diagnostic:e.message,passed:0,total:0,cases:[]};}
  const cases=[...publicCases,...(holdout?holdoutCases:[])];
  const results=cases.map((inputs,i)=>{
    // Independent oracle: arithmetic plus sorted input list, no Flow calls.
    let stock=10;
    const expected=inputs.map((x,j)=>({...x,ordinal:j})).sort((a,b)=>a.at-b.at||a.ordinal-b.ordinal).map(x=>{stock+=x.delta;return {time:[x.at,0],name:'adjust',args:[x.delta],stock,double:stock*2,output:[stock*2]};});
    const final={stock,double:stock*2};
    try{
      const session=new BatchSession(p,[{until:10,inputs:inputs.map(x=>({kind:'inject',name:'adjust',args:[x.delta],at:x.at}))}],{journal:128,historyChars:500000,fuel:50000},{});
      while(session.position().status==='paused')session.advance(64);
      const t=session.trace();
      const dispatch=t.records.filter(r=>r.item);
      const actual=dispatch.map(r=>({time:r.state?.time??null,name:r.item.name??null,args:r.item.args??null,stock:r.state?.memory.stock??null,double:r.state?.derived.double??null,output:r.outputs??[]}));
      const observed={stock:t.finalState.memory.stock??null,double:t.finalState.derived.double??null};
      const allOutputs=t.records.flatMap(r=>r.outputs??[]),expectedOutputs=expected.flatMap(r=>r.output);
      const initial=t.records.find(r=>r.kind==='initialize')?.state;
      const pass=t.position.status==='complete'&&t.finalState.lifecycle==='ready'&&t.finalState.queue.length===0&&!(t.finalState.pending?.length)&&!t.records.some(r=>r.requests?.length)&&initial?.memory.stock===10&&initial?.derived.double===20&&equal(actual,expected)&&equal(observed,final)&&equal(allOutputs,expectedOutputs);
      return {case:i,partition:i<publicCases.length?'public':'holdout-fixture',status:pass?'pass':'fail',...(!pass?{expected,actual,final,observed,diagnostic:t.position.diagnostic,executionStatus:t.position.status}:{})};
    }catch(e){return {case:i,partition:i<publicCases.length?'public':'holdout-fixture',status:'fail',diagnostic:e.code??e.message};}
  });
  const passed=results.filter(x=>x.status==='pass').length;
  return {task:TASK,status:passed===results.length?'pass':'fail',passed,total:results.length,cases:results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const file=process.argv[2];if(!file||statSync(file).size>1_000_000)throw Error('Usage: evaluate.mjs candidate.json [--public-only]');
  const b=readFileSync(file);if(b.length>1_000_000)throw Error('Candidate too large');
  const result=evaluate(JSON.parse(b.toString('utf8')),{holdout:!process.argv.includes('--public-only')});
  console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='pass'?0:2;
 }catch(e){console.error(JSON.stringify({status:'error',diagnostic:e.message}));process.exitCode=1;}
}
