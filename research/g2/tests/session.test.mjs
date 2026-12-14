import test from 'node:test';
import assert from 'node:assert/strict';
import {BatchSession,parse,canonical,replayBatch} from '../dist/session.js';
import {Runtime,parse as oldParse} from '../../../dist/index.js';
const finish=(s,n=100)=>{while(s.position().status==='paused')s.advance(n);return s.trace();};
const run=(source,plan,limits={},grants={},n=100)=>finish(new BatchSession(parse(source),plan,limits,grants),n);
const output=t=>t.records.flatMap(r=>r.outputs??[]);
const persisted=t=>JSON.parse(JSON.stringify(t));
const verify=t=>assert.equal(canonical(replayBatch(persisted(t)).trace()),canonical(t));
const plan=[{until:10,inputs:[]}];
test('G2: legacy negative control and new slice invariance at journal=3',()=>{
  const src='signal x=0 after 10 ms { x=x+1 }';const a=new Runtime(oldParse(src),{journal:3}),b=new Runtime(oldParse(src),{journal:3});a.runUntil(10);b.runUntil(5);b.runUntil(10);assert.equal(a.state().memory.x,1);assert.equal(b.state().memory.x,0);
  const x=run(src,plan,{journal:3},{},1),y=run(src,plan,{journal:3},{},100);assert.deepEqual(x,y);assert.equal(x.finalState.memory.x,1);assert.equal(x.position.status,'complete');verify(x);
});
test('empty frontiers consume neither semantic fuel nor records; T is last transition',()=>{
  const src='signal x=1 after 10 ms {print(x)}';const a=run(src,plan),b=run(src,[{until:2,inputs:[]},{until:5,inputs:[]},...plan]);assert.deepEqual(a.records,b.records);assert.deepEqual(a.finalState,b.finalState);assert.equal(b.position.frontier,10);verify(b);
  const c=run('signal x=1',[{until:10,inputs:[]}]);assert.deepEqual(c.finalState.time,[0,0]);assert.equal(c.position.frontier,10);
});
test('closed frontier rejects retroactive and equal-time future admissions',()=>{
  for(const at of [0,5])assert.throws(()=>new BatchSession(parse('event x()'),[{until:5,inputs:[]},{until:10,inputs:[{kind:'inject',name:'x',args:[],at}]}]),/E_PLAN/);
  const t=run('event x() on x(){print(3)}',[{until:5,inputs:[]},{until:10,inputs:[{kind:'inject',name:'x',args:[],at:6}]}]);assert.deepEqual(output(t),[3]);verify(t);
});
test('already admitted future work and simulated replies survive barrier',()=>{
  const p='signal x=0 event done(id,ok,v) on done(id,ok,v){x=v print(x)} request mock(1) then done';
  const stages=[{until:5,inputs:[{kind:'respond',id:0,ok:true,value:4,at:10}]},{until:10,inputs:[]}];
  const s=new BatchSession(parse(p),stages,{}, {mock:'number'});s.advance(2);const before=s.trace();assert.equal(before.position.frontier,5);assert.equal(before.finalState.pending[0].status,'responded');assert.equal(before.finalState.queue[0].key[0],10);verify(before);const after=finish(s,1);assert.deepEqual(output(after),[4]);assert.deepEqual(after.finalState.pending,[]);verify(after);
});
test('late response requires earlier request, duplicate response rejects without altering prefix',()=>{
  const src='event done(id,ok,v) on done(id,ok,v){print(v)} after 2 ms {request mock(1) then done}';
  const stages=[{until:2,inputs:[]},{until:10,inputs:[{kind:'respond',id:1,ok:true,value:8,at:3},{kind:'respond',id:1,ok:true,value:9,at:4}]}];
  const t=run(src,stages,{}, {mock:'number'});assert.equal(t.position.status,'rejected');assert.equal(t.position.diagnostic,'E_INPUT');assert.equal(t.actions.length,1);assert.equal(t.finalState.pending[0].status,'responded');verify(t);
});
test('archive exhaustion rolls back entire candidate, including fuel, ID, time and queue',()=>{
  const p=parse('signal x=0 after 1 ms {x=1 print(x) after 2 ms {print(2)}}');const s=new BatchSession(p,plan,{journal:2});const before=s.trace();s.advance();const t=s.trace();assert.equal(t.position.status,'infrastructure-abort');assert.deepEqual(t.finalState,before.finalState);assert.deepEqual(t.records,before.records);assert.deepEqual(t.actions,before.actions);verify(t);
});
test('archive abort also preserves prefix when candidate would semantically fault',()=>{
  const s=new BatchSession(parse('signal x=1 derive d=1/x after 1 ms {print(8) x=0}'),plan,{journal:2});const before=s.trace();s.advance();const t=s.trace();assert.equal(t.position.status,'infrastructure-abort');assert.deepEqual(t.finalState,before.finalState);assert.deepEqual(t.records,before.records);verify(t);
});
test('semantic fault records rollback and consumes trigger; distinct from archive abort',()=>{
  const t=run('signal x=1 derive d=1/x after 1 ms {print(8) x=0} after 2 ms {print(9)}',plan);assert.equal(t.position.status,'faulted');assert.equal(t.position.diagnostic,'E_DIV_ZERO');assert.equal(t.finalState.memory.x,1);assert.equal(t.finalState.queue.length,1);assert.deepEqual(output(t),[]);verify(t);
});
test('rejected admission does not alter kernel; archive rejection distinct',()=>{
  for(const [limits,name,status] of [[{},'bad','rejected'],[{journal:2},'ok','infrastructure-abort']]){const s=new BatchSession(parse('event ok()'),[{until:10,inputs:[{kind:'inject',name,args:[],at:1}]}],limits);const before=s.trace();s.advance();const t=s.trace();assert.equal(t.position.status,status);assert.deepEqual(t.records,before.records);assert.deepEqual(t.finalState,before.finalState);assert.deepEqual(t.actions,[]);verify(t);}
});
test('observations and caller changes cannot mutate session; replay prefix can continue',()=>{
  const p=parse('signal x=0 every 1 ms {x=x+1 print(x)}'),stages=[{until:5,inputs:[]}];const s=new BatchSession(p,stages);p.signals.x=90;stages[0].until=99;s.advance(2);const t=s.trace();s.state().memory.x=99;s.position().progress=99;s.trace().records.length=0;assert.deepEqual(s.trace(),t);const r=replayBatch(persisted(t));assert.deepEqual(finish(r,3),finish(s,1));
});
test('replay rejects changed output, progress, configuration, plan or frontier',()=>{
  const t=run('after 1 ms {print(2)}',plan);for(const edit of [u=>u.records.at(-1).outputs[0]=3,u=>u.position.progress++,u=>u.limits.fuel++,u=>u.plan[0].until++,u=>u.position.frontier++]){const u=persisted(t);edit(u);assert.throws(()=>replayBatch(u),/E_REPLAY/);}
});
test('slice invariance across 80 generated schedules, semantic/archival limits and replay',()=>{
  for(let i=0;i<80;i++){
    const src=`signal x=1 derive y=x*2 event add(n) on add(n){x=x+n print(y)} every ${1+i%3} ms {emit add(1)} after 4 ms {emit add(2)}`;
    const p=[{until:3,inputs:[{kind:'inject',name:'add',args:[i%5],at:2}]},{until:8,inputs:[{kind:'inject',name:'add',args:[-1],at:6}]}];const limits={fuel:30+i*20,journal:3+i%25};
    // Constructor failures have no trace and are a distinct outcome.
    let a;try{a=run(src,p,limits,{},1);}catch(e){assert.throws(()=>run(src,p,limits,{},17),{message:e.message});continue;}
    const b=run(src,p,limits,{},17);assert.deepEqual(a,b);verify(a);
  }
});
test('invalid plan and invalid slice sizes rejected before work',()=>{
  const p=parse('print(1)');for(const q of [[],[{until:-1,inputs:[]}],[{until:2,inputs:[]},{until:2,inputs:[]}],[{until:1,inputs:[{kind:'step'}]}]])assert.throws(()=>new BatchSession(p,q),/E_PLAN/);const s=new BatchSession(p,plan);const t=s.trace();for(const n of [0,-1,NaN,10001,1.5])assert.throws(()=>s.advance(n),/E_SLICE/);assert.deepEqual(s.trace(),t);
});
test('byte caps abort without discarding earlier successful transitions',()=>{
  const src='signal x=0 after 1 ms {x=1 print(x)} after 2 ms {x=2 print(x)}';
  const p=parse(src),baseline=run(src,plan);const cap=baseline.records.slice(0,3).reduce((n,r)=>n+canonical(r).length,0);
  const s=new BatchSession(p,plan,{historyChars:cap});s.advance();const prefix=s.trace();assert.deepEqual(output(prefix),[1]);s.advance();const stopped=s.trace();assert.equal(stopped.position.status,'infrastructure-abort');assert.deepEqual(stopped.records,prefix.records);assert.deepEqual(stopped.finalState,prefix.finalState);verify(stopped);
});
test('a changed plan is a changed experiment, not a UI slice',()=>{
  const src='signal x=0 event add(n) on add(n){x=x+n}';const a=run(src,[{until:10,inputs:[{kind:'inject',name:'add',args:[1],at:8}]}]);const b=run(src,[{until:5,inputs:[]},{until:10,inputs:[{kind:'inject',name:'add',args:[2],at:8}]}]);assert.equal(a.finalState.memory.x,1);assert.equal(b.finalState.memory.x,2);verify(a);verify(b);
});
