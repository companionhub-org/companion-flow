import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {Runtime,replay,canonical} from '../dist/runtime.js';
import {parse} from '../dist/parser.js';

const p=(x={})=>({signals:{},derives:[],events:{},handlers:[],...x});
const lit=lit=>({lit});
const ref=ref=>({ref});
const req=(payload=lit(10),reply='done',request='calibrate')=>({request,payload,reply});
const grant={calibrate:'number'};
const divZero={print:{op:'/',left:lit(1),right:lit(0)}};
const code=c=>e=>e?.code===c;
const fault=r=>r.trace().records.at(-1).code;
const published=r=>r.trace().records.flatMap(e=>e.requests??[]);
const output=r=>r.trace().records.flatMap(e=>e.outputs??[]);
const program=(body=[req()],handler=[])=>p({signals:{x:0},events:{done:['id','ok','value'],go:[]},handlers:[{event:'done',body:handler},{event:'go',body}],bootstrap:[]});
const start=(pr,limits={},caps=grant)=>{const r=new Runtime(pr,limits,caps);r.inject('go',[],0);r.step();return r;};
const verify=(pr,r)=>assert.equal(canonical(replay(pr,r.trace()).trace()),canonical(r.trace()));

test('C10 staged request, signal and output all roll back on later failure',()=>{
 const pr=program([{set:'x',value:lit(7)},req(),{print:lit(10)},divZero]);const r=start(pr);
 assert.equal(fault(r),'E_DIV_ZERO');assert.equal(r.state().memory.x,0);assert.deepEqual(published(r),[]);assert.deepEqual(r.pendingEffects(),[]);assert.deepEqual(output(r),[]);verify(pr,r);
});
test('C11 denied capability is fail-stop, even for inherited property names',()=>{
 for(const capability of ['calibrate','constructor','toString','__proto__']){const pr=program([req(lit(10),'done',capability)]),r=start(pr,{},{});assert.equal(fault(r),'E_CAPABILITY');assert.deepEqual(published(r),[]);verify(pr,r);}
});
test('C17 response admission is exactly once in the internal model',()=>{
 const pr=program([req()],[{set:'x',value:ref('value')},{print:ref('ok')}]);const r=start(pr);const [{id}]=r.pendingEffects();
 r.respond(id,true,14,5);assert.equal(r.state().pending[0].status,'responded');assert.deepEqual(r.pendingEffects(),[]);assert.equal(r.state().memory.x,0);
 const before=r.trace();assert.throws(()=>r.respond(id,true,99,5),code('E_INPUT'));assert.deepEqual(r.trace(),before);
 r.runUntil(4);assert.equal(r.state().memory.x,0);r.runUntil(5);assert.equal(r.state().memory.x,14);assert.deepEqual(r.state().pending,[]);assert.deepEqual(output(r),[true]);
 const final=r.trace();assert.throws(()=>r.respond(id,false,0,6),code('E_INPUT'));assert.deepEqual(r.trace(),final);verify(pr,r);
});
test('C24 result consumed even when its handler faults; other pending work survives',()=>{
 const pr=program([req(lit(1)),req(lit(2))],[{set:'x',value:ref('value')},req(),divZero]);const r=start(pr);const [a,b]=r.pendingEffects();
 r.respond(a.id,true,99,5);r.respond(b.id,true,21,6);r.runUntil(10);
 assert.equal(fault(r),'E_DIV_ZERO');assert.equal(r.state().memory.x,0);assert.deepEqual(r.state().pending.map(e=>[e.id,e.status]),[[b.id,'responded']]);assert.equal(r.state().queue[0].id,b.id);assert.deepEqual(published(r).map(e=>e.id),[a.id,b.id]);assert.deepEqual(r.state().time,[5,0]);verify(pr,r);
});
test('failure response is data, not a rollback of the committed request',()=>{
 const pr=program([{set:'x',value:lit(8)},req()],[{print:ref('ok')},{print:ref('value')}]);const r=start(pr);r.respond(r.pendingEffects()[0].id,false,'simulated failure',2);r.runUntil(2);
 assert.equal(r.state().memory.x,8);assert.equal(r.state().lifecycle,'ready');assert.deepEqual(output(r),[false,'simulated failure']);verify(pr,r);
});
test('capabilities validate payload type and grant configuration',()=>{
 const pr=program([req(lit('bad'))]);const r=start(pr);assert.equal(fault(r),'E_TYPE');assert.deepEqual(published(r),[]);verify(pr,r);
 for(const caps of [null,[],{calibrate:'object'},{'bad name':'number'}])assert.throws(()=>new Runtime(pr,{},caps));
});
test('all scalar capability types including null',()=>{
 for(const [type,value] of [['number',3],['boolean',true],['null',null],['string','ok'],['scalar',false]]){const pr=program([req(lit(value))]);const r=start(pr,{}, {calibrate:type});assert.equal(r.pendingEffects()[0].payload,value);verify(pr,r);}
});
test('result event cannot be forged by emit or inject; reply arity is fixed',()=>{
 const pr=program();const r=new Runtime(pr,{},grant),before=r.trace();assert.throws(()=>r.inject('done',[0,true,4],0),code('E_INPUT'));assert.deepEqual(r.trace(),before);
 assert.throws(()=>new Runtime(program([req(),{emit:'done',args:[lit(0),lit(true),lit(7)]}]),{},grant),code('E_DECL'));
 assert.throws(()=>new Runtime(program([req(lit(1),'go')]),{},grant),code('E_DECL'));
});
test('unknown, invalid, past and oversized responses reject atomically',()=>{
 const pr=program();const r=start(pr,{string:12});const id=r.pendingEffects()[0].id;r.runUntil(2);const before=r.trace();
 for(const a of [[id+1,true,1,3],[id,'yes',1,3],[id,true,{},3],[id,true,Infinity,3],[id,true,'x'.repeat(13),3],[id,true,1,1],[id,true,1,2.5]]){assert.throws(()=>r.respond(...a));assert.deepEqual(r.trace(),before);}
 verify(pr,r);
});
test('capability grants and request snapshots are isolated from caller mutation',()=>{
 const pr=program();const caps={...grant};const r=new Runtime(pr,{},caps);caps.calibrate='string';r.inject('go',[],0);r.step();const request=r.pendingEffects()[0];request.id=999;request.payload=999;const t=r.trace();t.capabilities.calibrate='boolean';
 assert.equal(r.pendingEffects()[0].payload,10);assert.notEqual(r.pendingEffects()[0].id,999);assert.equal(r.trace().capabilities.calibrate,'number');verify(pr,r);
});
test('pending cap rolls back whole batch; responded requests occupy capacity until dequeue',()=>{
 const pr=program([req(),req()]);const r=start(pr,{pendingEffects:1});assert.equal(fault(r),'E_LIMIT');assert.deepEqual(published(r),[]);verify(pr,r);
 const pr2=program();const s=start(pr2,{pendingEffects:1});const id=s.pendingEffects()[0].id;s.respond(id,true,11,10);s.inject('go',[],5);s.runUntil(5);assert.equal(fault(s),'E_LIMIT');assert.deepEqual(s.state().pending.map(e=>[e.id,e.status]),[[id,'responded']]);verify(pr2,s);
});
test('queue-full response rejected without marking request responded',()=>{
 const pr=program();const r=start(pr,{queue:1});const id=r.pendingEffects()[0].id;r.inject('go',[],5);const before=r.trace();assert.throws(()=>r.respond(id,true,5,2),code('E_LIMIT'));assert.deepEqual(r.trace(),before);verify(pr,r);
});
test('journal capacity failure never publishes request',()=>{
 const pr=program();const r=start(pr,{journal:3});assert.equal(fault(r),'E_LIMIT');assert.deepEqual(published(r),[]);assert.deepEqual(r.pendingEffects(),[]);verify(pr,r);
});
test('same-time responses use admission order; nested requests get unique IDs',()=>{
 const pr=program([req(lit(1)),req(lit(2))],[{print:ref('value')},req(ref('value'))]);const r=start(pr);const [a,b]=r.pendingEffects();r.respond(b.id,true,20,0);r.respond(a.id,true,10,0);r.runUntil(0);
 assert.deepEqual(output(r),[20,10]);const all=published(r);assert.equal(new Set(all.map(e=>e.id)).size,4);assert.deepEqual(r.pendingEffects().map(e=>e.payload),[20,10]);assert.deepEqual(r.state().time,[0,2]);verify(pr,r);
});
test('trace tampering in effect request, response action, grant or format is rejected',()=>{
 const pr=program(),r=start(pr);r.respond(r.pendingEffects()[0].id,true,15,1);r.runUntil(1);
 for(const change of [t=>t.records.find(e=>e.requests).requests[0].payload=99,t=>t.actions.find(e=>e.kind==='respond').value=90,t=>t.capabilities.calibrate='boolean',t=>t.version='tstm-poc-3',t=>t.actions.find(e=>e.kind==='respond').extra=true]){const t=r.trace();change(t);assert.throws(()=>replay(pr,t),code('E_REPLAY'));}
 assert.throws(()=>replay(pr,r.trace(),{}),code('E_REPLAY'));assert.deepEqual(replay(pr,r.trace(),grant).state(),r.state());
});
test('output character budget and staged queue size fault before commit',()=>{
 const pr=program([{set:'x',value:lit(1)},{print:lit('a'.repeat(20))},{print:lit('b'.repeat(20))}]);const r=start(pr,{outputChars:30});assert.equal(fault(r),'E_LIMIT');assert.equal(r.state().memory.x,0);assert.deepEqual(output(r),[]);verify(pr,r);
 const q=program(Array.from({length:8},()=>({after:10,body:[{print:lit('x'.repeat(100))}]})));const s=start(q,{stateChars:500});assert.equal(fault(s),'E_LIMIT');assert.deepEqual(s.state().queue,[]);verify(q,s);
});
test('boundary admission consumes fuel; insufficient fuel rejects without mutation',()=>{
 const pr=p({events:{go:[]}});const r=new Runtime(pr,{fuel:10});const initial=r.state().fuel;r.inject('go',[],1);assert.ok(r.state().fuel<initial);const before=r.trace();assert.throws(()=>r.inject('go',[],2),code('E_LIMIT'));assert.deepEqual(r.trace(),before);verify(pr,r);
});
test('generated response schedules match independent sort and arithmetic (100 cases)',()=>{
 let seed=532;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 for(let c=0;c<100;c++){
  const pr=program(Array.from({length:8},(_,i)=>req(lit(i))),[{print:ref('value')}]);const r=start(pr);const requests=r.pendingEffects();const entries=requests.map((q,i)=>({id:q.id,value:i*3,at:rnd(8),order:0}));
  for(let i=entries.length-1;i>0;i--){const j=rnd(i+1);[entries[i],entries[j]]=[entries[j],entries[i]];}
  entries.forEach((e,i)=>{e.order=i;r.respond(e.id,true,e.value,e.at);});r.runUntil(8);
  assert.deepEqual(output(r),entries.sort((a,b)=>a.at-b.at||a.order-b.order).map(e=>e.value));assert.deepEqual(r.state().pending,[]);verify(pr,r);
 }
});
test('source-level calibration script and CLI default deny',()=>{
 const args=['bin/flow.mjs','examples/calibration.flow'];const yes=execFileSync(process.execPath,[...args,'--host','examples/calibration.host.json','--verify'],{encoding:'utf8',stdio:['ignore','pipe','pipe']});assert.equal(yes,'calibration requested\ntrue\n3\n23\n');
 const no=spawnSync(process.execPath,[...args,'--until','10','--verify'],{encoding:'utf8'});assert.equal(no.status,1);assert.equal(no.stdout,'');assert.match(no.stderr,/Replay verified/);assert.match(no.stderr,/E_CAPABILITY/);
 const pr=parse('event done(id, ok, value) request calibrate(1) then done');const r=new Runtime(pr,{},grant);assert.equal(r.pendingEffects()[0].payload,1);verify(pr,r);
 for(const s of ['request calibrate(1) done','request calibrate() then done','request calibrate(1,2) then done'])assert.throws(()=>parse(s));
});
