import {performance} from 'node:perf_hooks';
import {mkdtempSync,rmSync,readdirSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {isDeepStrictEqual as eq} from 'node:util';
import {cases,early,late,ask,g} from './cases.mjs';
import {oracle,shared,sharedOrdinary} from './pilot.mjs';import * as flow from './flow.mjs';import * as ts from './ordinary.js';
import {CheckpointStore,encodeCheckpoint} from '../checkpoint/checkpoint.mjs';
import {canonical} from '../g2/dist/session.js';
const elapsed=fn=>{const start=performance.now();const value=fn();return {ms:performance.now()-start,value};};
const med=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
const expected=oracle(cases,2), strategies={ordinary:()=>cases.map(a=>ts.run(a,2)),ordinaryShared:()=>sharedOrdinary(2),flowFull:()=>cases.map(a=>flow.run(a,2)),flowShared:()=>shared(2)};
const timings=Object.fromEntries(Object.keys(strategies).map(k=>[k,[]]));
for(let i=0;i<9;i++){const order=Object.keys(strategies);for(let j=0;j<order.length;j++){const k=order[(i+j)%order.length];const r=elapsed(strategies[k]);if(!eq(r.value,expected))throw Error(k);if(i>=2)timings[k].push(r.ms);}}
// Measure repository operations, not hypothetical dedup or fast restore. Each set
// uses the same actual student model, varying the length of a shared history.
function storage(prefixPairs,branches){const prefix=Array.from({length:prefixPairs},(_,i)=>[ask(),g(i+1)]).flat();const p=flow.session(prefix,2);const root=mkdtempSync(join(tmpdir(),'learn-store-'));try{
 const store=new CheckpointStore(root);const saveParent=elapsed(()=>store.save(p));const id=saveParent.value;
 const loads=[],forks=[],saves=[],exports=[],childBytes=[],ids=[];
 for(let i=0;i<branches;i++){const load=elapsed(()=>store.load(id));loads.push(load.ms);const suffix=[ask(),g(prefixPairs+1,i%2),...Array.from({length:i},()=>g(0))];
 const fork=elapsed(()=>flow.finish(load.value.forkAtBarrier(flow.plan(suffix,prefix.length))));forks.push(fork.ms);
 const child=fork.value;const save=elapsed(()=>store.save(child));saves.push(save.ms);ids.push(save.value);const exp=elapsed(()=>store.export(save.value));exports.push(exp.ms);childBytes.push(exp.value.length);if(!exp.value.equals(encodeCheckpoint(child)))throw Error('export mismatch');}
 const files=readdirSync(root).map(n=>statSync(join(root,n)));const parentBytes=encodeCheckpoint(p).length;
 const logicalBytes=files.reduce((n,s)=>n+s.size,0);const prefixRecordBytes=Buffer.byteLength(canonical(p.trace().records));
 return {prefixPairs,branches,objects:files.length,parentBytes,logicalBytes,allocatedFileBytes:files.reduce((n,s)=>n+s.blocks*512,0),childBytes,saveParentMs:saveParent.ms,medianLoadMs:med(loads),medianForkAndContinueMs:med(forks),medianSaveMs:med(saves),medianExportMs:med(exports),rawMs:{loads,forks,saves,exports},prefixRecordBytes,duplicatedPrefixRecordBytesEstimate:branches*prefixRecordBytes,uniqueChildren:new Set(ids).size};
 }finally{rmSync(root,{recursive:true,force:true});}}
const report={scope:'single local Node process, seven measured rounds after two warmups; ordinary has no full runtime trace, Flow includes it; storage single workload per size, OS cache not controlled',node:process.version,platform:process.platform,cases:cases.length,observations:expected.reduce((n,a)=>n+a.length,0),execution:{rawMs:timings,medianMs:Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,med(v)]))},storage:[storage(4,16),storage(32,16),storage(128,16)]};
console.log(JSON.stringify(report,null,2));
