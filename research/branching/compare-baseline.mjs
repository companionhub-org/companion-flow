// Usage: node research/branching/compare-baseline.mjs /path/to/unmodified/companion-flow
// Both implementations execute identical input in the same Node process.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import * as live from '../worlds/dist/worlds.js';
import {Kernel as LiveKernel,canonical} from '../g2/dist/kernel.js';
const baseline=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('Path to unmodified Behavioral Pilot companion-flow required');
const old=await import(pathToFileURL(join(baseline,'research/worlds/dist/worlds.js')));
const {Kernel:OldKernel}=await import(pathToFileURL(join(baseline,'research/g2/dist/kernel.js')));
const read=name=>JSON.parse(readFileSync(new URL('../worlds/examples/'+name+'.json',import.meta.url),'utf8'));
const stage=(until,inputs=[])=>({until,inputs});
const make=(prefix,worlds)=>({version:'flow-worlds-1-preview',source:'signal x=0 signal rate=1 derive d=x*3 every 1 ms {x=x+rate print(d)} event setRate(v) on setRate(v){rate=v}',prefix:[stage(prefix)],worlds:Array.from({length:worlds},(_,i)=>({name:'w'+i,suffix:[stage(prefix+10,[{kind:'inject',name:'setRate',args:[i+1],at:prefix+1}])]})),checks:Array.from({length:worlds},(_,i)=>({id:'c'+i,world:'w'+i,scope:'final',field:'memory',name:'x',op:'eq',value:prefix+1+(i+1)*9})),limits:{journal:256}});
function count(api,K,spec){const f=K.prototype.dispatchOne;let calls=0;K.prototype.dispatchOne=function(){calls++;return f.call(this);};try{const result=api.runExperiment(spec);return {calls,result};}finally{K.prototype.dispatchOne=f;}}
function measure(fn){const t=performance.now();fn();return performance.now()-t;}
function stats(xs){const s=[...xs].sort((a,b)=>a-b);return {medianMs:s[Math.floor(s.length/2)],minMs:s[0],maxMs:s.at(-1),rawMs:xs};}
const cases=[['reservoir-demo',read('reservoir')],['calibration-demo',read('calibration')],...[0,20,80,160].map(p=>[`prefix-${p}-4-worlds`,make(p,4)]),['prefix-160-2-worlds',make(160,2)]];
const result=[];
for(const [name,spec] of cases){
 const a=count(old,OldKernel,spec),b=count(live,LiveKernel,spec);
 assert.equal(canonical(a.result),canonical(b.result));
 assert.equal(old.encodeDocument(spec,a.result),live.encodeDocument(spec,b.result));
 assert.ok(b.result.worlds.every(w=>w.trace.position.status==='complete'));
 const n=t=>t.records.filter(r=>r.kind==='transition'||r.kind==='fault').length;
 assert.equal(b.calls,n(b.result.prefix)+b.result.worlds.reduce((sum,w)=>sum+n(w.trace)-n(b.result.prefix),0));
 assert.equal(a.calls-b.calls,2*spec.worlds.length*n(b.result.prefix));
 if(name.startsWith('prefix-'))assert.equal(b.result.status,'pass');
 const encoded=live.encodeDocument(spec,b.result);
 const bytes=Buffer.byteLength(encoded);
 assert.equal(live.verifyDocument(JSON.parse(old.encodeDocument(spec,a.result)),spec).status,'verified');
 assert.equal(old.verifyDocument(JSON.parse(encoded),spec).status,'verified');
 for(let i=0;i<2;i++){old.runExperiment(spec);live.runExperiment(spec);}
 const timesA=[],timesB=[];
 for(let i=0;i<9;i++){
   if(i%2===0){timesA.push(measure(()=>old.runExperiment(spec)));timesB.push(measure(()=>live.runExperiment(spec)));}
   else{timesB.push(measure(()=>live.runExperiment(spec)));timesA.push(measure(()=>old.runExperiment(spec)));}
 }
 const baseline=stats(timesA),optimized=stats(timesB);
 result.push({name,prefixDispatches:b.result.prefix.records.filter(r=>r.kind==='transition').length,worlds:spec.worlds.length,oldDispatches:a.calls,newDispatches:b.calls,baseline,optimized,speedup:baseline.medianMs/optimized.medianMs,encodedBytes:bytes,exactDocumentMatch:true,mutualVerification:true});
}
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,warmups:2,repetitions:9,measurement:'runExperiment only, alternating order; excludes instrumentation, verifyDocument and encoding',result},null,2));
