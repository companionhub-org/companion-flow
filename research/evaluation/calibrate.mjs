import assert from 'node:assert/strict';
import {TASKS} from './tasks.mjs';import {evaluate} from './evaluate.mjs';import {sources,ir} from './references.mjs';import {mutations} from './mutations.mjs';
const reference=[];for(const task of Object.keys(TASKS))for(const format of ['flow','ir']){const r=evaluate(task,{format,program:format==='flow'?sources[task]:ir[task]});assert.equal(r.status,'PASS');reference.push({task,format,passed:r.passed,total:r.total});}
const results=mutations.map(m=>{const r=evaluate(m.task,m.candidate),w=r.cases.find(c=>c.id===m.witness);return {id:m.id,task:m.task,status:r.status,detected:r.status!=='PASS',witness:m.witness,witnessStatus:w.status,firstDifferentRecord:w.firstDifferentRecord??null,passed:r.passed,total:r.total};});
const equivalent=Object.keys(TASKS).map(task=>({task,status:evaluate(task,{format:'flow',program:'\n '+sources[task]+'\n'}).status}));
console.log(JSON.stringify({scope:'developer-curated-calibration-not-AI-study',references:reference,mutations:results,detected:results.filter(r=>r.detected).length,total:results.length,equivalentControls:equivalent,score:results.filter(r=>r.detected).length/results.length},null,2));
if(results.some(r=>!r.detected||r.witnessStatus==='PASS')||equivalent.some(r=>r.status!=='PASS'))process.exitCode=1;
