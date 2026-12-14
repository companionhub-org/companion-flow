import {timer,timerRequest} from '../future/fixtures.mjs';
const stage=(until,inputs=[])=>({until,inputs});
export const source=k=>`signal x=0 event go(n) on go(n){x=n*${k} print("done")}`;
export const policy={spec:{...timer,baseline:source(1),axes:[{name:'work',stage:0,choices:[0,1,2,3].map(n=>({label:`n${n}`,inputs:[{kind:'inject',name:'go',args:[n],at:1}]}))}],requirements:[{id:'nonnegative',scope:'commits',predicate:{op:'gte',left:{ref:'x'},right:{lit:0}}}],maxScenarios:4},preserve:['outputs','requests'],future:{rules:['queue','effects','obligations','candidate-drained'],probes:[]}};
delete policy.spec.candidate;
export const hidden=source(2).replace('print("done")','print("done") after 20 ms {x=0}');
export const probePolicy={...structuredClone(policy),future:{rules:['queue','effects','obligations'],probes:[{id:'late',stages:[stage(25)]}]}};
export const servicePolicy={...structuredClone(policy),spec:{...structuredClone(policy.spec),baseline:'signal x=0 event go(n) on go(n){x=n print("request") after 1 ms {print("response")}}',requirements:[{id:'timely',scope:'response',from:0,through:4,within:2,trigger:'request',response:'response'}]},preserve:[]};
