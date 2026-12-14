import {performance} from 'node:perf_hooks';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BatchSession,parse} from '../g2/dist/session.js';
import {CheckpointStore,encodeCheckpoint,restoreCheckpoint} from './checkpoint.mjs';
const root=mkdtempSync(join(tmpdir(),'cf-checkpoint-bench-'));
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
const round=x=>Math.round(x*1000)/1000;
try{
 const rows=[];
 for(const transitions of [10,100,300]){
  const s=new BatchSession(parse('signal x=0 every 1 ms {x=x+1 print(x)}'),[{until:transitions,inputs:[]}]);while(s.position().status==='paused')s.advance(1000);
  const suffix=[{until:transitions+1,inputs:[]}],b=encodeCheckpoint(s),store=new CheckpointStore(join(root,String(transitions))),id=store.save(s);
  const ops={encode:()=>encodeCheckpoint(s),restore:()=>restoreCheckpoint(b,id),load:()=>store.load(id),liveFork:()=>s.forkAtBarrier(suffix)};
  const times=Object.fromEntries(Object.keys(ops).map(k=>[k,[]]));
  for(let i=0;i<9;i++)for(const [key,fn] of Object.entries(ops)){const start=performance.now();fn();if(i>=2)times[key].push(performance.now()-start);}
  rows.push({transitions,bytes:b.length,records:s.trace().records.length,medianMs:Object.fromEntries(Object.entries(times).map(([k,v])=>[k,round(median(v))])),samplesMs:times});
 }
 console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,warmups:2,repeats:7,notes:'load includes file read + digest + replay; warm cache; liveFork only constructs an in-memory branch; no peak memory or crash testing',rows},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
