import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, Runtime, replay, canonical } from '../dist/index.js';

const outputs = r => r.trace().records.flatMap(e => e.outputs ?? []);
const roundTrip = (p,r) => {
  const text = canonical(r.trace());
  const restored = replay(p, JSON.parse(text));
  assert.equal(canonical(restored.trace()),text);
  return restored;
};
const nested = (timers, additions, leaf='1') => {
  let expr = leaf;
  for (let i=0;i<additions;i++) expr = '1+('+expr+')';
  return 'after 1 ms { '.repeat(timers)+'print('+expr+')'+' }'.repeat(timers);
};

test('CF-BUG-001: exact audit reproducer and persisted replay',()=>{
  const p=parse(nested(29,64)), r=new Runtime(p);
  r.runUntil(29);
  assert.deepEqual(outputs(r),[65]);
  assert.equal(r.state().lifecycle,'ready');
  assert.deepEqual(replay(p,r.trace()).state(),r.state());
  roundTrip(p,r);
});
test('CF-BUG-002: exact decimal time conversion',()=>{
  for (const [duration,ms] of [['1.001 seconds',1001],['1.005 seconds',1005],['0.00005 minutes',3],['0.00025 minutes',15],['1.0000000 ms',1],['9007199254740991 ms',Number.MAX_SAFE_INTEGER]]) {
    const p=parse(`after ${duration} { print(1) }`);
    assert.equal(p.bootstrap[0].after,ms,duration);
    const r=new Runtime(p);r.runUntil(ms-1);assert.deepEqual(outputs(r),[]);r.runUntil(ms);assert.deepEqual(outputs(r),[1]);roundTrip(p,r);
  }
});
test('CF-BUG-002: rejects fractional, out-of-range and unknown durations',()=>{
  for (const duration of ['1.0001 seconds','1.001 ms','0.999999999999999999999999999 ms','9007199254740991.1 ms','9007199254740992 ms','0.00001 minutes','1 constructor','1 toString','1 hours']) {
    assert.throws(()=>parse(`after ${duration} {}`),/Invalid duration/,duration);
  }
  assert.throws(()=>parse('every 0.000 seconds {}'),/Invalid duration/);
});
test('CF-BUG-003: only literal syntax allowed in signal initializer',()=>{
  for(const src of ['signal x = 0 - 1','signal x = (0) - (1)','signal x = (1)','signal x = -(1)','signal x = --1','signal x = -1 + 2']) assert.throws(()=>parse(src),undefined,src);
  for(const [text,value] of [['-1',-1],['-0',0],['1.25',1.25],['true',true],['false',false],['null',null],['"hello"','hello']]) assert.equal(parse('signal x = '+text).signals.x,value);
});

const depth = x => x !== null && typeof x === 'object' && Object.keys(x).length
  ? 1 + Math.max(...Object.values(x).map(depth)) : 0;

test('trace envelope: exact depth boundary for records and faulted bootstrap',()=>{
  const p=parse(nested(30,63)),r=new Runtime(p);
  r.runUntil(30);
  assert.equal(depth(r.trace()),130);
  assert.deepEqual(outputs(r),[64]);
  roundTrip(p,r);
  const q=parse(nested(30,64)),s=new Runtime(q);
  assert.equal(depth(q),128);
  assert.equal(s.state().lifecycle,'faulted');
  assert.equal(s.trace().records.at(-1).code,'E_LIMIT');
  roundTrip(q,s);
  assert.throws(()=>new Runtime(parse(nested(31,63))),e=>e.code==='E_LIMIT');
});
test('trace envelope: reject deeper structures and explicit node/char overruns',()=>{
  let v=0;for(let i=0;i<130;i++)v=[v];
  const text=canonical(v);assert.equal(text.length,261);
  assert.throws(()=>canonical([v]),e=>e.code==='E_LIMIT');
  assert.throws(()=>canonical(v,text.length-1),e=>e.code==='E_LIMIT');
  assert.throws(()=>canonical(v,text.length,130),e=>e.code==='E_LIMIT');
  assert.equal(canonical(v,text.length,131),text);
});
test('trace envelope: record, history, state, action and output limits round-trip',()=>{
  const p=parse('signal x = 0 event go(n) on go(n) { x = n print(x) } every 1 ms { emit go(x + 1) }');
  for(const limits of [{recordChars:350},{historyChars:1700},{stateChars:300},{journal:3},{fuel:120},{perTransaction:40},{outputs:1}]) {
    const r=new Runtime(p,limits);
    if(r.state().lifecycle==='ready')r.runUntil(10);
    roundTrip(p,r);
  }
  const q=parse('signal x = 0');const r=new Runtime(q,{journal:2});
  for(let t=1;t<=3&&r.state().lifecycle==='ready';t++)r.runUntil(t);
  roundTrip(q,r);
});
test('trace envelope: large aggregate history with custom maximum size limits',()=>{
  const p=parse('signal pad = "'+'x'.repeat(16000)+'" every 1 ms { print(1) }');
  const r=new Runtime(p,{string:65536,historyChars:16_000_000,recordChars:1_000_000,programChars:1_000_000,stateChars:1_000_000,fuel:1_000_000});
  r.runUntil(40);assert.equal(outputs(r).length,40);roundTrip(p,r);
});
test('trace envelope: replay rejects tampered deepest record and version',()=>{
  const p=parse(nested(30,63)),r=new Runtime(p);r.runUntil(30);
  const t=JSON.parse(canonical(r.trace()));t.records.find(e=>e.outputs?.length).outputs[0]=999;
  assert.throws(()=>replay(p,t),e=>e.code==='E_REPLAY');
  t.version='unsupported';assert.throws(()=>replay(p,t),e=>e.code==='E_REPLAY');
});
test('exact time: generated millisecond results with seconds and minutes',()=>{
  // One unit of 0.00005 minutes is exactly 3 ms; independently calculate
  // integer expected values without the implementation's decimal algorithm.
  for(let n=1;n<=200;n++){
    const seconds=`${Math.floor(n/1000)}.${String(n%1000).padStart(3,'0')}`;
    const minutes=`0.${String(n*5).padStart(5,'0')}`;
    assert.equal(parse(`after ${seconds} seconds {}`).bootstrap[0].after,n);
    assert.equal(parse(`after ${minutes} minutes {}`).bootstrap[0].after,n*3);
  }
  assert.equal(parse('after 0001.001000000000 seconds {}').bootstrap[0].after,1001);
  assert.equal(parse('after 9007199254740.991 seconds {}').bootstrap[0].after,Number.MAX_SAFE_INTEGER);
  assert.throws(()=>parse('after 9007199254740.992 seconds {}'),/Invalid duration/);
});
test('trace envelope: history at maximum configured capacity with terminal diagnostic',()=>{
  const p=parse('signal pad = "'+'x'.repeat(60000)+'" every 1 ms { print(1) }');
  const r=new Runtime(p,{string:65536,historyChars:16_000_000,recordChars:1_000_000,programChars:1_000_000,stateChars:1_000_000,fuel:10_000_000});
  r.runUntil(300);
  assert.equal(r.state().lifecycle,'faulted');
  assert.equal(r.trace().records.at(-1).code,'E_LIMIT');
  const text=canonical(r.trace());
  assert.ok(text.length>15_900_000);
  assert.deepEqual(replay(p,JSON.parse(text)).state(),r.state());
});
test('parser: diagnostics identify the offending source offset',()=>{
  assert.throws(()=>parse('after 1.001 ms {}'),/Invalid duration at offset 6/);
  assert.throws(()=>parse('signal x = "\\q"'),/Invalid string literal at offset 11/);
});
