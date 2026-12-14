// CF-000: additional black-box checks derived from COMPUTATIONAL_MODEL.md.
// Deliberately separate from tests/*.test.mjs: open defects are expected to fail.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime, canonical, replay} from '../dist/runtime.js';
const p = (over={}) => ({signals:{}, derives:[], events:{}, handlers:[], ...over});
const lit = lit => ({lit});
const ref = ref => ({ref});
const op = (op,left,right) => ({op,left,right});
const divZero = {print:op('/',lit(1),lit(0))};
const is = code => e => e?.code === code;
const outputs = r => r.trace().records.flatMap(e=>e.outputs??[]);

test('A01: generated rollback with pending work, derived reads and fault replay (40 cases)',()=>{
  // Independent expected state: x remains initial, y=2*x, two queued items survive.
  for(let i=0;i<40;i++){
    const x=i-20, at=i+1;
    const program=p({signals:{x},derives:[{name:'y',expr:op('*',ref('x'),lit(2))}],
      events:{go:['n'],future:[],nested:[]},
      handlers:[{event:'go',body:[{set:'x',value:ref('n')},{print:ref('y')},
        {emit:'nested',args:[]},{after:0,body:[]}]},{event:'go',body:[divZero]}],
      bootstrap:[{after:at+1,body:[]}]});
    const r=new Runtime(program); r.inject('go',[x+99],at);r.inject('future',[],at+2);
    const before=r.state();r.runUntil(at+10);const s=r.state();
    assert.deepEqual(s.memory,{x});assert.deepEqual(s.derived,{y:x*2});
    assert.deepEqual(s.queue,before.queue.slice(1));assert.deepEqual(s.time,[at,0]);
    assert.equal(s.next,before.next+2);assert.ok(s.fuel<before.fuel);
    assert.equal(s.lifecycle,'faulted');assert.equal(r.trace().records.at(-1).code,'E_DIV_ZERO');
    assert.deepEqual(outputs(r),[]);assert.deepEqual(replay(program,r.trace()).trace(),r.trace());
  }
});
test('A02: rescheduling overflow rolls back a repeating timer firing',()=>{
  const max=Number.MAX_SAFE_INTEGER;
  const program=p({signals:{x:0},bootstrap:[{after:max,repeat:true,body:[{set:'x',value:lit(1)},{print:lit('no')}]}]});
  const r=new Runtime(program);r.runUntil(max);
  assert.deepEqual(r.state().time,[max,0]);assert.equal(r.state().memory.x,0);
  assert.equal(r.state().queue.length,0);assert.equal(r.trace().records.at(-1).code,'E_TIME');
  assert.deepEqual(outputs(r),[]);assert.deepEqual(replay(program,r.trace()).trace(),r.trace());
});
test('A03: queue overflow rolls back newly scheduled work but preserves old work',()=>{
  const program=p({signals:{x:0},events:{go:[],n:[]},handlers:[{event:'go',body:[{set:'x',value:lit(1)},{emit:'n',args:[]},{emit:'n',args:[]}]}]});
  const r=new Runtime(program,{queue:2});r.inject('go',[],0);r.inject('n',[],5);const before=r.state();r.step();
  assert.equal(r.state().memory.x,0);assert.deepEqual(r.state().queue,before.queue.slice(1));
  assert.equal(r.state().next,before.next+1);assert.equal(r.trace().records.at(-1).code,'E_LIMIT');
});
test('A04: zero-delay timer is ordered after current-tag work',()=>{
  const r=new Runtime(p({bootstrap:[{after:5,body:[{print:lit('A')},{after:0,body:[{print:lit('C')}]}]},{after:5,body:[{print:lit('B')}]}]}));
  r.runUntil(5);assert.deepEqual(outputs(r),['A','B','C']);
  assert.deepEqual(r.trace().records.filter(x=>x.item).map(x=>x.item.key),[[5,0,0],[5,0,1],[5,1,2]]);
});
test('A05: terminal diagnostic honors configured encoded record size (C20)',()=>{
  const r=new Runtime(p({bootstrap:[{after:1,body:[divZero]}]}),{recordChars:250});
  assert.equal(r.state().lifecycle,'ready');r.step();const last=r.trace().records.at(-1);
  assert.equal(last.code,'E_DIV_ZERO');assert.ok(canonical(last).length<=250,`terminal record has ${canonical(last).length} chars, limit 250`);
});
test('A06: idle driver actions cannot grow history without a budget',()=>{
  const r=new Runtime(p(),{journal:3});
  for(let i=0;i<100;i++){try{r.runUntil(0);}catch(e){assert.equal(e.code,'E_LIMIT');break;}}
  assert.ok(r.trace().actions.length<=3,`retained ${r.trace().actions.length} no-op actions with journal limit 3`);
  // The slice says idle actions are omitted. A separately configured action budget would also address the defect.
});
test('A07: sparse host payload is rejected without changing state or trace',()=>{
  const r=new Runtime(p({events:{go:['n']}}));const before=r.trace();
  assert.throws(()=>r.inject('go',new Array(1),0),e=>['E_INPUT','E_TYPE'].includes(e?.code));
  assert.deepEqual(r.trace(),before);
});
test('A08: replay rejects malformed sparse arrays instead of conflating them with empty arrays',()=>{
  const program=p();const r=new Runtime(program);const t=r.trace();t.records[0].outputs=new Array(1);
  assert.throws(()=>replay(program,t),is('E_REPLAY'));
});
test('A09: unknown signal target is detected before a ready instance is exposed',()=>{
  const program=p({events:{go:[]},handlers:[{event:'go',body:[{set:'missing',value:lit(1)}]}]});
  assert.throws(()=>new Runtime(program),is('E_DECL'));
});
test('A10: independent runtime inputs and returned trace have value isolation',()=>{
  const program=p({signals:{x:1},events:{go:['n']},handlers:[{event:'go',body:[{set:'x',value:ref('n')}]}]});
  const r=new Runtime(program);program.signals.x=900;const args=[7];r.inject('go',args,0);args[0]=99;
  const t=r.trace();t.records.at(-1).state.queue[0].args[0]=55;r.step();assert.equal(r.state().memory.x,7);
});
