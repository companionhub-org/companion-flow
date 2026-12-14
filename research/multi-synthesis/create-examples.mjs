import {mkdirSync,writeFileSync} from 'node:fs';import {double,mixed} from './fixtures.mjs';import {synthesize,encode,verify,witness} from './multi.mjs';
const dir=new URL('./examples/',import.meta.url);mkdirSync(dir,{recursive:true});const write=(n,k,v)=>writeFileSync(new URL(`${n}.${k}`,dir),v);const json=v=>JSON.stringify(v,null,2)+'\n';
const [b,bq]=double();bq.maxCandidates=6;
const [p,pq]=double();p.baseline=p.baseline.replace('z=v*5','z=v*5 print(z)');pq.preserve=[{scope:'all',channel:'outputs'}];
for(const [name,s,q] of [['double-32',...double(32)],['mixed',...mixed()],['budget',b,bq],['preservation',p,pq]]){
 const r=synthesize(s,q),text=encode(s,q,r),v=verify(JSON.parse(text),s,q);write(name,'spec.json',json(s));write(name,'request.json',json(q));write(name,'evidence.json',text);write(name,'verified.json',json(v));if(r.selected)write(name,'synthesized.flow',r.selected.source);const first=r.trials.find(t=>t.outcome==='rejected');if(first)write(name,'witness.json',json(witness(s,q,first.id)));console.log(name,JSON.stringify(v.summary), 'referenceCandidateRuns',v.referenceCandidateRuns,'bytes',Buffer.byteLength(text));
}
