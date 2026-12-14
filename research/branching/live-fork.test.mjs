import test from 'node:test';
import assert from 'node:assert/strict';
import {BatchSession,parse,canonical,replayBatch} from '../g2/dist/session.js';
import {Kernel} from '../g2/dist/kernel.js';
import {finish,forkAtBarrier,runExperiment} from '../worlds/dist/worlds.js';
import {readFileSync} from 'node:fs';
const stage=(until,inputs=[])=>({until,inputs});
const inject=(name,args,at)=>({kind:'inject',name,args,at});
const reply=(id,value,at)=>({kind:'respond',id,ok:true,value,at});
const equal=(a,b)=>assert.equal(canonical(a),canonical(b));
const verify=t=>equal(replayBatch(JSON.parse(JSON.stringify(t))).trace(),t);
function check(parent,suffix,slice=3){
 const prefix=parent.trace();
 const fresh=finish(new BatchSession(prefix.program,[...prefix.plan,...suffix],prefix.limits,prefix.capabilities),slice);
 const branch=parent.forkAtBarrier(suffix);
 equal(branch.state(),prefix.finalState);
 equal(branch.trace().records,prefix.records);
 equal(branch.trace().actions,prefix.actions);
 equal(branch.position(),{...prefix.position,status:'paused'});
 const actual=finish(branch,slice);
 equal(actual,fresh);verify(actual);equal(parent.trace(),prefix);
 return branch;
}
const complete=(source,plan,limits={},caps={})=>{const s=new BatchSession(parse(source),plan,limits,caps);finish(s);return s;};
test('live fork does not dispatch or initialize prefix again',()=>{
 const p=complete('signal x=0 every 1 ms{x=x+1}',[stage(20)]);
 const dispatch=Kernel.prototype.dispatchOne,transaction=Kernel.prototype.transaction;
 let ds=0,ts=0;
 Kernel.prototype.dispatchOne=function(){ds++;return dispatch.call(this);};
 Kernel.prototype.transaction=function(...args){ts++;return transaction.apply(this,args);};
 try{const child=p.forkAtBarrier([stage(22)]);assert.equal(ds,0);assert.equal(ts,0);finish(child);assert.equal(ds,2);assert.equal(ts,2);}
 finally{Kernel.prototype.dispatchOne=dispatch;Kernel.prototype.transaction=transaction;}
});
test('nested forks, sibling isolation, public state/trace and plan copies',()=>{
 const p=complete('signal x=0 event setX(v) on setX(v){x=v}',[stage(2,[inject('setX',[5],4)])]);
 const a=check(p,[stage(5,[inject('setX',[8],5)])]);
 const b=check(p,[stage(5,[inject('setX',[9],5)])]);
 assert.equal(a.state().memory.x,8);assert.equal(b.state().memory.x,9);
 const child=check(a,[stage(6,[inject('setX',[12],6)])]);assert.equal(child.state().memory.x,12);
 const copy=a.trace();copy.records[0].state.memory.x=999;copy.finalState.memory.x=999;copy.plan[0].inputs[0].args[0]=99;
 const suffix=[stage(7,[inject('setX',[33],7)])],c=a.forkAtBarrier(suffix);suffix[0].inputs[0].args[0]=0;
 assert.equal(finish(c).finalState.memory.x,33);assert.equal(a.state().memory.x,8);assert.equal(p.state().memory.x,0);verify(a.trace());verify(b.trace());
});
test('pending and already admitted response inheritance, duplicate response rejection',()=>{
 const src='signal x=0 event done(id,ok,v) on done(id,ok,v){x=v} request mock(1) then done';
 const p=complete(src,[stage(2)],{}, {mock:'number'});
 check(p,[stage(4,[reply(0,7,4)])]);check(p,[stage(4,[reply(0,8,4)])]);
 const q=complete(src,[stage(2,[reply(0,7,4)])],{}, {mock:'number'});
 assert.equal(check(q,[stage(4)]).state().memory.x,7);
 assert.equal(check(q,[stage(4,[reply(0,9,4)])]).position().status,'rejected');
});
test('closed barrier enforced for live and persisted branches',()=>{
 const p=complete('event go()',[stage(2)]);
 for(const suffix of [[],[stage(2)],[stage(3,[inject('go',[],2)])]])assert.throws(()=>p.forkAtBarrier(suffix));
 assert.throws(()=>new BatchSession(parse('print(1)'),[stage(2)]).forkAtBarrier([stage(3)]),/E_CUT/);
 const f=complete('print(1/0)',[stage(2)]);assert.throws(()=>f.forkAtBarrier([stage(3)]),/E_CUT/);
 const t=p.trace();t.finalState.fuel++;assert.throws(()=>forkAtBarrier(t,[stage(3)]),e=>e.code==='E_PREFIX');
});
test('persisted prefix is verified before fork and yields the same exact trace',()=>{
 const p=complete('signal x=0 every 1 ms{x=x+1}',[stage(3)]),suffix=[stage(6)];
 equal(finish(forkAtBarrier(JSON.parse(JSON.stringify(p.trace())),suffix)),finish(p.forkAtBarrier(suffix)));
});
test('budget counters, terminal faults and archive aborts match full replay',()=>{
 const src='signal x=1 derive d=1/x event setX(v) on setX(v){x=v print(x)} every 1 ms {x=x+1}';
 let outcomes=new Set();
 for(const journal of [4,5,6,7,8,10,20])for(const fuel of [100,200,1000])for(const historyChars of [1800,5000,100000]){
  const p=complete(src,[stage(2)],{journal,fuel,historyChars});if(p.position().status!=='complete')continue;
  for(const value of [0,7]){const b=check(p,[stage(4,[inject('setX',[value],3)])]);outcomes.add(b.position().status);}
 }
 assert.ok(outcomes.has('complete'));assert.ok(outcomes.has('faulted'));assert.ok(outcomes.has('infrastructure-abort'));
});
test('action/history character budget inheritance with Unicode data',()=>{
 const src='signal x="" event put(v) on put(v){x=v print(x)}';
 const p=complete(src,[stage(2,[inject('put',['雪🙂'],1)])]);
 const used=p.trace().records.reduce((n,r)=>n+canonical(r).length,0);
 for(const chars of [used,used+1,used+400,used+1000]){
  const q=complete(src,[stage(2,[inject('put',['雪🙂'],1)])],{historyChars:chars});
  assert.equal(q.position().status,'complete');check(q,[stage(3,[inject('put',['α'.repeat(15)],3)])]);
 }
});
test('generated live forks exactly match fresh extended execution (100 schedules, 300 branches)',()=>{
 let seed=42;const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
 for(let i=0;i<100;i++){
  const cut=2+rand(6),src='signal x=3 signal r=1 derive y=x*2 event rate(v) on rate(v){r=v} every 1 ms{x=x+r print(y)}';
  const p=complete(src,[stage(cut,[inject('rate',[rand(5)-2],1),inject('rate',[rand(5)-2],cut+2)])]);
  for(let j=0;j<3;j++)check(p,[stage(cut+4,[inject('rate',[rand(11)-5],cut+1)])],1+rand(7));
 }
});
test('runExperiment dispatches common prefix only once',()=>{
 const s=JSON.parse(readFileSync(new URL('../worlds/examples/reservoir.json',import.meta.url),'utf8'));
 const dispatch=Kernel.prototype.dispatchOne;let calls=0;
 Kernel.prototype.dispatchOne=function(){calls++;return dispatch.call(this);};
 let r;try{r=runExperiment(s);}finally{Kernel.prototype.dispatchOne=dispatch;}
 const n=t=>t.records.filter(r=>r.kind==='transition'||r.kind==='fault').length;
 assert.equal(calls,n(r.prefix)+r.worlds.reduce((sum,w)=>sum+n(w.trace)-n(r.prefix),0));
});
