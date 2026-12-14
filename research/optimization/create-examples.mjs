import {mkdirSync,writeFileSync} from 'node:fs';
import {tradeoff,latency} from './fixtures.mjs';
import {optimize,encode,verify,inspect} from './optimize.mjs';
const dir=new URL('./examples/',import.meta.url);mkdirSync(dir,{recursive:true});const write=(n,k,v)=>writeFileSync(new URL(`${n}.${k}`,dir),v);const json=v=>JSON.stringify(v,null,2)+'\n';
const [b,bq]=tradeoff();bq.search.maxCandidates=4;
const [p,pq]=tradeoff();pq.search.preserve=[{scope:'all',channel:'final'}];
for(const [name,s,q] of [['tradeoff',...tradeoff()],['tradeoff-32',...tradeoff(32)],['latency',...latency()],['budget',b,bq],['preservation',p,pq]]){
 const r=optimize(s,q),text=encode(s,q,r),v=verify(JSON.parse(text),s,q);write(name,'spec.json',json(s));write(name,'request.json',json(q));write(name,'evidence.json',text);write(name,'verified.json',json(v));for(const x of r.frontier)write(name,`candidate-${x.id}.flow`,x.source);if(r.frontier.length)write(name,'inspection.json',json(inspect(s,q,r.frontier[0].id,1)));console.log(name,JSON.stringify(v),'bytes',Buffer.byteLength(text));
}
