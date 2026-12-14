import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {explore,exploreShared,encode,VERSION} from '../exploration/engine.mjs';
import {Kernel} from '../g2/dist/kernel.js';
const fixture=name=>JSON.parse(readFileSync(new URL(`../exploration/examples/${name}.json`,import.meta.url),'utf8'));
function staged(sizes,span){
 return {version:VERSION,baseline:'signal x=0 signal r=1 event rate(v) on rate(v){r=v} every 1 ms{x=x+r}',prefix:[{until:1,inputs:[]}],suffix:sizes.map((_,i)=>({until:1+(i+1)*span,inputs:[]})),axes:sizes.map((n,i)=>({name:'axis'+i,stage:i,choices:Array.from({length:n},(_,j)=>({label:'v'+j,inputs:[{kind:'inject',name:'rate',args:[j+1],at:2+i*span}]}))})),observe:['x','r'],requirements:[{id:'safe',scope:'commits',predicate:{op:'gte',left:{ref:'x'},right:{lit:0}}}],maxScenarios:sizes.reduce((a,b)=>a*b,1),maxWitnesses:1};
}
const cases=[['reservoir',fixture('reservoir-compare')],['companion',fixture('companion-compare')],['single-stage',staged([16],12)],['two-stages',staged([4,8],15)],['three-stages',staged([4,4,8],15)],['late-variation',staged([1,1,16],30)],['early-fault',{...staged([2,8],15),baseline:'signal x=0 signal r=1 event rate(v) on rate(v){r=1/(v-1)} every 1 ms{x=x+r}'}]];
const methods={reference:explore,shared:exploreShared};
function invoke(fn,s){const start=performance.now();const text=encode(s,fn(s));return {ms:performance.now()-start,text};}
function dispatchCount(fn,s){let n=0;const dispatch=Kernel.prototype.dispatchOne;Kernel.prototype.dispatchOne=function(){n++;return dispatch.call(this);};try{const text=encode(s,fn(s));return {n,text};}finally{Kernel.prototype.dispatchOne=dispatch;}}
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
if(process.argv[2]==='--one'){
 const mode=process.argv[3],name=process.argv[4],s=cases.find(c=>c[0]===name)?.[1];if(!s||!methods[mode])throw Error('E_USAGE');const r=invoke(methods[mode],s);console.log(JSON.stringify({mode,name,ms:r.ms,bytes:Buffer.byteLength(r.text),summary:JSON.parse(r.text).result.summary}));
}else{
 const results=[];for(const [name,s] of cases){
  const counts=Object.fromEntries(Object.entries(methods).map(([k,f])=>[k,dispatchCount(f,s)]));assert.equal(counts.reference.text,counts.shared.text);
  const times={reference:[],shared:[]};for(let i=0;i<2;i++)for(const fn of Object.values(methods))assert.equal(invoke(fn,s).text,counts.reference.text);
  for(let i=0;i<7;i++){const order=i%2?['shared','reference']:['reference','shared'];for(const mode of order){const r=invoke(methods[mode],s);assert.equal(r.text,counts.reference.text);times[mode].push(r.ms);}}
  const summary=JSON.parse(counts.reference.text).result.summary;results.push({name,visited:summary.visited,versions:s.candidate?2:1,bytes:Buffer.byteLength(counts.reference.text),equalEvidence:true,dispatches:{reference:counts.reference.n,shared:counts.shared.n},medianMs:{reference:median(times.reference),shared:median(times.shared)},samplesMs:times});
 }
 console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,warmups:2,repetitions:7,scope:'explore + compact encode, same process, alternating order, instrumented counts in separate run; not verifier time',results},null,2));
}
