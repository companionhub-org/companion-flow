import assert from 'node:assert/strict';
import {BatchSession,parse,canonical,replayBatch} from '../g2/dist/session.js';
import {analyze} from '../future/future.mjs';
const stage=(until,inputs=[])=>({until,inputs});
const inject=(name,args,at)=>({kind:'inject',name,args,at});
const atoms=[1,2].flatMap(at=>[1,2].map(n=>inject('reserve',[n],at)));
const cases=[[],...atoms.map(a=>[a]),...atoms.flatMap(a=>atoms.map(b=>[a,b]))];
const configs=[{id:'identity'},{id:'commuted',commuted:true},{id:'amount',wrong:true},{id:'early',delay:4},{id:'late',delay:6},{id:'hidden',hidden:true},{id:'audit',audit:true}];
const source=c=>`signal balance=0 signal completed=0 event reserve(n) event audit() on reserve(n){balance=${c.commuted?'n+balance':c.wrong?'balance+n+1':'balance+n'} after ${c.delay??5} ms {balance=balance-1 completed=completed+1} ${c.hidden?'after 12 ms {balance=balance+1}':''}} on audit(){print(${c.audit?'completed':'balance'})}`;
const probe=[stage(16,[inject('audit',[],8)])];
const finish=(s,k=128)=>{while(s.position().status==='paused')s.advance(k);assert.equal(s.position().status,'complete');return s;};
const obs=t=>({state:{balance:t.finalState.memory.balance,completed:t.finalState.memory.completed},outputs:t.records.flatMap(r=>(r.outputs??[]).map(value=>({at:r.state.time[0],value})))});
// Domain-specific independent-of-runtime baseline; explicit ordering by timestamp then admission sequence.
function ordinary(c,inputs,end,withProbe){let balance=0,completed=0,seq=0;const jobs=inputs.map(x=>({at:x.at,seq:seq++,kind:'reserve',n:x.args[0]}));const outputs=[];let admitted=false;
for(;;){jobs.sort((a,b)=>a.at-b.at||a.seq-b.seq);if(withProbe&&!admitted&&(!jobs.length||jobs[0].at>4)){jobs.push({at:8,seq:seq++,kind:'audit'});admitted=true;continue;}const j=jobs.shift();if(!j||j.at>end)break;if(j.kind==='reserve'){balance+=j.n+(c.wrong?1:0);jobs.push({at:j.at+(c.delay??5),seq:seq++,kind:'expire'});if(c.hidden)jobs.push({at:j.at+12,seq:seq++,kind:'hidden'});}else if(j.kind==='expire'){balance--;completed++;}else if(j.kind==='hidden'){balance++;}else outputs.push({at:j.at,value:c.audit?completed:balance});}
return {state:{balance,completed},outputs};}
const same=(a,b)=>canonical(a)===canonical(b);
const base=configs[0], rows=[];let implementationAgreement=0, sliceChecks=0, forkChecks=0,replayChecks=0;
for(const c of configs){const spec={version:'flow-exploration-3-preview',baseline:source(base),candidate:source(c),prefix:[stage(0)],suffix:[stage(4)],axes:[{name:'arrivals',stage:0,choices:cases.map((inputs,i)=>({label:'case'+i,inputs}))}],observe:['balance','completed'],requirements:[{id:'wellformed',scope:'final',predicate:{op:'gte',left:{ref:'completed'},right:{lit:0}}}],maxScenarios:cases.length,maxWitnesses:1};
 const req={rules:[],probes:[{id:'audit',stages:probe}]};const f=analyze(spec,req),q=analyze(spec,{...req,rules:['queue']});
 for(let i=0;i<cases.length;i++){const inputs=cases[i],p=[stage(0),stage(4,inputs)];const s=finish(new BatchSession(parse(source(c)),p)),t=finish(s.forkAtBarrier(probe)).trace();const a=obs(s.trace()),b=obs(t),oa=ordinary(c,inputs,4,false),ob=ordinary(c,inputs,16,true);assert.deepEqual(a,oa);assert.deepEqual(b,ob);implementationAgreement+=2;
 const prefixDiff=!same(ordinary(base,inputs,4,false),oa),extendedDiff=!same(ordinary(base,inputs,16,true),ob),joint=prefixDiff||extendedDiff;
 const nativePrefix=f.rows[i].historyComparison==='changed',nativeProbe=f.rows[i].probes[0].status==='fail',nativeQueue=q.rows[i].checks.find(x=>x.id==='queue').status==='fail';assert.equal(nativePrefix,prefixDiff);assert.equal(nativePrefix||nativeProbe,joint);
 if(c.id==='identity'){const slow=finish(new BatchSession(parse(source(c)),[...p,...probe]),1).trace(),fast=finish(new BatchSession(parse(source(c)),[...p,...probe]),128).trace();assert.equal(canonical(slow),canonical(fast));sliceChecks++;assert.equal(canonical(t),canonical(fast));forkChecks++;assert.equal(canonical(replayBatch(t).trace()),canonical(t));replayChecks++;}
 rows.push({candidate:c.id,scenario:i,inputs,prefixDiff,extendedDiff,joint,nativePrefix,nativeProbe,nativeQueue});}}
const summaries=configs.map(c=>{const r=rows.filter(x=>x.candidate===c.id);return {candidate:c.id,scenarios:r.length,prefixDetected:r.filter(x=>x.prefixDiff).length,anyDetected:r.filter(x=>x.joint).length,extraDetected:r.filter(x=>!x.prefixDiff&&x.joint).length,queueOnly:r.filter(x=>x.nativeQueue&&!x.joint).length};});
console.log(JSON.stringify({protocol:'Q1',node:process.version,implementationAgreement,sliceChecks,forkChecks,replayChecks,summaries,rows},null,2));
