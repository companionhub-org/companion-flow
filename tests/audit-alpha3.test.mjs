import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parse,Runtime,replay,canonical} from '../dist/index.js';

test('BUG-004: near-limit exact duration literals, invalid nonzero tails and bounds',()=>{
 for(const n of [1000,10000,30000,99970]){
  assert.throws(()=>parse('after 0.'+'0'.repeat(n)+'1 ms {}'),/Invalid duration/);
  assert.equal(parse('after 1.001'+'0'.repeat(n)+' seconds {}').bootstrap[0].after,1001);
  assert.equal(parse('after '+'0'.repeat(n)+'1 ms {}').bootstrap[0].after,1);
 }
 assert.equal(parse('after 0.00005 minutes {}').bootstrap[0].after,3);
 assert.equal(parse('after 9007199254740991.0 ms {}').bootstrap[0].after,Number.MAX_SAFE_INTEGER);
 assert.throws(()=>parse('after 9007199254740992 ms {}'),/Invalid duration/);
});
function cliCase(source,actions,expected,code,flags=['--trace','--verify']){
 const dir=mkdtempSync(join(tmpdir(),'flow audit '));
 try{
  const file=join(dir,'case.flow'),host=join(dir,'host.json');
  writeFileSync(file,source);writeFileSync(host,JSON.stringify({capabilities:{},actions}));
  const run=spawnSync(process.execPath,['bin/flow.mjs',file,'--host',host,...flags],{encoding:'utf8',timeout:15000});
  assert.ifError(run.error);assert.equal(run.status,1);assert.match(run.stderr,new RegExp(code));
  if(flags.includes('--verify'))assert.match(run.stderr,/Replay verified/);
  const lines=run.stdout.trimEnd().split(/\r?\n/);
  if(flags.includes('--trace')){
   const trace=JSON.parse(lines.pop());assert.deepEqual(lines,expected.map(String));
   assert.equal(canonical(replay(parse(source),trace).trace()),canonical(trace));return trace;
  }
  assert.deepEqual(lines,expected.map(String));
 }finally{rmSync(dir,{recursive:true,force:true});}
}
test('BUG-005: rejected injection preserves committed output and trace',()=>{
 const t=cliCase('print(42) event go()', [{kind:'inject',name:'unknown',args:[],at:0}],[42],'E_INPUT');
 assert.deepEqual(t.actions,[]);assert.equal(t.finalState.lifecycle,'ready');
});
test('BUG-005: rejected response after a committed timer preserves prefix',()=>{
 const t=cliCase('print(42) after 1 ms {print(7)}',[{kind:'runUntil',horizon:1},{kind:'respond',id:999,ok:true,value:1,at:2}],[42,7],'E_INPUT');
 assert.deepEqual(t.actions,[{kind:'runUntil',horizon:1}]);
});
test('BUG-005: rejected horizon after progress and without optional flags',()=>{
 const p='print(42) after 1 ms {print(7)}',a=[{kind:'runUntil',horizon:1},{kind:'runUntil',horizon:0}];
 const t=cliCase(p,a,[42,7],'E_TIME');assert.equal(t.finalState.time[0],1);
 cliCase(p,a,[42,7],'E_TIME',[]);
});
test('BUG-005: terminal fault publishes committed prefix only',()=>{
 const t=cliCase('print(42) after 1 ms {print(7) print(1/0)}',[{kind:'runUntil',horizon:1}],[42],'E_DIV_ZERO');
 assert.equal(t.finalState.lifecycle,'faulted');
});
test('RV-01: state projection is not a complete checkpoint',()=>{
 const p=parse('event go()'),a=new Runtime(p,{historyChars:831}),b=new Runtime(p,{historyChars:831});
 a.runUntil(1);a.runUntil(20);b.runUntil(10);b.runUntil(20);
 assert.deepEqual(a.state(),b.state());a.inject('go',[],21);
 const before=canonical(b.trace());assert.throws(()=>b.inject('go',[],21),e=>e.code==='E_LIMIT');assert.equal(canonical(b.trace()),before);
 for(const r of [a,b])assert.equal(canonical(replay(p,r.trace()).trace()),canonical(r.trace()));
});
test('RV-03: horizon splitting is not generally behavior preserving',()=>{
 const p=parse('after 3 ms { print(7) }'),a=new Runtime(p,{journal:3}),b=new Runtime(p,{journal:3});
 a.runUntil(3);b.runUntil(1);b.runUntil(3);
 assert.deepEqual(a.trace().records.flatMap(x=>x.outputs??[]),[7]);assert.deepEqual(b.trace().records.flatMap(x=>x.outputs??[]),[]);
 assert.equal(b.state().lifecycle,'faulted');assert.equal(b.trace().records.at(-1).code,'E_LIMIT');
});
