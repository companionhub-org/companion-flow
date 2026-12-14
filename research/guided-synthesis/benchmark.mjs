import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';import {cases} from './fixtures.mjs';
import {guided,encode} from './guided.mjs';import {synthesize,encode as encodeRef} from '../synthesis/synthesis.mjs';
const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];const results=[];
for(const [name,s,q] of cases()){
 const r=synthesize(s,q),g=guided(s,q);assert.deepEqual(g.selected,r.evaluation.selected);
 const refCalls=r.evaluation.trials.reduce((n,t)=>n+(t.scenariosEvaluated??0),0);
 // The fixture cases do not contain partial thrown evaluations.
 assert.ok(r.evaluation.trials.every(t=>t.scenariosEvaluated!==undefined));
 const refs=[],guides=[];for(let j=0;j<2;j++){synthesize(s,q);guided(s,q);}
 for(let j=0;j<7;j++){
  for(const key of j%2?['guided','reference']:['reference','guided']){
   const t=performance.now();const actual=key==='reference'?synthesize(s,q):guided(s,q);const elapsed=performance.now()-t;
   assert.deepEqual(key==='reference'?actual.evaluation.selected:actual.selected,g.selected);
   (key==='reference'?refs:guides).push(elapsed);
  }
 }
 const a=median(refs),b=median(guides);results.push({name,domain:g.summary.domainSize,attempted:g.summary.attempted,selected:g.summary.selected,baselineRuns:g.summary.baselineRuns,referenceCandidateRuns:refCalls,guidedCandidateRuns:g.summary.candidateRuns,referenceTotalRuns:refCalls+g.summary.baselineRuns,guidedTotalRuns:g.summary.candidateRuns+g.summary.baselineRuns,learned:g.summary.learnedIndices,referenceMedianMs:a,guidedMedianMs:b,speedup:a/b,referenceSamplesMs:refs,guidedSamplesMs:guides,referenceEvidenceBytes:Buffer.byteLength(encodeRef(s,q,r)),guidedEvidenceBytes:Buffer.byteLength(encode(s,q,g))});
}
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,warmup:2,repetitions:7,measurement:'synthesis including result construction, excluding serialization and verification; alternating order',results},null,2));
