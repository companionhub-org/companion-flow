// Local exploratory benchmark; no comparisons with other languages.
import {performance} from 'node:perf_hooks';
import {Runtime,canonical} from '../dist/index.js';
console.log(`Node ${process.version}; ${process.platform}/${process.arch}; median of 5 measured runs after one warmup`);
console.log('signals,20 admissions+steps ms,trace chars,fuel spent during those steps');
for(const n of [100,1000,5000]){
 const program={signals:Object.fromEntries(Array.from({length:n},(_,i)=>['s'+i,0])),derives:[],events:{tick:[]},handlers:[{event:'tick',body:[{set:'s0',value:{op:'+',left:{ref:'s0'},right:{lit:1}}}]}]};
 const times=[];let chars=0,fuel=0;
 for(let j=0;j<6;j++){
  const r=new Runtime(program,{fuel:2_000_000,perTransaction:100_000,historyChars:16_000_000});const before=r.state().fuel;const start=performance.now();
  for(let i=0;i<20;i++){r.inject('tick',[],i+1);r.step();}
  const elapsed=performance.now()-start;if(j)times.push(elapsed);
  if(r.state().lifecycle!=='ready'||r.state().memory.s0!==20)throw Error('Invalid benchmark result');
  chars=canonical(r.trace()).length;fuel=before-r.state().fuel;
 }
 times.sort((a,b)=>a-b);console.log(`${n},${times[2].toFixed(2)},${chars},${fuel}`);
}
