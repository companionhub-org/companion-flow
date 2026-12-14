import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Runtime,parse,replay,canonical} from '../../dist/index.js';
import {Model,lit,ref,op,set,print,emit,after,every} from './builder.mjs';
import {inspect} from './inspect.mjs';
import {projection} from './projection.mjs';
import {native} from './native.mjs';
import {model} from './model.mjs';
const declaration={signal:(m,n)=>m.signal(n,1),derive:(m,n)=>m.derive(n,lit(1)),event:(m,n)=>m.event(n)};
for(const first of Object.keys(declaration))for(const second of Object.keys(declaration))test(`duplicate ${first}/${second} rejected without erasing original`,()=>{
  const m=declaration[first](new Model(),'x'),before=canonical(m.build());
  assert.throws(()=>declaration[second](m,'x'),/Duplicate declaration/);
  assert.equal(canonical(m.build()),before);
});
for(const name of ['__proto__','constructor','toString','hasOwnProperty']){
  test(`signal ${name} parity`,()=>{
    const p=new Model().signal(name,7).start(print(ref(name))).build();
    assert.equal(canonical(p),canonical(parse(`signal ${name}=7 print(${name})`)));
    assert.deepEqual(new Runtime(p).trace().records.flatMap(r=>r.outputs??[]),[7]);
  });
  test(`event ${name} parity`,()=>{
    const p=new Model().event(name,'v').on(name,print(ref('v'))).start(emit(name,lit(7))).build();
    const t=parse(`event ${name}(v) on ${name}(v) {print(v)} emit ${name}(7)`);
    assert.equal(canonical(p),canonical(t));const r=new Runtime(p);r.runUntil(0);
    assert.deepEqual(r.trace().records.flatMap(r=>r.outputs??[]),[7]);
  });
}
test('compact fault inspector uses final state, never invents trigger',()=>{
  const p=parse('signal x=0 after 10 ms {x=x+1}'),r=new Runtime(p,{journal:2});r.runUntil(10);
  const t=r.trace(),i=t.records.length-1,original=canonical(t);
  assert.equal(t.records[i].state,undefined);assert.equal(t.records[i].item,undefined);
  const v=inspect(t,i);assert.equal(v.stateSource,'finalState');assert.deepEqual(v.memory,{x:0});
  assert.deepEqual(v.time,[10,0]);assert.equal(v.lifecycle,'faulted');assert.equal(v.item,null);assert.equal(v.itemAvailable,false);
  v.memory.x=100;assert.equal(canonical(t),original);assert.doesNotThrow(()=>replay(p,t));
  const synthetic=structuredClone(t);synthetic.records.splice(1,0,{kind:'fault',status:'fault',code:'E_LIMIT'});
  const earlier=inspect(synthetic,1);assert.equal(earlier.stateSource,'unavailable');assert.equal(earlier.memory,null);
});
function reservoir(){const r=new Runtime(model(),{},{calibrate:'number'});r.runUntil(3);r.respond(r.pendingEffects()[0].id,true,3,4);r.runUntil(10);return r.trace();}
const mutations={
  resultId:t=>t.records.find(z=>z.item?.kind==='result').item.id=999,
  resultValue:t=>t.records.find(z=>z.item?.kind==='result').item.value=999,
  lifecycle:t=>t.finalState.lifecycle='faulted',
  period:t=>t.finalState.queue[0].period=999,
  body:t=>t.finalState.queue[0].body[0].value.right.ref='scale',
  requestId:t=>t.records.find(z=>z.requests?.length).requests[0].id=999,
  reply:t=>t.records.find(z=>z.requests?.length).requests[0].reply='refill',
  pendingStatus:t=>t.records.find(z=>z.kind==='boundary').state.pending[0].status='pending',
  admission:t=>t.records.find(z=>z.kind==='boundary').action.at=9,
  removeBootstrap:t=>t.records.splice(1,1),
  actionOrder:t=>t.actions.reverse(),
  next:t=>t.finalState.next++
};
for(const [name,mutate] of Object.entries(mutations))test(`projection detects ${name}`,()=>{
  const t=reservoir(),expected=native();assert.deepEqual(projection(t),expected);mutate(t);
  assert.notDeepEqual(projection(t),expected);
});
test('projection does not claim equivalence of resource costs',()=>{const t=reservoir(),expected=projection(t);t.finalState.fuel--;assert.deepEqual(projection(t),expected);assert.throws(()=>replay(model(),t));});
// Two different small models; hand-calculated tables, not a mature-platform comparison.
function checkModel(source,builder,expected,until){
  const p=parse(source),q=builder.build();assert.equal(canonical(p),canonical(q));
  for(const program of [p,q]){
    const r=new Runtime(program);r.runUntil(until);const t=r.trace();
    assert.deepEqual(t.records.filter(z=>z.item).map(z=>[z.item.key,z.state.memory,z.state.derived,z.outputs??[],z.code??null]),expected);
    assert.equal(canonical(replay(program,JSON.parse(JSON.stringify(t))).trace()),canonical(t));
  }
}
test('reactive educational model: diamond, atomic update, same-time separate timer',()=>{
  const source=`signal mass=2 signal volume=4 derive density=mass/volume derive twice=density*2 derive sum=density+twice
  event adjust(m,v) on adjust(m,v) {mass=m volume=v print(sum)}
  after 2 ms {emit adjust(8,2)} after 2 ms {print(sum)} after 3 ms {emit adjust(9,3)}`;
  const b=new Model().signal('mass',2).signal('volume',4).derive('density',op('/',ref('mass'),ref('volume'))).derive('twice',op('*',ref('density'),lit(2))).derive('sum',op('+',ref('density'),ref('twice')))
    .event('adjust','m','v').on('adjust',set('mass',ref('m')),set('volume',ref('v')),print(ref('sum')))
    .start(after(2,emit('adjust',lit(8),lit(2))),after(2,print(ref('sum'))),after(3,emit('adjust',lit(9),lit(3))));
  checkModel(source,b,[
    [[2,0,0],{mass:2,volume:4},{density:.5,twice:1,sum:1.5},[],null],
    [[2,0,1],{mass:2,volume:4},{density:.5,twice:1,sum:1.5},[1.5],null],
    [[2,1,3],{mass:8,volume:2},{density:4,twice:8,sum:12},[12],null],
    [[3,0,2],{mass:8,volume:2},{density:4,twice:8,sum:12},[],null],
    [[3,1,4],{mass:9,volume:3},{density:3,twice:6,sum:9},[9],null]],3);
});
test('virtual character: event chain and equal-time ordering (scripted, no FSM claim)',()=>{
  const source=`signal mood="idle" signal energy=5 derive tired=energy<3
  event greet() event rest() on greet() {mood="greeting" energy=energy-3 print(mood) emit rest()} on rest() {mood="resting" print(tired)}
  after 1 ms {emit greet()} after 1 ms {print(mood)} after 2 ms {energy=5 mood="idle" print(tired)}`;
  const b=new Model().signal('mood','idle').signal('energy',5).derive('tired',op('<',ref('energy'),lit(3)))
    .event('greet').event('rest').on('greet',set('mood',lit('greeting')),set('energy',op('-',ref('energy'),lit(3))),print(ref('mood')),emit('rest'))
    .on('rest',set('mood',lit('resting')),print(ref('tired'))).start(after(1,emit('greet')),after(1,print(ref('mood'))),after(2,set('energy',lit(5)),set('mood',lit('idle')),print(ref('tired'))));
  checkModel(source,b,[
    [[1,0,0],{mood:'idle',energy:5},{tired:false},[],null],
    [[1,0,1],{mood:'idle',energy:5},{tired:false},['idle'],null],
    [[1,1,3],{mood:'greeting',energy:2},{tired:true},['greeting'],null],
    [[1,2,4],{mood:'resting',energy:2},{tired:true},[true],null],
    [[2,0,2],{mood:'idle',energy:5},{tired:false},[false],null]],2);
});
