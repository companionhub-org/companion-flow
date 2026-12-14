import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Runtime,parse,replay,canonical} from 'companion-flow';
import {reservoirReference} from '../examples/reservoir-reference.mjs';
const cli=(...args)=>spawnSync(process.execPath,['bin/flow.mjs',...args],{encoding:'utf8',timeout:15000});
const lines=s=>s.trim().split(/\r?\n/);
const load=f=>parse(readFileSync(f,'utf8'));
const output=r=>r.trace().records.flatMap(e=>e.outputs??[]);
const restored=(p,r)=>replay(p,JSON.parse(canonical(r.trace())));
test('release: help, version and public package entry point',()=>{
 const a=cli('--help'),b=cli('--version');assert.equal(a.status,0);assert.match(a.stdout,/Usage: flow/);assert.equal(b.status,0);assert.equal(b.stdout.trim(),'0.1.0-alpha.3');
 assert.equal(new Runtime(parse('signal x = 2')).state().memory.x,2);
});
test('release: CLI sensor output and trace round trip',()=>{
 const a=cli('examples/sensor.flow','--until','5000','--verify','--trace');assert.equal(a.status,0);assert.match(a.stderr,/Replay verified/);const rows=lines(a.stdout);assert.deepEqual(rows.slice(0,2),['24','31']);const t=JSON.parse(rows[2]);const r=replay(load('examples/sensor.flow'),t);assert.deepEqual(r.state().derived,{index:31});
});
test('release: CLI authorized and denied simulated request',()=>{
 const ok=cli('examples/calibration.flow','--host','examples/calibration.host.json','--verify');assert.equal(ok.status,0);assert.deepEqual(lines(ok.stdout),['calibration requested','true','3','23']);assert.match(ok.stderr,/Replay verified/);
 const denied=cli('examples/calibration.flow','--until','10','--verify');assert.equal(denied.status,1);assert.equal(denied.stdout,'');assert.match(denied.stderr,/E_CAPABILITY/);assert.match(denied.stderr,/Replay verified/);
});
test('release: fault CLI returns nonzero, no uncommitted output and trace replays',()=>{
 const a=cli('examples/solution.flow','--until','20','--verify','--trace');assert.equal(a.status,1);assert.match(a.stderr,/E_DIV_ZERO/);assert.match(a.stderr,/Replay verified/);const rows=lines(a.stdout);assert.deepEqual(rows.slice(0,-1),['same-time timer','6','sample committed']);const r=replay(load('examples/solution.flow'),JSON.parse(rows.at(-1)));assert.deepEqual(r.state().memory,{volume:5,solute:30});assert.equal(r.state().lifecycle,'faulted');
});
test('release: CLI path with spaces, invalid source, invalid flags',()=>{
 const dir=mkdtempSync(join(tmpdir(),'flow release '));try{const f=join(dir,'my program.flow');writeFileSync(f,'print(42)');const a=cli(f);assert.equal(a.status,0);assert.equal(a.stdout.trim(),'42');for(const args of [['--until','-1'],['--until','1','--until','2'],['--unknown']])assert.equal(cli(f,...args).status,1);writeFileSync(f,'print(@)');const b=cli(f);assert.equal(b.status,1);assert.match(b.stderr,/Unexpected character/);}finally{rmSync(dir,{recursive:true,force:true});}
});
test('release: independent reservoir reference agrees on output, state and logical output tags',()=>{
 const p=load('examples/reservoir.flow'),r=new Runtime(p);r.runUntil(8);const expected=reservoirReference();assert.deepEqual(output(r),expected.output);assert.deepEqual(r.state().memory,expected.memory);assert.deepEqual(r.state().derived,expected.derived);assert.deepEqual(r.trace().records.filter(e=>e.outputs?.length).map(e=>e.item.key.slice(0,2)),expected.tags);assert.deepEqual(restored(p,r).state(),r.state());
});
test('release: virtual companion example runs without hardware',()=>{
 const p=load('examples/virtual-companion.flow'),r=new Runtime(p);r.runUntil(5);assert.deepEqual(output(r),[1,true,2,false,false]);assert.deepEqual(r.state().memory,{position:2,battery:3,moving:false});assert.deepEqual(restored(p,r).state(),r.state());
});
test('release: host negative zero timestamps and request IDs normalize before JSON replay',()=>{
 const p=parse('event go() on go() {print(1)}');const r=new Runtime(p);r.inject('go',[],-0);r.runUntil(-0);assert.equal(Object.is(r.state().time[0],-0),false);assert.deepEqual(restored(p,r).state(),r.state());assert.equal(Object.is(r.trace().actions[0].at,-0),false);assert.equal(Object.is(r.trace().actions[1].horizon,-0),false);
 const q=parse('event done(id,ok,value) on done(id,ok,value){print(id)} request mock(1) then done');const s=new Runtime(q,{}, {mock:'number'});s.respond(-0,true,2,-0);s.runUntil(0);assert.equal(Object.is(s.trace().actions[0].id,-0),false);assert.deepEqual(restored(q,s).state(),s.state());
});
test('release: persisted effect trace round trip and tampered response rejection',()=>{
 const p=load('examples/calibration.flow'),r=new Runtime(p,{}, {calibrate:'number'});r.runUntil(5);r.respond(r.pendingEffects()[0].id,true,23,8);r.runUntil(10);assert.deepEqual(restored(p,r).state(),r.state());const t=JSON.parse(canonical(r.trace()));t.actions.find(a=>a.kind==='respond').value=99;assert.throws(()=>replay(p,t),e=>e.code==='E_REPLAY');
});
