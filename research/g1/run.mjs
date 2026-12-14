import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {Runtime,parse,replay,canonical} from '../../dist/index.js';
import {model} from './model.mjs';
import {native} from './native.mjs';
import {inspect} from './inspect.mjs';
import {projection} from './projection.mjs';
const source=readFileSync(new URL('./model.flow',import.meta.url),'utf8');
function flow(p,faulty){
  const r=new Runtime(p,{}, {calibrate:'number'});
  r.runUntil(3);const req=r.pendingEffects()[0];assert.ok(req);
  r.respond(req.id,true,3,4);
  if(faulty)r.inject('refill',[-7],9);
  r.runUntil(10);return r.trace();
}
const cases=[{name:'normal',rate:2,faulty:false,level:5,reserve:15,low:true,ratio:20,time:[10,0],fault:null,payload:8},
  {name:'fault',rate:2,faulty:true,level:7,reserve:21,low:true,ratio:100/7,time:[9,0],fault:'E_DIV_ZERO',payload:8},
  {name:'rate-change',rate:1,faulty:false,level:10,reserve:30,low:false,ratio:10,time:[10,0],fault:null,payload:9}];
for(const c of cases){
  const p=parse(source.replace('signal rate = 2',`signal rate = ${c.rate}`)), b=model(c.rate);
  assert.equal(canonical(p),canonical(b));
  const a=flow(p,c.faulty), bt=flow(b,c.faulty), n=native(c.rate,c.faulty);
  assert.equal(canonical(a),canonical(bt));
  const observed=projection(a);assert.deepEqual(observed,n);
  assert.deepEqual(observed.final.memory,{level:c.level,rate:c.rate,scale:3});
  assert.deepEqual(observed.final.derived,{reserve:c.reserve,low:c.low,ratio:c.ratio});
  assert.deepEqual(observed.final.time,c.time);assert.equal(observed.records.at(-1).code,c.fault);
  assert.deepEqual(observed.records.flatMap(r=>r.requests),[{id:5,capability:'calibrate',payload:c.payload,reply:'calibrated',status:'pending'}]);
  if(c.faulty)assert.deepEqual(observed.records.at(-1).outputs,[]);
  assert.equal(canonical(replay(p,JSON.parse(JSON.stringify(a))).trace()),canonical(a));
  assert.equal(canonical(replay(b,JSON.parse(JSON.stringify(bt))).trace()),canonical(bt));
  const before=JSON.stringify(a);
  for(const i of [a.records.length-1,0,2,1,0]){const v=inspect(a,i);if(v.memory)v.memory.level=999;}
  assert.equal(JSON.stringify(a),before);
  writeFileSync(new URL(`./${c.name}.trace.json`,import.meta.url),JSON.stringify(a,null,2));
  console.log(JSON.stringify({case:c.name,dispatches:observed.records.filter(r=>r.item).length,comparedRecords:observed.records.length,final:observed.final,fault:observed.records.at(-1).code,outputs:observed.records.flatMap(r=>r.outputs),flowBytes:Buffer.byteLength(JSON.stringify(a)),nativeBytes:Buffer.byteLength(JSON.stringify(n)),status:'PASS'}));
}
const p=parse('signal x = 0 after 10 ms { x = x + 1 }');
const a=new Runtime(p,{journal:3}),b=new Runtime(p,{journal:3});
a.runUntil(10);b.runUntil(5);b.runUntil(10);
assert.equal(a.state().memory.x,1);assert.equal(b.state().memory.x,0);assert.equal(b.state().lifecycle,'faulted');
console.log('Known negative control: horizon splitting changes outcome under journal:3 (NOT FIXED)');
const bench=[['Flow text',()=>flow(parse(source),false)],['TS builder',()=>flow(model(),false)],['Standalone JS',()=>native()]];
for(const [name,f] of bench){for(let i=0;i<20;i++)f();const times=[];for(let i=0;i<100;i++){const start=performance.now();JSON.stringify(f());times.push(performance.now()-start);}times.sort((a,b)=>a-b);console.log(JSON.stringify({benchmark:name,medianMs:(times[49]+times[50])/2,p95Ms:times[94]}));}
