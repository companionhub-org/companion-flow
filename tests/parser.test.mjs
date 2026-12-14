import test from 'node:test';import assert from 'node:assert/strict';import {parse} from '../dist/parser.js';import {Runtime,replay} from '../dist/runtime.js';import {execFileSync} from 'node:child_process';
const run=(s,t=0)=>{const p=parse(s),r=new Runtime(p);r.runUntil(t);replay(p,r.trace());return r.trace().records.flatMap(x=>x.outputs??[]);};
test('precedence and scalar literals',()=>assert.deepEqual(run('signal x = -2; print(x + 3 * 4); print((x + 3) * 4); print(true && false); print("hello")'),[10,4,false,'hello']));
test('reactive event and virtual time',()=>assert.deepEqual(run('signal x = 1 derive y = x * 2 event update(n) on update(n) { x = n print(y) } after 5 ms { emit update(4) }',5),[8]));
test('repeating timers',()=>assert.deepEqual(run('signal x = 0 every 2 ms { x = x + 1 print(x) }',6),[1,2,3]));
test('invalid source rejected',()=>{for(const s of ['signal x = 1 signal x = 2','event a(x) on a(y) {}','print(@)','after 0.1 ms {}','every 0 ms {}','print(1','signal x = 1 + 2'])assert.throws(()=>parse(s));});
test('semantic rejection',()=>assert.throws(()=>new Runtime(parse('event go() on go() { missing = 1 }')),e=>e.code==='E_DECL'));
test('CLI sample',()=>assert.equal(execFileSync(process.execPath,['bin/flow.mjs','examples/sensor.flow','--until','5000'],{encoding:'utf8'}),'24\n31\n'));
