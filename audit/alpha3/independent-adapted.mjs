import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const root=resolve(process.argv[2]??'.');
const {Runtime,parse,replay,canonical}=await import(pathToFileURL(resolve(root,'dist/index.js')));
const out=r=>r.trace().records.flatMap(x=>x.outputs??[]);
const code=c=>e=>e.code===c;
const round=(p,r)=>assert.equal(canonical(replay(p,JSON.parse(canonical(r.trace()))).trace()),canonical(r.trace()));
const verify=(label,f)=>{f();console.log('PASS',label)};
verify('I01 I02 I04 I06: independent mixed queue/diamond oracle, 60 scenarios, 2 drivers',()=>{
 let seed=0x43f12;const rnd=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
 for(let k=0;k<60;k++){
  const timers=Array.from({length:5},()=>({t:rnd(5),v:rnd(9)-4}));
  const inputs=Array.from({length:4},()=>({t:rnd(5),v:rnd(9)-4}));
  const p=parse('signal x=0 signal y=0 derive a=x+y derive b=x*2 derive d=a+b event e(v) on e(v) { x=x+v print(d) } on e(v) { y=y+1 print(d) } '+timers.map(({t,v})=>`after ${t} ms { y=y+${v} print(d) emit e(${v}) }`).join(' '));
  let x=0,y=0,n=0;const q=[],want=[];const add=(t,mu,kind,v)=>q.push({key:[t,mu,n++],kind,v});
  timers.forEach(({t,v})=>add(t,t===0?1:0,'timer',v));inputs.forEach(({t,v})=>add(t,t===0?1:0,'event',v));
  const d=()=>3*x+y;
  while(q.length){q.sort((a,b)=>a.key[0]-b.key[0]||a.key[1]-b.key[1]||a.key[2]-b.key[2]);const {key,kind,v}=q.shift();let outputs;if(kind==='timer'){y+=v;outputs=[d()];add(key[0],key[1]+1,'event',v);}else{x+=v;const first=d();y++;outputs=[first,d()];}want.push({key,outputs,memory:{x,y},derived:{a:x+y,b:2*x,d:d()}});}
  const run=step=>{const r=new Runtime(p);inputs.forEach(({t,v})=>r.inject('e',[v],t));if(step){while(r.state().queue.length)r.step();}else r.runUntil(4);const got=r.trace().records.filter(z=>z.item).map(z=>({key:z.item.key,outputs:z.outputs,memory:z.state.memory,derived:z.state.derived}));assert.deepEqual(got,want);round(p,r);return r;};
  const a=run(false),b=run(false);assert.equal(canonical(a.trace()),canonical(b.trace()));run(true);
 }
});
verify('initialize throw vs bootstrap fault, no staged output, replay',()=>{
 assert.throws(()=>new Runtime(parse('derive d=1/0')),code('E_DIV_ZERO'));
 const p=parse('signal x=1 derive d=1/x print(9) x=0');const r=new Runtime(p);assert.equal(r.state().lifecycle,'faulted');assert.equal(r.state().memory.x,1);assert.equal(r.state().derived.d,1);assert.deepEqual(out(r),[]);round(p,r);
});
verify('I03 I05 I07: failure after write/emit/request/print at final derive; deny and type mismatch; response consumption',()=>{
 const p=parse('signal x=1 derive d=1/x event go() event later() event reply(id,ok,v) on go() { x=0 emit later() request mock(1) then reply print(9) }');
 for(const grant of [{mock:'number'},{},{mock:'string'}]){const r=new Runtime(p,{},grant);r.inject('go',[],1);r.inject('later',[],2);const old=r.state();r.step();const s=r.state();assert.equal(s.lifecycle,'faulted');assert.deepEqual(s.memory,old.memory);assert.deepEqual(s.derived,old.derived);assert.deepEqual(s.queue,old.queue.slice(1));assert.deepEqual(out(r),[]);assert.deepEqual(r.pendingEffects(),[]);assert.ok(s.fuel<old.fuel);assert.equal(s.next,old.next+(grant.mock==='number'?2:1));assert.equal(r.trace().records.at(-1).code,grant.mock==='number'?'E_DIV_ZERO':grant.mock==='string'?'E_TYPE':'E_CAPABILITY');round(p,r);}
 const q=parse('event reply(id,ok,v) on reply(id,ok,v) { print(2) print(1/0) } request mock(1) then reply');const r=new Runtime(q,{}, {mock:'number'});let before=canonical(r.trace());for(const f of [()=>r.respond(999,true,0,0),()=>r.respond(0,true,{},0),()=>r.inject('reply',[0,true,1],0)]){assert.throws(f);assert.equal(canonical(r.trace()),before);}r.respond(0,false,'error',2);before=canonical(r.trace());assert.throws(()=>r.respond(0,true,1,2));assert.equal(canonical(r.trace()),before);r.runUntil(2);assert.deepEqual(r.state().pending,[]);assert.deepEqual(out(r),[]);assert.equal(r.trace().records.at(-1).code,'E_DIV_ZERO');round(q,r);
});
verify('I04 MAX_SAFE_INTEGER repeating timer overflow rolls back firing',()=>{const p=parse('signal x=0 every 9007199254740991 ms { x=1 print(x) }');const r=new Runtime(p);r.runUntil(Number.MAX_SAFE_INTEGER);assert.equal(r.state().memory.x,0);assert.equal(r.trace().records.at(-1).code,'E_TIME');assert.deepEqual(out(r),[]);round(p,r);});
verify('I06 I08: varied history/state/fuel/action/record budgets, including rejection',()=>{
 const p=parse('signal x=0 event e(v) on e(v) { x=x+v print(x) } every 1 ms { emit e(1) }');let n=0,throws=0;
 for(const historyChars of [64,200,500,1000,3000,8000])for(const recordChars of [64,180,400,1000])for(const fuel of [30,100,1000])for(const journal of [2,5,20]){
  let r;try{r=new Runtime(p,{historyChars,recordChars,fuel,journal});}catch(e){assert.equal(e.code,'E_LIMIT');throws++;continue;}if(r.state().lifecycle==='ready'){
    const before=canonical(r.trace());try{r.inject('e',[2],0);}catch(e){assert.equal(e.code,'E_LIMIT');assert.equal(canonical(r.trace()),before);}if(r.state().lifecycle==='ready'){const before=canonical(r.trace());try{r.runUntil(4);}catch(e){assert.equal(e.code,'E_LIMIT');assert.equal(canonical(r.trace()),before);}}
  }
  const t=r.trace();const normal=t.records.filter(e=>!(e.kind==='fault'&&!e.state));assert.ok(normal.length<=journal);assert.ok(normal.reduce((s,e)=>s+canonical(e).length,0)<=historyChars);assert.ok(normal.every(e=>canonical(e).length<=recordChars));assert.ok(t.finalState.fuel>=0);assert.ok(t.actions.length<=journal+1);assert.ok(t.actions.reduce((s,e)=>s+canonical(e).length,0)<=historyChars);round(p,r);n++;
 }console.log({returnedInstances:n,constructorThrows:throws});
});
verify('I09: conditional static refs, closed IR, noncapture, exact duration',()=>{
 const p={signals:{x:1},derives:[{name:'a',expr:{if:{lit:false},then:{ref:'a'},else:{ref:'x'}}}],events:{},handlers:[]};assert.throws(()=>new Runtime(p),code('E_CYCLE'));assert.throws(()=>new Runtime({...p,derives:[],foo:1}),code('E_DECL'));assert.throws(()=>new Runtime(parse('event e(v) on e(v) { after 1 ms { print(v) } }')),code('E_DECL'));for(const s of ['signal x=(1)','signal x=--1','after 0.00001 minutes {}'])assert.throws(()=>parse(s));assert.equal(parse('after 0.00005 minutes {}').bootstrap[0].after,3);
});
verify('I10: snapshots, program, limits, grants, pending effect views',()=>{const p=parse('signal x=1 event reply(id,ok,v) request mock(1) then reply');const l={fuel:1000},g={mock:'number'},r=new Runtime(p,l,g);const before=canonical(r.trace());p.signals.x=8;l.fuel=1;g.mock='null';r.state().memory.x=999;r.trace().program.signals.x=999;r.pendingEffects()[0].payload=999;assert.equal(canonical(r.trace()),before);});
verify('STATE counterexample: identical exported state, different history budget, same next action',()=>{
 const p=parse('event go()');const build=(h,cap)=>{const r=new Runtime(p,{historyChars:cap});r.runUntil(h);r.runUntil(20);return r;};
 const a0=build(1,8000),b0=build(10,8000);assert.deepEqual(a0.state(),b0.state());a0.inject('go',[],21);const cap=a0.trace().records.reduce((n,e)=>n+canonical(e).length,0);const a=build(1,cap),b=build(10,cap);assert.deepEqual(a.state(),b.state());console.log('state=',JSON.stringify(a.state()),'cap=',cap,'history=',[a,b].map(r=>r.trace().records.reduce((n,e)=>n+canonical(e).length,0)));a.inject('go',[],21);const before=canonical(b.trace());assert.throws(()=>b.inject('go',[],21),code('E_LIMIT'));assert.equal(canonical(b.trace()),before);round(p,a);round(p,b);
});
verify('CLI-005: committed output/trace preserved after valid-shape rejected host action',()=>{
 const dir=mkdtempSync(resolve(tmpdir(),'cf-review-'));try{const file=resolve(dir,'x.flow'),host=resolve(dir,'host.json');writeFileSync(file,'print(42)');writeFileSync(host,JSON.stringify({capabilities:{},actions:[{kind:'inject',name:'unknown',args:[],at:0}]}));const r=spawnSync(process.execPath,[resolve(root,'bin/flow.mjs'),file,'--host',host,'--trace','--verify'],{encoding:'utf8',timeout:5000});console.log({status:r.status,stdout:r.stdout,stderr:r.stderr});assert.equal(r.status,1);const rows=r.stdout.trimEnd().split(/\r?\n/);assert.deepEqual(rows.slice(0,-1),['42']);const trace=JSON.parse(rows.at(-1));assert.equal(canonical(replay(parse('print(42)'),trace).trace()),canonical(trace));assert.match(r.stderr,/E_INPUT/);assert.match(r.stderr,/Replay verified/);}finally{rmSync(dir,{recursive:true,force:true});}
});
verify('Parser-004: controlled timings of rejected fractional durations',()=>{
 for(const n of [2000,4000,8000,16000]){const bad='after 0.'+'0'.repeat(n)+'1 ms {}';const good='after 1.'+'0'.repeat(n)+' ms {}';const times=[];for(let i=0;i<3;i++){let t=performance.now();assert.throws(()=>parse(bad),/Invalid duration/);times.push(performance.now()-t);}const start=performance.now();assert.equal(parse(good).bootstrap[0].after,1);console.log({n,badMedianMs:+times.sort((a,b)=>a-b)[1].toFixed(3),goodMs:+(performance.now()-start).toFixed(3)});}
});
verify('Behavioral equivalence is conditional: splitting horizons consumes journal',()=>{
 const p=parse('after 3 ms { print(7) }');const a=new Runtime(p,{journal:3}),b=new Runtime(p,{journal:3});a.runUntil(3);b.runUntil(1);b.runUntil(3);assert.deepEqual(out(a),[7]);assert.deepEqual(out(b),[]);assert.equal(a.state().lifecycle,'ready');assert.equal(b.state().lifecycle,'faulted');assert.equal(b.trace().records.at(-1).code,'E_LIMIT');round(p,a);round(p,b);
});
verify('Branching ambiguity: future response may already belong to prefix',()=>{
 const p=parse('event result(id,ok,v) on result(id,ok,v) { print(v) } request mock(1) then result');const r=new Runtime(p,{}, {mock:'number'});r.respond(0,true,3,10);r.runUntil(5);assert.equal(r.state().pending[0].status,'responded');assert.equal(r.state().queue[0].key[0],10);const before=canonical(r.trace());assert.throws(()=>r.respond(0,true,4,10),code('E_INPUT'));assert.equal(canonical(r.trace()),before);round(p,r);
});
verify('I09: 1200 exact rational duration cases, independent whole numerator oracle',()=>{
 let seed=1777;const rnd=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>6)%n;let accepted=0,rejected=0;
 for(let i=0;i<1200;i++){const [unit,factor]=[['ms',1n],['seconds',1000n],['minutes',60000n]][i%3];const digits=rnd(10),den=10n**BigInt(digits);let num=BigInt(rnd(100000000));if(i%4===0)num*=den;const s=String(num).padStart(digits+1,'0');const raw='00'+(digits?s.slice(0,-digits)+'.'+s.slice(-digits)+'0'.repeat(rnd(4)):s);const good=num*factor%den===0n&&num*factor/den<=BigInt(Number.MAX_SAFE_INTEGER);if(good){assert.equal(parse(`after ${raw} ${unit} {}`).bootstrap[0].after,Number(num*factor/den));accepted++;}else{assert.throws(()=>parse(`after ${raw} ${unit} {}`),/Invalid duration/);rejected++;}}
 console.log({accepted,rejected});
 const long='a'.repeat(129);const p=parse('signal '+long+'=0');assert.throws(()=>new Runtime(p),code('E_DECL'));assert.throws(()=>parse(' '.repeat(100001)),/Source too large/);
});
verify('I08 exact cost sample: empty program, single event, and idle advance',()=>{
 const p=parse('event e()');const r=new Runtime(p);assert.equal(r.state().fuel,99994);
 const b=r.state(),q={...b,next:1,queue:[{kind:'event',name:'e',args:[],key:[1,0,0]}]};const cost=1+1+Math.ceil(canonical(q).length/256);r.inject('e',[],1);assert.equal(r.state().fuel,b.fuel-cost);const before=r.state().fuel;r.step();assert.equal(r.state().fuel,before-3);const candidate={...r.state(),time:[2,0]};r.runUntil(2);assert.equal(r.state().fuel,candidate.fuel-1-Math.ceil(canonical(candidate).length/256));round(p,r);
});
verify('I04 I05: two same-time effect responses and timer, ordering is admission sequence',()=>{
 const p=parse('event reply(id,ok,v) on reply(id,ok,v) { print(v) } request mock(1) then reply request mock(2) then reply after 5 ms { print(0) }');const r=new Runtime(p,{}, {mock:'number'});r.respond(1,true,2,5);r.respond(0,true,1,5);r.runUntil(5);assert.deepEqual(out(r),[0,2,1]);assert.deepEqual(r.trace().records.filter(e=>e.item).map(e=>e.item.key),[[5,0,2],[5,0,3],[5,0,4]]);assert.deepEqual(r.state().pending,[]);round(p,r);
});
