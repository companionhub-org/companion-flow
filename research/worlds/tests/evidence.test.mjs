import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {runExperiment,verifyExperiment,verifyDocument,encodeDocument,summarize,coverage,MAX_EVIDENCE_BYTES,DOCUMENT_VERSION,VERSION} from '../dist/worlds.js';
const demo=()=>JSON.parse(readFileSync(new URL('../examples/reservoir.json',import.meta.url),'utf8'));
const doc=(s)=>JSON.parse(encodeDocument(s,runExperiment(s)));
const clone=structuredClone;
const cli=(name,...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../'+name+'.mjs',import.meta.url)),...args],{encoding:'utf8',maxBuffer:80_000_000,timeout:120000});
const temporary=f=>{const dir=mkdtempSync(join(tmpdir(),'flow-evidence-'));try{return f(dir);}finally{rmSync(dir,{recursive:true,force:true});}};
const code=(f,c)=>assert.throws(f,e=>e.code===c);
const prefixSpec=(source,inputs=[],limits)=>({version:VERSION,source,prefix:[{until:1,inputs}],worlds:['a','b'].map(name=>({name,suffix:[{until:2,inputs:[]}]})),checks:['a','b'].map(world=>({id:world,world,scope:'commits',field:'memory',name:'x',op:'gte',value:0})),...(limits?{limits}:{})});
test('compact versioned envelope contains no unverified summary; verification derives real FAIL',()=>{
  const s=demo(),d=doc(s);assert.deepEqual(Object.keys(d),['version','spec','evidence']);assert.equal(d.version,DOCUMENT_VERSION);const v=verifyDocument(d,s);assert.equal(v.status,'verified');assert.equal(v.summary.status,'fail');assert.equal(v.summary.worlds[2].checks[0].status,'fail');assert.equal(v.independentSpec,true);
});
test('reject any inserted summary (even correct) and unsupported legacy envelope',()=>{
  const s=demo(),d=doc(s);for(const summary of [{status:'pass'},summarize(d.evidence)])code(()=>verifyDocument({...d,summary},s),'E_EVIDENCE');code(()=>verifyDocument({spec:s,evidence:d.evidence}), 'E_EVIDENCE');code(()=>verifyDocument({...d,version:'flow-worlds-1-preview'}),'E_EVIDENCE');
});
test('external specification pins embedded spec; altered requirements and traces rejected',()=>{
 const s=demo(),d=doc(s);for(const mutate of [x=>x.spec.checks[2].value=-100,x=>x.evidence.status='pass',x=>x.evidence.worlds[2].checks[0].status='pass',x=>x.evidence.worlds[0].trace.finalState.memory.level=99,x=>x.evidence.worlds[0].trace.finalState.lifecycle='faulted']){const v=clone(d);mutate(v);code(()=>verifyDocument(v,s),'E_EVIDENCE');}
 const altered=clone(s);altered.checks[2].value=-100;assert.equal(verifyDocument(doc(altered)).summary.status,'pass');code(()=>verifyDocument(doc(altered),s),'E_EVIDENCE');
});
test('byte limit is UTF-8, inclusive, exact; no silent truncation',()=>{
 const s=demo();s.source+='\nprint("雪🙂")';const r=runExperiment(s),text=encodeDocument(s,r),bytes=Buffer.byteLength(text);assert.ok(bytes>text.length);assert.equal(encodeDocument(s,r,bytes),text);code(()=>encodeDocument(s,r,bytes-1),'E_EVIDENCE_SIZE');code(()=>encodeDocument(s,r,MAX_EVIDENCE_BYTES+1),'E_EVIDENCE_SIZE');assert.equal(verifyDocument(JSON.parse(text)).status,'verified');
});
test('faulted common prefix preserves trace, no branch or positive result',()=>{
 const s=prefixSpec('signal x=0 after 1 ms {x=1/0}');const d=doc(s),r=d.evidence;assert.equal(r.status,'inconclusive');assert.equal(r.prefix.position.status,'faulted');assert.equal(r.prefix.position.diagnostic,'E_DIV_ZERO');assert.equal(r.prefix.finalState.memory.x,0);assert.deepEqual(r.worlds,[]);assert.equal(verifyDocument(d).summary.prefix.diagnostic,'E_DIV_ZERO');const bad=clone(d);bad.evidence.prefix.position.diagnostic='E_LIMIT';code(()=>verifyDocument(bad),'E_EVIDENCE');
});
test('bootstrap fault, rejected admission, archive exhaustion preserve their prefixes',()=>{
 for(const [s,status,diagnostic] of [[prefixSpec('signal x=0 print(1/0)'),'faulted','E_DIV_ZERO'],[prefixSpec('signal x=0',[{kind:'inject',name:'missing',args:[],at:1}]),'rejected','E_INPUT'],[prefixSpec('signal x=0 after 1 ms {x=1}',[],{journal:2}),'infrastructure-abort',null]]){const r=runExperiment(s);assert.equal(r.status,'inconclusive');assert.equal(r.prefix.position.status,status);if(diagnostic)assert.equal(r.prefix.position.diagnostic,diagnostic);assert.equal(r.worlds.length,0);assert.equal(verifyExperiment(s,r),true);}
});
test('plan-complete is distinct from quiescence; pending future violation not covered',()=>{
 const s=prefixSpec('signal x=0 event set(v) on set(v){x=v}');s.worlds[0].suffix[0].inputs=[{kind:'inject',name:'set',args:[-1],at:3}];const r=runExperiment(s);assert.equal(r.status,'pass');const a=coverage(r.worlds[0].trace),b=coverage(r.worlds[1].trace);assert.deepEqual([a.planComplete,a.closedFrontier,a.queued,a.quiescentAtHorizon],[true,2,1,false]);assert.equal(b.quiescentAtHorizon,true);assert.equal(summarize(r).scope,'selected-observations-only');
});
test('pending requests and admitted future deliveries are distinguished',()=>{
 const s=prefixSpec('signal x=0 event done(id,ok,v) on done(id,ok,v){x=v} request mock(1) then done');s.capabilities={mock:'number'};s.worlds[0].suffix[0].inputs=[{kind:'respond',id:0,ok:true,value:7,at:3}];const [a,b]=runExperiment(s).worlds.map(w=>coverage(w.trace));assert.deepEqual([a.awaitingResponse,a.awaitingDelivery,a.queued,a.quiescentAtHorizon],[0,1,1,false]);assert.deepEqual([b.awaitingResponse,b.awaitingDelivery,b.queued,b.quiescentAtHorizon],[1,0,0,false]);
});
test('CLI verifies a failed-prefix document and returns real status',()=>temporary(dir=>{
 const s=prefixSpec('signal x=0 after 1 ms {x=1/0}');const f=join(dir,'spec.json'),g=join(dir,'evidence.json');writeFileSync(f,JSON.stringify(s));const a=cli('run',f,'--full');assert.equal(a.status,3,a.stderr);writeFileSync(g,a.stdout);const b=cli('verify',g,f);assert.equal(b.status,0,b.stderr);assert.equal(JSON.parse(b.stdout).summary.status,'inconclusive');
 const d=JSON.parse(a.stdout);d.summary={status:'pass'};writeFileSync(g,JSON.stringify(d));assert.equal(cli('verify',g,f).status,1);
}));
// Reproduce the audited class of >40 MB pretty output with a small valid program.
test('deep queued AST, four complete worlds: compact export accepted by actual CLI verifier',()=>temporary(dir=>{
 let expr='1';for(let i=0;i<60;i++)expr='1+('+expr+')';
 const s={version:VERSION,source:`signal x=0 every 1 ms { x=x+1 } after 1000 ms { print(${expr}) print(${expr}) }`,prefix:[{until:2,inputs:[]}],worlds:Array.from({length:4},(_,i)=>({name:'w'+i,suffix:[{until:180,inputs:[]}]})),checks:Array.from({length:4},(_,i)=>({id:'c'+i,world:'w'+i,scope:'final',field:'memory',name:'x',op:'eq',value:180}))};
 const f=join(dir,'spec.json'),g=join(dir,'evidence.json');writeFileSync(f,JSON.stringify(s));const a=cli('run',f,'--full');assert.equal(a.status,0,a.stderr);const d=JSON.parse(a.stdout);assert.ok(d.evidence.worlds.every(w=>w.trace.position.status==='complete'));const pretty=Buffer.byteLength(JSON.stringify({spec:s,summary:summarize(d.evidence),evidence:d.evidence},null,2));const compact=Buffer.byteLength(a.stdout);assert.ok(pretty>MAX_EVIDENCE_BYTES);assert.ok(compact<MAX_EVIDENCE_BYTES);writeFileSync(g,a.stdout);const b=cli('verify',g,f);assert.equal(b.status,0,b.stderr);assert.equal(JSON.parse(b.stdout).summary.status,'pass');console.log(`deep AST: pretty=${pretty} bytes; compact=${compact} bytes; CLI verify PASS`);
}));
