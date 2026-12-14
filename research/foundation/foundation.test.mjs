import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {warehouse,service,scheduling,oracleInput} from './cases.mjs';
import {explore,exploreShared,encode,verifyDocument,reproduceScenario} from '../exploration/engine.mjs';
import {replayBatch,parse} from '../g2/dist/session.js';
import {sites} from '../change/ast.mjs';
import * as opt from '../optimization/optimize.mjs';
const expected=JSON.parse(execFileSync('python3',[fileURLToPath(new URL('./oracle.py',import.meta.url))],{input:JSON.stringify(oracleInput),encoding:'utf8',maxBuffer:10_000_000}));
const normalize=r=>({status:r.summary.status,diagnostic:r.summary.diagnostic,frontier:r.summary.frontier,final:r.summary.final,queued:r.summary.queued,pending:r.summary.pending,...r.projection,checks:Object.fromEntries(r.summary.checks.map(c=>[c.id,c.status]))});
const compare=(r,x,where)=>assert.deepEqual(normalize(r),x,where);
const runs=(s)=>Array.from({length:s.maxScenarios},(_,i)=>reproduceScenario(s,i));
const report={warehouse:{},service:{},optimization:{},mutation:{}};
// Deliberately no generic interpretation in the Python oracle. The contracts
// and expected business transitions are defined separately from Flow code.
test('warehouse: external observable contract, 64 pairs, timers and same-time admissions',()=>{
 const rs=runs(warehouse);
 for(const [i,r] of rs.entries()){compare(r.baseline,expected.warehouse[i][0],`warehouse baseline ${i}`);compare(r.candidate,expected.warehouse[i][1],`warehouse candidate ${i}`);}
 report.warehouse={pairs:rs.length,executions:rs.length*2,baselineViolations:rs.filter(r=>r.baseline.summary.checks.some(c=>c.status==='fail')).length,candidateViolations:rs.filter(r=>r.candidate.summary.checks.some(c=>c.status==='fail')).length,conservationRegressions:rs.filter(r=>r.comparison.newViolations.includes('conservation')).length};
});
test('warehouse: shared search, independent expectations, bounded evidence and replay',()=>{
 const a=explore(warehouse),b=exploreShared(warehouse,1);assert.equal(encode(warehouse,a),encode(warehouse,b));
 for(const [i,r] of b.rows.entries())for(const [j,k] of ['baseline','candidate'].entries()){assert.deepEqual(r[k].final,expected.warehouse[i][j].final);assert.deepEqual(Object.fromEntries(r[k].checks.map(c=>[c.id,c.status])),expected.warehouse[i][j].checks);}
 assert.equal(verifyDocument(JSON.parse(encode(warehouse,b)),warehouse).status,'verified');for(const w of b.witnesses)for(const k of ['baseline','candidate'])assert.deepEqual(replayBatch(w[k]).trace(),w[k]);
 const short=exploreShared({...warehouse,maxScenarios:1});assert.equal(short.summary.unvisited,63);assert.equal(short.summary.baseline.verdict,'not-established');
});
test('instrument service: independent 16-case oracle for replies, deadline, rollback and rejection',()=>{
 const rs=runs(service);for(const [i,r] of rs.entries()){compare(r.baseline,expected.service[i],`instrument ${i}`);assert.deepEqual(replayBatch(r.baseline.trace).trace(),r.baseline.trace);}
 report.service={executions:rs.length,statuses:Object.fromEntries(['complete','faulted','rejected'].map(k=>[k,rs.filter(r=>r.baseline.summary.status===k).length])),deadlines:Object.fromEntries(['pass','fail','inconclusive'].map(k=>[k,rs.filter(r=>r.baseline.summary.checks[0].status===k).length]))};
});
test('external contract is representation-independent for two rewritten correct models',()=>{
 const a={...warehouse,baseline:warehouse.baseline.replace('stock=stock+n received=received+n','received=n+received stock=n+stock').replace('shipped=shipped+n','shipped=n+shipped')};delete a.candidate;
 const b={...service,baseline:service.baseline.replace('print(inverse)','print(12/reading)')};
 for(const [i,r] of runs(a).entries())compare(r.baseline,expected.warehouse[i][0],`warehouse alternative ${i}`);
 for(const [i,r] of runs(b).entries())compare(r.baseline,expected.service[i],`instrument alternative ${i}`);
 report.mutation.correctAlternatives={models:2,executions:80};
});
test('external oracle kills targeted domain mutants, not merely differing syntax',()=>{
 const muts=[['double-shipment','shipped=shipped+n','shipped=shipped+n*2'],['missing-receipt','received=received+n','received=received'],['missing-reservation','reserved=reserved+n','reserved=reserved'],['delayed-audit','every 3 ms','every 4 ms'],['different-output','print(shipped)','print(reserved)'],['missing-packing','emit pack(n)','print(n)'],['reversed-intake','stock=stock+n','stock=stock-n'],['stale-derivation','derive accounted=stock+reserved+shipped','derive accounted=stock+reserved']];
 const result=[];for(const [id,a,b] of muts){const s={...warehouse,baseline:warehouse.baseline.replace(a,b)};delete s.candidate;assert.notEqual(s.baseline,warehouse.baseline);let mismatches=0;for(const [i,r] of runs(s).entries()){try{compare(r.baseline,expected.warehouse[i][0],id);}catch(e){if(e.code!=='ERR_ASSERTION')throw e;mismatches++;}}assert.ok(mismatches>0,id);result.push({id,mismatches});}report.mutation.warehouse=result;report.mutation.executions=muts.length*64;
});
const targets=sites(scheduling.baseline);
const search={requirement:'amount',sites:[{target:targets.find(t=>JSON.stringify(t.path)===JSON.stringify(['handlers',0,'body',1,'value','right'])),grammar:{kind:'expression',references:[],literals:[1,2,3],operators:[],maxNodes:1},maxAlternatives:3},{target:targets.find(t=>t.kind==='duration'),grammar:{kind:'duration',min:1,max:3},maxAlternatives:3}],maxCandidates:64,preserve:[]};
const q={search,objectives:[{id:'work',direction:'max',aggregate:'sum',metric:{kind:'final',name:'work'}},{id:'latency',direction:'min',aggregate:'max',metric:{kind:'lastOutputTime'}}]};
test('optimizer: independent finite mathematical optimum and full feasibility check',()=>{
 const r=opt.optimize(scheduling,q);assert.equal(r.summary.termination,'frontier-established-in-pool');assert.equal(r.summary.poolSize,15);assert.equal(r.summary.poolCoversGrammar,true);assert.equal(r.summary.ranked,3);assert.equal(r.frontier.length,1);
 const f=r.frontier.map(a=>{const p=parse(a.source);return {multiplier:p.handlers[0].body[1].value.right.lit,delay:p.handlers[0].body[3].after,values:a.values};});assert.deepEqual(f,expected.optimization);
 assert.equal(opt.verify(JSON.parse(opt.encode(scheduling,q,r)),scheduling,q).status,'verified');
 for(let i=0;i<4;i++){const w=opt.inspect(scheduling,q,r.frontier[0].id,i);assert.equal(w.after.summary.final.work,2*oracleInput.optimization.sizes[i]);assert.equal(w.after.projection.outputs.at(-1).at,oracleInput.optimization.times[i]+1);}
 report.optimization={poolSize:r.summary.poolSize,ranked:r.summary.ranked,frontier:f,candidateRuns:r.summary.candidateRuns};
});
test('optimizer: incomplete search and tampering do not establish an optimum',()=>{
 const limited={...q,search:{...q.search,maxCandidates:2}};const r=opt.optimize(scheduling,limited);assert.equal(r.summary.termination,'budget-exhausted');assert.equal(r.summary.frontierEstablishedInPool,false);
 const full=opt.optimize(scheduling,q),doc=JSON.parse(opt.encode(scheduling,q,full));doc.result.frontier[0].values[0]++;assert.throws(()=>opt.verify(doc,scheduling,q));
 assert.throws(()=>opt.verify(JSON.parse(opt.encode(scheduling,q,full)),scheduling,{...q,objectives:[{...q.objectives[0],direction:'min'},q.objectives[1]]}));
});
test('negative control: matching finite projections may hide a pending timer',()=>{
 const s={version:'flow-exploration-2-preview',baseline:'signal x=0 event go(n) on go(n){x=n}',candidate:'signal x=0 event go(n) on go(n){x=n after 20 ms {x=0}}',prefix:[{until:0,inputs:[]}],suffix:[{until:4,inputs:[]}],axes:[{name:'work',stage:0,choices:[{label:'work',inputs:[{kind:'inject',name:'go',args:[2],at:1}]}]}],observe:['x'],requirements:[{id:'value',scope:'final',predicate:{op:'eq',left:{ref:'x'},right:{lit:2}}}],maxScenarios:1,maxWitnesses:1};
 const r=explore(s);assert.equal(r.rows[0].comparison.status,'unchanged');assert.equal(r.rows[0].baseline.queued,0);assert.equal(r.rows[0].candidate.queued,1);
 const guarded={...s,requirements:[...s.requirements,{id:'drained',scope:'final',predicate:{quiescent:true}}]};const g=explore(guarded);assert.deepEqual(g.rows[0].comparison.newViolations,['drained']);
 const extended={...s,suffix:[{until:25,inputs:[]}]};const e=explore(extended);assert.deepEqual(e.rows[0].comparison.newViolations,['value']);
 report.limitations={pendingTimer:{originalComparison:'unchanged',baselineQueued:0,candidateQueued:1,withQuiescence:'new-violation',extendedHorizon:'new-violation'}};
});
test('negative control: separate output/request projections omit cross-channel ordering',()=>{
 const s={version:'flow-exploration-2-preview',baseline:'signal x=0 event received(id,ok,v) print("visible") request instrument(1) then received',candidate:'signal x=0 event received(id,ok,v) request instrument(1) then received print("visible")',prefix:[{until:0,inputs:[]}],suffix:[{until:1,inputs:[]}],axes:[{name:'idle',stage:0,choices:[{label:'idle',inputs:[]}]}],observe:['x'],requirements:[{id:'value',scope:'final',predicate:{op:'eq',left:{ref:'x'},right:{lit:0}}}],capabilities:{instrument:'number'},maxScenarios:1,maxWitnesses:1};
 const r=reproduceScenario(s,0);assert.deepEqual(r.baseline.projection,r.candidate.projection);assert.equal(r.comparison.status,'unchanged');
 // Both actions occur in one atomic commit. No within-transaction order is part of this profile.
 report.limitations.atomicCrossChannelOrder='not-observable-by-design';
});
test.after(()=>{console.log('FOUNDATION_RESULTS '+JSON.stringify(report));});
