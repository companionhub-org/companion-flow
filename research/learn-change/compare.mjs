import {isDeepStrictEqual as eq} from 'node:util';
import {createHash} from 'node:crypto';
import {BatchSession,parse,canonical} from '../g2/dist/session.js';
import {assess} from '../evolution/evolution.mjs';
import {run} from './ordinary.js';
import {cases,cut,probe,extraProbe,extraCases,original,candidates,policy,request,source,stage,version} from './contract.mjs';
export const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
export function flowRun(c,inputs,extension=[]){const s=new BatchSession(parse(source(c)),[stage(cut,inputs),...(extension.length?[stage(14,extension)]:[])]);while(s.position().status==='paused')s.advance(128);const t=s.trace();if(t.position.status!=='complete')throw Error('incomplete');return {state:t.finalState.memory,outputs:t.records.flatMap(r=>(r.outputs??[]).map(value=>({at:r.state.time[0],value}))),queued:t.finalState.queue.length};}
export function tsRun(c,inputs,extension=[]){const t=run(c,[...inputs,...extension],extension.length?14:cut);return {state:t.state,outputs:t.outputs,queued:t.queued};}
function timely(outputs,k){const fifo=[];for(const o of outputs){if(o.value==='request'+k)fifo.push(o.at);if(o.value==='done'+k){if(!fifo.length||o.at-fifo.shift()>3)return false;}}return !fifo.length;}
export function tsAssess(c){const rows=cases.map((inputs,index)=>{const a=run(original,inputs,cut),b=run(c,inputs,cut),ap=tsRun(original,inputs,probe),bp=tsRun(c,inputs,probe);const checks={nonnegative:b.samples.every(s=>Object.values(s).every(v=>v>=0)),drained:b.queued===0,responseA:timely(b.outputs,'A'),responseB:timely(b.outputs,'B'),final:eq(a.state,b.state),outputValues:eq(a.outputs.map(o=>o.value),b.outputs.map(o=>o.value)),probe:eq(ap.outputs.filter(o=>o.at>cut),bp.outputs.filter(o=>o.at>cut))&&eq(ap.state,bp.state)&&bp.queued===0};return {index,checks,pass:Object.values(checks).every(Boolean),score:b.outputs.at(-1)?.at??null};});return {accepted:rows.every(r=>r.pass),rows,score:Math.max(...rows.map(r=>r.score))};}
export function tsSearch(){const rows=candidates.map(config=>({config,...tsAssess(config)}));const best=Math.min(...rows.filter(r=>r.accepted).map(r=>r.score));return {rows,frontier:rows.filter(r=>r.accepted&&r.score===best).map(r=>r.config)};}
// A reproducible application-level decision document, not an atomic TS repository.
export function decision(config){const result=tsSearch();if(!result.frontier.some(c=>eq(c,config)))throw Error('not preferred');const body={version,policyId:hash(policy),parent:hash(original),requestId:hash(request),result,selected:config};return {...body,id:hash(body)};}
export function verifyDecision(doc,expectedId){if(doc.id!==expectedId||!eq(doc,decision(doc.selected)))throw Error('bad decision');return true;}
// Broader independent-of-runtime observation checks (same author). Audit must report completed count for its own track.
export function auditCheck(run,c,inputs){const o=run(c,inputs,extraProbe);const expected=inputs.filter(i=>i.name==='submitB').length;return o.outputs.at(-1)?.value===expected;}
export function negativeControls(){return ['wrongAuditA','wrongAuditB'].map(key=>{const c={...original,[key]:true};return {key,flowAccepted:assess(policy,source(original),source(c)).status==='accepted-in-finite-domain',tsAccepted:tsAssess(c).accepted,flowExtraFailures:extraCases.filter(i=>!auditCheck(flowRun,c,i)).length,tsExtraFailures:extraCases.filter(i=>!auditCheck(tsRun,c,i)).length};});}
