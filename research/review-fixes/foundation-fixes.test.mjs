import test from 'node:test';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,truncateSync,readdirSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync,spawn} from 'node:child_process';
import {CheckpointStore,MAX_STORE_BYTES,MAX_STORE_OBJECTS,encodeCheckpoint,digest} from '../checkpoint/checkpoint.mjs';
import {BatchSession,parse} from '../g2/dist/session.js';
import {execute} from '../studio4/operations.mjs';
import {assess} from '../evolution/evolution.mjs';
import {explore,exploreShared,encode,verifyDocument,validateSpec,STATE_VERSION,STATE_DOCUMENT,TEMPORAL_VERSION} from '../exploration/engine.mjs';
const temp=t=>{const root=mkdtempSync(join(tmpdir(),'cf-review-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return root;};
const stage=(until,inputs=[])=>({until,inputs});
const session=n=>new BatchSession(parse(`signal x=${n}`),[stage(0)]);
const file=(root,id)=>join(root,id+'.checkpoint.json');
const filler=(root,n)=>file(root,n.toString(16).padStart(64,'0'));
const policy=JSON.parse(readFileSync(new URL('../evolution-evidence/examples/policy.json',import.meta.url),'utf8'));
const cli=new URL('../../bin/flow.mjs',import.meta.url).pathname;
const checkpointCLI=new URL('../checkpoint/cli.mjs',import.meta.url).pathname;
test('CF-IND-001: raw and typed CLI stdout invariant under FORCE_COLOR and NO_COLOR',t=>{
 const f=join(temp(t),'scalar.flow');writeFileSync(f,'print(42) print(true) print(null) print("true") print("hello")');
 for(const args of [[],['--jsonl'],['--jsonl','--trace'],['--trace']]){
  const outputs=[{}, {FORCE_COLOR:'1'}, {FORCE_COLOR:'3',NO_COLOR:'1'}, {NO_COLOR:'1'}, {FORCE_COLOR:'0'}].map(vars=>{
   const env={...process.env};delete env.FORCE_COLOR;delete env.NO_COLOR;Object.assign(env,vars);
   const r=spawnSync(process.execPath,[cli,f,...args],{env,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout;
  });assert.ok(outputs.every(x=>x===outputs[0]));assert.ok(!outputs[0].includes('\x1b'));
  if(args.includes('--jsonl'))assert.deepEqual(outputs[0].trim().split('\n').slice(0,5).map(JSON.parse),[42,true,null,'true','hello'].map(value=>({kind:'output',value})));
  else assert.equal(outputs[0].split('\n').slice(0,5).join('\n'),'42\ntrue\nnull\ntrue\nhello');
 }
});
test('typed stdout retains committed output and trace on fault, escapes embedded newline',t=>{
 const f=join(temp(t),'fault.flow');writeFileSync(f,'print("a\\nb") after 1 ms { print(99) print(1/0) }');
 const r=spawnSync(process.execPath,[cli,f,'--until','2','--jsonl','--trace'],{encoding:'utf8'});assert.equal(r.status,1,r.stderr);
 const rows=r.stdout.trim().split('\n').map(JSON.parse);assert.deepEqual(rows[0],{kind:'output',value:'a\nb'});assert.equal(rows.length,2);assert.equal(rows[1].kind,'trace');assert.equal(rows[1].trace.finalState.lifecycle,'faulted');
});
test('CF-IND-003: object limit rejects new object but existing duplicate and export still work',t=>{
 const root=temp(t),s=new CheckpointStore(root),a=session(1),id=s.save(a),original=readFileSync(file(root,id));
 for(let i=0;i<MAX_STORE_OBJECTS-1;i++)writeFileSync(filler(root,i),'x');
 assert.throws(()=>s.save(session(2)),/E_CHECKPOINT_STORE_QUOTA/);assert.equal(s.save(a),id);assert.deepEqual(s.export(id),original);assert.equal(readdirSync(root).length,MAX_STORE_OBJECTS);
});
test('CF-IND-003: byte quota counts abandoned temporary files, preserves existing files',t=>{
 const root=temp(t),s=new CheckpointStore(root),a=session(1),id=s.save(a),original=s.export(id),tmp=join(root,'.tmp-00000000-0000-0000-0000-000000000000');writeFileSync(tmp,'');truncateSync(tmp,MAX_STORE_BYTES-original.length);
 assert.throws(()=>s.save(session(2)),/E_CHECKPOINT_STORE_QUOTA/);assert.deepEqual(s.export(id),original);assert.equal(readdirSync(root).length,2);
});
test('CF-IND-003: exact byte boundary admits one new object, next fails',t=>{
 const root=temp(t),s=new CheckpointStore(root),a=session(1),bytes=encodeCheckpoint(a),tmp=join(root,'.tmp-00000000-0000-0000-0000-000000000000');writeFileSync(tmp,'');truncateSync(tmp,MAX_STORE_BYTES-bytes.length);
 assert.equal(s.save(a),digest(bytes));assert.throws(()=>s.save(session(2)),/E_CHECKPOINT_STORE_QUOTA/);
});
test('CF-IND-003: two Node writers competing for final slot admit exactly one',async t=>{
 const root=temp(t),repo=join(root,'repo');mkdirSync(repo);for(let i=0;i<MAX_STORE_OBJECTS-1;i++)writeFileSync(filler(repo,i),'x');
 const run=n=>new Promise((resolve,reject)=>{const spec=join(root,`s${n}.json`);writeFileSync(spec,JSON.stringify({source:`signal x=${n}`,plan:[stage(0)]}));const p=spawn(process.execPath,[checkpointCLI,'create',repo,spec,'all']);let out='',err='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>err+=b);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
 const results=await Promise.all([run(1),run(2)]);assert.equal(results.filter(x=>x.code===0).length,1);assert.match(results.find(x=>x.code!==0).err,/E_CHECKPOINT_STORE_QUOTA/);const id=JSON.parse(results.find(x=>x.code===0).out).id;assert.equal(readdirSync(repo).length,MAX_STORE_OBJECTS);assert.ok([1,2].includes(new CheckpointStore(repo).load(id).state().memory.x));
});
test('CF-IND-003: stale write lock fails closed; operator removal enables write',t=>{
 const root=temp(t),s=new CheckpointStore(root),lock=join(root,'.checkpoint-write-lock');mkdirSync(lock);assert.throws(()=>s.save(session(1)),/E_CHECKPOINT_STORE_BUSY/);assert.deepEqual(readdirSync(root),['.checkpoint-write-lock']);rmSync(lock,{recursive:true});assert.ok(s.save(session(1)));
});
test('CF-IND-003: injected ENOSPC during write leaves earlier objects and releases lock',t=>{
 const root=temp(t),store=new CheckpointStore(root),id=store.save(session(1)),before=store.export(id),original=fs.writeFileSync;
 fs.writeFileSync=function(path,...args){if(typeof path==='number')throw Object.assign(Error('injected ENOSPC'),{code:'ENOSPC'});return original.call(this,path,...args);};syncBuiltinESMExports();
 try{assert.throws(()=>store.save(session(2)),{code:'ENOSPC'});}finally{fs.writeFileSync=original;syncBuiltinESMExports();}
 assert.deepEqual(readdirSync(root),[id+'.checkpoint.json']);assert.deepEqual(store.export(id),before);assert.notEqual(store.save(session(2)),id);
});
test('review 2: import pin absent only by omission or null; reject false, zero and empty string',t=>{
 const root=temp(t),b=encodeCheckpoint(session(1)),text=b.toString('utf8'),id=digest(b);
 for(const value of [false,0,'',[],{},'F'.repeat(64),true])assert.throws(()=>execute(root,policy,'world-import',{text,id:value}),/E_CHECKPOINT_ID/);
 assert.equal(execute(root,policy,'world-import',{text}).id,id);assert.equal(execute(root,policy,'world-import',{text,id:null}).id,id);assert.equal(execute(root,policy,'world-import',{text,id}).id,id);assert.throws(()=>execute(root,policy,'world-import',{text,id:'0'.repeat(64)}),/E_CHECKPOINT_DIGEST/);
});
const spec=(source,scope='always_state',from=2,through=12,horizon=12)=>({version:STATE_VERSION,baseline:source,prefix:[stage(0)],suffix:[stage(horizon)],axes:[{name:'case',stage:0,choices:[{label:'a',inputs:[]}]}],observe:['x'],requirements:[{id:'safe',scope,from,through,predicate:{op:'gte',left:{ref:'x'},right:{lit:0}}}],maxScenarios:1,maxWitnesses:1});
const result=s=>explore(s).rows[0].baseline.checks[0];
test('review 2: same negative held value passes legacy always, fails new always_state',()=>{
 const s=spec('signal x=-1 after 10 ms{x=1}');const old={...s,version:TEMPORAL_VERSION,requirements:[{...s.requirements[0],scope:'always'}]};assert.equal(result(old).status,'pass');assert.equal(result(spec(s.baseline,'always_commits')).status,'pass');const c=result(s);assert.equal(c.status,'fail');assert.equal(c.reason,'held-state-violation');assert.deepEqual(c.counterexample.time,[2,0]);assert.equal(c.counterexample.values.x,-1);
});
test('held state: no commits within a closed window still establishes value',()=>{assert.equal(result(spec('signal x=1')).status,'pass');assert.equal(result(spec('signal x=-1')).status,'fail');assert.equal(result(spec('signal x=1','always_commits')).status,'inconclusive');});
test('held state: lower boundary commit supersedes prior held value; upper boundary included',()=>{assert.equal(result(spec('signal x=-1 after 2 ms{x=1}')).status,'pass');assert.equal(result(spec('signal x=1 after 12 ms{x=-1}')).status,'fail');assert.equal(result(spec('signal x=-1 after 2 ms{x=1}','always_state',2,2)).status,'pass');});
test('held state: inspect all same-time commits, including transient violations',()=>{const c=result(spec('signal x=1 after 2 ms{x=-1} after 2 ms{x=1}'));assert.equal(c.status,'fail');assert.equal(c.counterexample.held,false);assert.equal(c.counterexample.time[0],2);});
test('held state: open horizon or fault before interval cannot establish held value at start',()=>{assert.equal(result(spec('signal x=-1','always_state',2,12,1)).status,'inconclusive');assert.equal(result(spec('signal x=-1 after 1 ms{x=1/0}')).status,'inconclusive');assert.equal(result(spec('signal x=-1','always_state',2,12,3)).status,'fail');assert.equal(result(spec('signal x="unknown"')).status,'inconclusive');});
test('versioned explicit scopes and bound replay: old scopes unchanged, v3 rejects ambiguous always',()=>{const s=spec('signal x=-1 after 10 ms{x=1}');const d=JSON.parse(encode(s,exploreShared(s)));assert.equal(d.version,STATE_DOCUMENT);assert.equal(verifyDocument(d,s).status,'verified');assert.throws(()=>validateSpec({...s,version:TEMPORAL_VERSION}));assert.throws(()=>validateSpec(spec(s.baseline,'always')));d.result.rows[0].baseline.checks[0].status='pass';assert.throws(()=>verifyDocument(d,s),/E_EVIDENCE/);});
test('held-state monitor against separate integer-time state oracle over 100 finite schedules',()=>{
 for(let k=0;k<100;k++){const initial=k%3-1,first=1+k%4,second=first+1+k%5,a=(k>>1)%3-1,b=(k>>2)%3-1,from=k%7,through=from+1+k%4;
  const source=`signal x=${initial} after ${first} ms{x=${a}} after ${second} ms{x=${b}}`;
  let expected=true;for(let t=from;t<=through;t++)if((t>=second?b:t>=first?a:initial)<0)expected=false;
  assert.equal(result(spec(source,'always_state',from,through,12)).status,expected?'pass':'fail',`schedule ${k}`);
 }
});

test('held-state contract participates in policy acceptance without changing existing policies',()=>{
 const s=spec('signal x=1 after 10 ms{x=1}');const p={spec:s,preserve:[],future:{rules:['candidate-drained'],probes:[]}};
 assert.equal(assess(p,s.baseline,s.baseline).status,'accepted-in-finite-domain');
 const r=assess(p,s.baseline,'signal x=-1 after 10 ms{x=1}');assert.equal(r.status,'not-accepted');assert.equal(r.rows[0].candidateChecks[0].status,'fail');
});
