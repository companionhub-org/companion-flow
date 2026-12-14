import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runtime,canonical,replay} from '../dist/runtime.js';
import {parse} from '../dist/parser.js';
import {calibrationReference} from '../examples/calibration-reference.mjs';
const p=(over={})=>({signals:{},derives:[],events:{},handlers:[],...over});
const lit=lit=>({lit});
const is=c=>e=>e?.code===c;
const outputs=r=>r.trace().records.flatMap(x=>x.outputs??[]);
test('stress: 64 pending requests, 64 response admissions, reverse order, replay',()=>{
 const program=p({events:{done:['id','ok','value']},handlers:[{event:'done',body:[{print:{ref:'value'}}]}],bootstrap:Array.from({length:64},(_,i)=>({request:'mock',payload:lit(i),reply:'done'}))});
 const r=new Runtime(program,{pendingEffects:64},{mock:'number'});
 const ids=r.pendingEffects();assert.equal(ids.length,64);
 for(let i=63;i>=0;i--)r.respond(ids[i].id,true,i,10);
 assert.equal(r.state().queue.length,64);assert.equal(r.pendingEffects().length,0);r.runUntil(10);
 assert.deepEqual(outputs(r),Array.from({length:64},(_,i)=>63-i));assert.deepEqual(r.state().pending,[]);
 assert.equal(canonical(replay(program,r.trace()).trace()),canonical(r.trace()));
});
test('stress: zero-time chain stops at configured microstep cap despite horizon 10000',()=>{
 const program=p({events:{tick:[]},handlers:[{event:'tick',body:[{emit:'tick',args:[]}]}],bootstrap:[{emit:'tick',args:[]}]});
 const r=new Runtime(program,{microstep:100,journal:10000,fuel:100000});r.runUntil(10000);
 assert.equal(r.state().lifecycle,'faulted');assert.deepEqual(r.state().time,[0,100]);assert.equal(r.trace().records.at(-1).code,'E_LIMIT');
 assert.deepEqual(replay(program,r.trace()).state(),r.state());
});
test('stress: 10000 idle requests do not grow history',()=>{
 const program=p();const r=new Runtime(program,{journal:3});const before=r.trace();for(let i=0;i<10000;i++){r.step();r.runUntil(0);}assert.deepEqual(r.trace(),before);
});
test('independent JS scenario oracle agrees with Flow state and output',()=>{
 const program=parse(readFileSync('examples/calibration.flow','utf8'));const r=new Runtime(program,{}, {calibrate:'number'});r.runUntil(5);const q=r.pendingEffects()[0];assert.equal(q.payload,20);r.respond(q.id,true,23,8);r.runUntil(10);const expected=calibrationReference();assert.deepEqual(outputs(r),expected.output);assert.deepEqual(r.state().memory,expected.memory);assert.deepEqual(r.state().derived,expected.derived);assert.deepEqual(replay(program,r.trace()).state(),r.state());
});
