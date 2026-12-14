// Fixed before running the comparison. Synthetic notification subsystem, not a learning efficacy model.
export const version='learn-notification-change-1';
export const stage=(until,inputs=[])=>({until,inputs});
export const input=(name,at)=>({kind:'inject',name,args:[],at});
export const cut=12, probe=[input('auditA',13)], extraProbe=[input('auditB',13)];
export const cases=[
 [input('submitA',1)], [input('submitB',1)],
 [input('submitA',1),input('submitB',1)], [input('submitB',1),input('submitA',1)],
 [input('submitA',1),input('submitB',6)], [input('submitB',1),input('submitA',6)],
 [input('submitA',1),input('submitA',2)], [input('submitB',1),input('submitB',2)]
];
export const extraCases=[[],[input('submitA',1),input('submitB',2)],[input('submitB',1),input('submitA',2)], [input('submitA',1),input('submitB',1),input('submitA',2),input('submitB',2)], [input('submitB',3),input('submitB',3)], [input('submitA',8),input('submitB',8)]];
export const original={a:2,b:2,wrongAuditA:false,wrongAuditB:false};
export const candidates=Array.from({length:9},(_,i)=>({...original,a:1+Math.floor(i/3),b:1+i%3}));
export function source(c){return `signal pendingA=0 signal pendingB=0 signal doneA=0 signal doneB=0
 event submitA() event submitB() event auditA() event auditB()
 on submitA(){pendingA=pendingA+1 print("requestA") after ${c.a} ms {pendingA=pendingA-1 doneA=doneA+1 print("doneA")}}
 on submitB(){pendingB=pendingB+1 print("requestB") after ${c.b} ms {pendingB=pendingB-1 doneB=doneB+1 print("doneB")}}
 on auditA(){print(${c.wrongAuditA?'doneB':'doneA'})} on auditB(){print(${c.wrongAuditB?'doneA':'doneB'})}`;}
const nonnegative=name=>({op:'gte',left:{ref:name},right:{lit:0}});
export const policy={spec:{version:'flow-exploration-3-preview',baseline:source(original),prefix:[stage(0)],suffix:[stage(cut)],axes:[{name:'arrival',stage:0,choices:cases.map((inputs,i)=>({label:'case'+i,inputs}))}],observe:['pendingA','pendingB','doneA','doneB'],requirements:[{id:'nonnegative',scope:'always_state',from:0,through:cut,predicate:{all:['pendingA','pendingB','doneA','doneB'].map(nonnegative)}},{id:'drained',scope:'final',predicate:{quiescent:true}},...['A','B'].map(k=>({id:'response'+k,scope:'response',from:0,through:8,within:3,trigger:'request'+k,response:'done'+k}))],maxScenarios:cases.length,maxWitnesses:1},preserve:['final','outputValues'],future:{rules:['queue','effects','obligations','candidate-drained'],probes:[{id:'auditA',stages:[stage(14,probe)]}]}};
export const request={sites:['a','b'].map((k,i)=>({target:{kind:'duration',path:['handlers',i,'body',2,'after'],expected:2},grammar:{kind:'duration',min:1,max:3},maxAlternatives:8})),maxCandidates:16,objectives:[{id:'last',direction:'min',aggregate:'max',metric:{kind:'lastOutputTime'}}]};
