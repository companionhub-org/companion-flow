import {statSync,readFileSync} from 'node:fs';
import {assess} from './behavior.mjs';
try {
 if(process.argv.length!==4)throw Error('Usage: score-reviewed.mjs task candidate.json (human-reviewed data only)');
 const [, ,task,file]=process.argv;
 if(statSync(file).size>250000)throw Error('Candidate too large');
 const b=readFileSync(file);if(b.length>250000)throw Error('Candidate too large');
 const c=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
 if(!c||typeof c!=='object'||Object.keys(c).length!==2||!Object.hasOwn(c,'format')||!Object.hasOwn(c,'program'))throw Error('Expected only format and program');
 const cases=assess(task,c),passed=cases.filter(x=>x.pass).length;
 console.log(JSON.stringify({scope:'public-calibration-only',task,passed,total:cases.length,status:passed===cases.length?'PASS':'FAIL',cases},null,2));
 process.exitCode=passed===cases.length?0:2;
}catch(e){console.error(JSON.stringify({status:'INVALID_OR_HARNESS_ERROR',diagnostic:e.message}));process.exitCode=1;}
