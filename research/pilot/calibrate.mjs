import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {canonical} from '../g2/dist/session.js';
import {TASKS} from '../evaluation/tasks.mjs';
import {sources,ir} from '../evaluation/references.mjs';
import {evaluate} from '../evaluation/evaluate.mjs';
import {mutations} from '../evaluation/mutations.mjs';
import {alternatives} from './alternatives.mjs';
import {assess,expectedCase} from './behavior.mjs';
const summarize=cases=>({passed:cases.filter(c=>c.pass).length,total:cases.length,failures:cases.filter(c=>!c.pass)});
const cases=Object.entries(TASKS).flatMap(([task,def])=>def.cases.map(c=>({task,case:c.id,plan:c.plan,...expectedCase(task,c)})));
// Only this fixed checked-in Python reference is executed. No dynamic source runner.
const py=spawnSync('python3',[fileURLToPath(new URL('./native.py',import.meta.url))],{input:JSON.stringify(cases.map(({expected,...r})=>r)),encoding:'utf8',timeout:10000,maxBuffer:2_000_000});
if(py.error||py.status!==0)throw Error(py.error?.message??py.stderr);
const results=JSON.parse(py.stdout);
const rows=Object.keys(TASKS).map(task=>{
 const text=assess(task,{format:'flow',program:sources[task]});
 const builder=assess(task,{format:'ir',program:ir[task]});
 const alternate={format:'flow',program:alternatives[task]};
 const alt=assess(task,alternate);
 const strict=evaluate(task,alternate);
 const native=cases.flatMap((c,i)=>c.task===task?[{case:c.case,pass:canonical(results[i])===canonical(c.expected),actual:results[i],expected:c.expected}]:[]);
 return {task,text:summarize(text),ir:summarize(builder),alternative:summarize(alt),strictAlternative:{passed:strict.passed,total:strict.total},python:summarize(native)};
});
const mutantRows=mutations.map(m=>({id:m.id,task:m.task,witness:m.witness,...summarize(assess(m.task,m.candidate))}));
console.log(JSON.stringify({scope:'author-calibration-not-AI-benchmark',rows,mutantRows},null,2));
