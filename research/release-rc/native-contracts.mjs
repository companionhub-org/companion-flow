// Follow-up: native Future Contracts over the same cases; no tuning to agreement.
import {analyze} from '../future/future.mjs';
import {tasks,scenarios,source,plan} from './tasks.mjs';
import {parse} from '../g2/dist/session.js';
const rows=[];
for(const t of tasks){const p=parse(t.source),observe=[...Object.keys(p.signals),...p.derives.map(d=>d.name)];for(const [i,sc] of scenarios.entries()){const stages=plan(t,sc);const spec={version:'flow-exploration-3-preview',baseline:source(t,false),candidate:source(t,true),prefix:[{until:0,inputs:[]}],suffix:[{until:4,inputs:[]}],axes:[{name:'inputs',stage:0,choices:[{label:'case',inputs:stages[0].inputs}]}],observe,requirements:[{id:'wellformed',scope:'final',predicate:{op:'eq',left:{lit:1},right:{lit:1}}}],maxScenarios:1,maxWitnesses:1};const r=analyze(spec,{rules:[],probes:[{id:'extend',stages:[stages[1]]}]}).rows[0];rows.push({task:t.id,scenario:i,historyComparison:r.historyComparison,probe:r.probes[0].status,cut:r.cut,status:r.status});}}
console.log(JSON.stringify({method:'native Future Contracts; identity predicate; no structural rule; nonclosed cuts may be inconclusive',rows},null,2));
