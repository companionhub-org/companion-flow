import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
import {cases,early,late,generated,mutants} from './cases.mjs';
import * as flow from './flow.mjs';
import * as ts from './ordinary.js';
export const oracle=(cases,threshold)=>JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./oracle.py',import.meta.url))],{input:JSON.stringify({cases,threshold}),encoding:'utf8',maxBuffer:16_000_000}));
export const compare=(actions,expected,observed)=>{const i=Array.from({length:Math.max(expected.length,observed.length)},(_,i)=>i).find(i=>!eq(expected[i],observed[i]));return i===undefined?null:{step:i+1,input:actions[i]??null,expected:expected[i]??null,actual:observed[i]??null};};
export function evaluate(){
 const result={contract:'learn-policy-v1',publicCases:cases.length,generatedCases:generated.length,versions:[],mutants:[],equivalent:null,policyChange:null};
 const expect2=oracle(cases,2),expect3=oracle(cases,3);
 for(const threshold of [2,3]){
  const all=[...cases,...generated],expected=oracle(all,threshold);let flowPass=0,tsPass=0;
  for(let i=0;i<all.length;i++){if(!compare(all[i],expected[i],flow.run(all[i],threshold)))flowPass++;if(!compare(all[i],expected[i],ts.run(all[i],threshold)))tsPass++;}
  result.versions.push({threshold,cases:all.length,flowPass,tsPass});
 }
 for(const variant of mutants){const row={variant,flowDetected:0,tsDetected:0,first:null};for(let i=0;i<cases.length;i++){
  const a=compare(cases[i],expect2[i],flow.run(cases[i],2,variant));const b=compare(cases[i],expect2[i],ts.run(cases[i],2,variant));
  if(a)row.flowDetected++;if(b)row.tsDetected++;if(a&&!row.first)row.first={index:i,actions:cases[i].slice(0,a.step),...a};
 }result.mutants.push(row);}
 result.equivalent={flowPassed:cases.filter((c,i)=>!compare(c,expect2[i],flow.run(c,2,'equivalent'))).length,domain:cases.length};
 const changed=cases.map((c,i)=>({i,diff:compare(c,expect2[i],expect3[i])})).filter(x=>x.diff);
 result.policyChange={changed:changed.length,unchanged:cases.length-changed.length,progressPreserved:expect2.every((rows,i)=>rows.every((r,j)=>r.state.progress===expect3[i][j].state.progress)),assignmentsAndOutputsPreserved:expect2.every((rows,i)=>rows.every((r,j)=>r.output===expect3[i][j].output&&r.state.active===expect3[i][j].state.active&&r.state.serial===expect3[i][j].state.serial)),first:changed[0]};
 return result;
}
export function shared(threshold=2){const rows=[];for(const a of early){const parent=flow.session(a,threshold);for(const b of late)rows.push(flow.project(flow.finish(parent.forkAtBarrier(flow.plan(b,a.length)))));}return rows;}
export function sharedOrdinary(threshold=2){const rows=[];for(const a of early){const prefix=ts.run(a,threshold);for(const b of late){let s=prefix.at(-1).state;const rest=b.map(input=>{const row=ts.step(s,input,threshold);s=row.state;return row;});rows.push([...prefix,...rest]);}}return rows;}
