import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime,canonical,replay} from '../dist/runtime.js';
import {parse} from '../dist/parser.js';
const p=(x={})=>({signals:{},derives:[],events:{},handlers:[],...x});
const lit=lit=>({lit});
const is=code=>e=>e?.code===code;
test('H01 malformed IR rejected even in unexecuted handler',()=>{
 for(const body of [[{print:{lit:1,ref:'x'}}],[{print:{op:'%',left:lit(1),right:lit(2)}}],[{print:lit({})}],[{after:1,body:[],repeat:'yes'}],[{print:{ref:5}}]])
  assert.throws(()=>new Runtime(p({events:{go:[]},handlers:[{event:'go',body}]})),is('E_DECL'));
});
test('H02 declaration namespaces and limit keys validated',()=>{
 assert.throws(()=>new Runtime(p({signals:{x:1},events:{x:[]}})),is('E_DECL'));
 assert.throws(()=>new Runtime(p(),{unknown:10}),is('E_LIMIT'));
});
test('H03 canonical rejects hidden properties and cycles without native stack error',()=>{
 const a=[];a.extra=1;const b={};b.self=b;const c={};Object.defineProperty(c,'x',{get(){throw Error('getter executed')},enumerable:true});
 for(const v of [a,b,c])assert.throws(()=>canonical(v),is('E_TYPE'));
});
test('H04 deep left-associative text rejected predictably',()=>{
 const src='print('+Array(600).fill('1').join('+')+')';
 assert.throws(()=>new Runtime(parse(src)),e=>['E_LIMIT','E_DECL'].includes(e.code));
});
test('H05 decorated input array is rejected atomically',()=>{
 const r=new Runtime(p({events:{go:['x']}}));const before=r.trace();const a=[1];a.extra=2;
 assert.throws(()=>r.inject('go',a,0),e=>['E_TYPE','E_INPUT'].includes(e.code));assert.deepEqual(r.trace(),before);
});
test('H06 replay rejects extra fields and malformed envelopes',()=>{
 const program=p(),r=new Runtime(program);const t=r.trace();t.records[0].outputs.extra=true;
 assert.throws(()=>replay(program,t),is('E_REPLAY'));assert.throws(()=>replay(program,null),is('E_REPLAY'));
});
test('H07 cumulative history limit faults and final state is replay-checked',()=>{
 const program=p({signals:{x:0},bootstrap:[{after:1,repeat:true,body:[{set:'x',value:{op:'+',left:{ref:'x'},right:lit(1)}}]}]});
 const r=new Runtime(program,{historyChars:1800});r.runUntil(100);const t=r.trace();assert.equal(r.state().lifecycle,'faulted');assert.equal(t.records.at(-1).code,'E_LIMIT');
 assert.ok(t.records.slice(0,-1).reduce((n,e)=>n+canonical(e).length,0)<=1800);assert.deepEqual(replay(program,t).state(),r.state());t.finalState.memory.x=999;assert.throws(()=>replay(program,t),is('E_REPLAY'));
});
test('H08 program and state budgets enforce predictable rejection',()=>{
 assert.throws(()=>new Runtime(p({signals:{x:'x'.repeat(100)}}),{programChars:80}),is('E_LIMIT'));
 assert.throws(()=>new Runtime(p({signals:{x:'x'.repeat(100)}}),{stateChars:80}),is('E_LIMIT'));
});
test('H09 budget exhaustion rolls back signal changes and replays fault',()=>{
 const program=p({signals:{x:0},events:{go:[]},handlers:[{event:'go',body:[{set:'x',value:lit(1)},...Array.from({length:20},()=>({print:lit(2)}))]}]});
 const r=new Runtime(program,{perTransaction:10});r.inject('go',[],0);r.step();assert.equal(r.state().memory.x,0);assert.equal(r.trace().records.at(-1).code,'E_LIMIT');assert.deepEqual(replay(program,r.trace()).state(),r.state());
});
test('H10 incompatible version and changed final state rejected',()=>{
 const program=p(),r=new Runtime(program);const t=r.trace();t.version='tstm-poc-2';assert.throws(()=>replay(program,t),is('E_REPLAY'));
});
test('H11 delayed reactive fault rolls back previous writes',()=>{
 const program=p({signals:{x:1},derives:[{name:'y',expr:{op:'/',left:lit(1),right:{ref:'x'}}}],events:{go:[]},handlers:[{event:'go',body:[{set:'x',value:lit(0)}]}]});const r=new Runtime(program);r.inject('go',[],0);r.step();assert.equal(r.state().memory.x,1);assert.equal(r.state().derived.y,1);assert.equal(r.trace().records.at(-1).code,'E_DIV_ZERO');assert.deepEqual(replay(program,r.trace()).state(),r.state());
});
test('H12 parser seeded malformed input never produces native RangeError',()=>{
 let seed=123;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};const alphabet='x 1 + - * / ( ) { } = ; , true print signal on event emit after ms @'.split(' ');
 for(let i=0;i<300;i++){const source=Array.from({length:1+rand(50)},()=>alphabet[rand(alphabet.length)]).join(' ');try{new Runtime(parse(source));}catch(e){assert.ok(e instanceof Error);assert.ok(!(e instanceof RangeError),source);}}
});
test('H13 mixing simulation: same-time ordering, error rollback and replay',async()=>{
 const {readFileSync}=await import('node:fs');const program=parse(readFileSync('examples/solution.flow','utf8'));const r=new Runtime(program);r.runUntil(20);const t=r.trace();
 // Independent arithmetic: the first sample is 30/5=6; the second has invalid zero volume.
 assert.deepEqual(t.records.flatMap(e=>e.outputs??[]),['same-time timer',6,'sample committed']);
 assert.deepEqual(r.state().memory,{volume:5,solute:30});assert.deepEqual(r.state().derived,{concentration:6});assert.deepEqual(r.state().time,[10,1]);assert.equal(r.state().queue.length,1);assert.equal(r.state().queue[0].key[0],15);assert.equal(t.records.at(-1).code,'E_DIV_ZERO');assert.deepEqual(replay(program,t).state(),r.state());
});
