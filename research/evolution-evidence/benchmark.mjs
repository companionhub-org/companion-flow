// Local comparison: same three sources, different historical verification duties.
import {performance} from 'node:perf_hooks';import {mkdtempSync,rmSync,readdirSync,statSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {EvidenceEvolutionStore} from './ledger.mjs';import {EvolutionStore} from '../evolution/evolution.mjs';import {plan} from '../evolution-search/search.mjs';import {sequence,nextRequest} from './fixtures.mjs';
const root=mkdtempSync(join(tmpdir(),'flow-evproof-bench-'));
try{const {policy,request}=sequence(),dirs=['v1','v2'].map(v=>join(root,v)),a=new EvolutionStore(dirs[0],policy),b=new EvidenceEvolutionStore(dirs[1],policy);const g=b.initialize().record,d1=plan(b,policy,g.id,request),r1=b.commit(g.id,request,d1,1).record,q2=nextRequest(r1.source,request),d2=plan(b,policy,r1.id,q2),r2=b.commit(r1.id,q2,d2,1).record;const g1=a.initialize().record,a1=a.propose(g1.id,r1.source).record,a2=a.propose(a1.id,r2.source).record;
 const h=[a2.id,r2.id],stores=[a,b];const aa=a.inspect(h[0]),bb=b.inspect(h[1]);if(JSON.stringify(aa.records.map(r=>r.source))!==JSON.stringify(bb.records.map(r=>r.source)))throw Error('source mismatch');
 const sizes=dirs.map(p=>readdirSync(p).map(f=>statSync(join(p,f)).size));const raw=[[],[]];
 for(let i=-2;i<9;i++)for(const j of (i%2===0?[0,1]:[1,0])){const t=performance.now();stores[j].inspect(h[j]);const ms=performance.now()-t;if(i>=0)raw[j].push(ms);}
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
 console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,warmups:2,iterations:9,method:'alternating pinned inspect; same three sources; v1 checks edge acceptance, v2 additionally replays the search; same process, no disk cache flush',records:3,versions:['v1','v2'],bytesByRecord:sizes,totalBytes:sizes.map(a=>a.reduce((x,y)=>x+y,0)),rawMs:raw,medianMs:raw.map(median)},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
