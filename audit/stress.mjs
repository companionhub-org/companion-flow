// Small exploratory scaling probe, not a production benchmark.
import {Runtime,canonical} from '../dist/runtime.js';
import {performance} from 'node:perf_hooks';
console.log('Node',process.version,'platform',process.platform,process.arch);
console.log('20 inject+step pairs; one scalar changed; full journaling; median of 3 runs');
for(const n of [100,1000,5000]){
  const times=[];let chars,fuel;
  for(let rep=0;rep<3;rep++){
    const program={signals:Object.fromEntries(Array.from({length:n},(_,i)=>['s'+i,0])),derives:[],events:{go:['n']},handlers:[{event:'go',body:[{set:'s0',value:{ref:'n'}}]}]};
    const r=new Runtime(program);const before=r.state().fuel;const start=performance.now();
    for(let i=0;i<20;i++){r.inject('go',[i],i);r.step();}
    times.push(performance.now()-start);fuel=before-r.state().fuel;chars=canonical(r.trace()).length;
    if(r.state().lifecycle!=='ready'||r.state().memory.s0!==19)throw Error('unexpected state');
  }
  console.log(JSON.stringify({signals:n,medianMs:+times.sort((a,b)=>a-b)[1].toFixed(2),traceChars:chars,fuelSpent:fuel}));
}
