import fs from 'node:fs';import {sites} from './ast.mjs';import {change,encode,verify} from './change.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL(`../repair/examples/${n}.spec.json`,import.meta.url)));
const write=(name,v)=>fs.writeFileSync(new URL(`examples/${name}`,import.meta.url),typeof v==='string'?v:JSON.stringify(v,null,2)+'\n');
for(const name of ['resource','service']){
 const s=read(name),target=sites(s.baseline).find(z=>name==='resource'?JSON.stringify(z.path)==='["handlers",2,"body",0,"value"]':z.kind==='duration');
 const q={requirement:name==='resource'?'nonnegative':'timely',target,alternatives:name==='resource'?[{id:'noop',replacement:{ref:'x'}},{id:'unknown',replacement:{ref:'missing'}},{id:'restore',replacement:{op:'-',left:{ref:'x'},right:{ref:'n'}}}]:[{id:'late',replacement:5},{id:'deadline',replacement:3}],maxCandidates:3,preserve:name==='resource'?[{scope:'all',channel:'outputs'}]:[{scope:'all',channel:'final'},{scope:'all',channel:'outputValues'}]};
 const result=change(s,q),doc=encode(s,q,result);write(`${name}.spec.json`,s);write(`${name}.request.json`,q);write(`${name}.evidence.json`,doc);write(`${name}.verified.json`,verify(JSON.parse(doc),s,q));if(result.selected)write(`${name}.changed.flow`,result.selected.source);console.log(name,result.summary,result.trials.map(t=>({id:t.id,outcome:t.outcome})));
}
// A deliberate conflict: repairing state by changing a charge also changes an
// observable billed amount. Explicit all-scenario preservation rejects it.
{
 const s={version:'flow-exploration-2-preview',baseline:'signal x=10 signal charge=0 event spend(n) on spend(n){charge=n*2 x=x-charge print(charge)}',prefix:[{until:0,inputs:[]}],suffix:[{until:4,inputs:[]}],axes:[{name:'work',stage:0,choices:[{label:'idle',inputs:[]},{label:'work',inputs:[{kind:'inject',name:'spend',args:[6],at:1}]}]}],observe:['x'],requirements:[{id:'safe',scope:'final',predicate:{op:'gte',left:{ref:'x'},right:{lit:0}}}],maxScenarios:2,maxWitnesses:1};
 const q={requirement:'safe',target:sites(s.baseline).find(z=>JSON.stringify(z.path)==='["handlers",0,"body",0,"value"]'),alternatives:[{id:'change_charge',replacement:{ref:'n'}}],maxCandidates:1,preserve:[{scope:'all',channel:'outputValues'}]};
 write('preservation.spec.json',s);
 for(const [name,request] of [['preservation',q],['permissive',{...q,preserve:[]}]]){const result=change(s,request),doc=encode(s,request,result);write(`${name}.request.json`,request);write(`${name}.evidence.json`,doc);write(`${name}.verified.json`,verify(JSON.parse(doc),s,request));console.log(name,result.summary,result.trials);}
}
