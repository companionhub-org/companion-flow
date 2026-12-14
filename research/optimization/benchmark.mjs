import {performance} from 'node:perf_hooks';import {isDeepStrictEqual as eq} from 'node:util';import {tradeoff,latency} from './fixtures.mjs';import {optimize,reference} from './optimize.mjs';
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)],results=[];
for(const [name,s,q] of [['tradeoff-4',...tradeoff()],['tradeoff-32',...tradeoff(32)],['latency',...latency()]]){
 for(let i=0;i<2;i++){optimize(s,q);reference(s,q);}
 const times={guided:[],exhaustive:[]};let r,a;
 for(let i=0;i<7;i++)for(const mode of i%2?['guided','exhaustive']:['exhaustive','guided']){const t=performance.now();const x=(mode==='guided'?optimize:reference)(s,q);times[mode].push(performance.now()-t);if(mode==='guided')r=x;else a=x;}
 if(!eq(r.frontier,a.frontier)||!eq(r.trials.map(t=>[t.outcome,t.values]),a.trials.map(t=>[t.outcome,t.values])))throw Error('mismatch');
 results.push({name,domain:r.summary.domainSize,attempted:r.summary.attempted,frontier:r.summary.frontierSize,baselineRuns:r.summary.baselineRuns,guidedRuns:r.summary.candidateRuns,exhaustiveRuns:a.summary.candidateRuns,times,medianGuidedMs:median(times.guided),medianExhaustiveMs:median(times.exhaustive),speedup:median(times.exhaustive)/median(times.guided)});
}
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,warmups:2,iterations:7,scope:'search only; excludes serialization and verification',results},null,2));
