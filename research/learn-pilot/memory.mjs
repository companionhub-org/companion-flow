import {cases} from './cases.mjs';
import * as flow from './flow.mjs';import * as ts from './ordinary.js';
import {shared,sharedOrdinary} from './pilot.mjs';
const f={ordinary:()=>cases.map(a=>ts.run(a,2)),ordinaryShared:()=>sharedOrdinary(2),flowFull:()=>cases.map(a=>flow.run(a,2)),flowShared:()=>shared(2)}[process.argv[2]];
if(!f)throw Error('unknown strategy');let count=0;for(let i=0;i<9;i++)count+=f().reduce((n,x)=>n+x.length,0);
console.log(JSON.stringify({strategy:process.argv[2],count,maxRSSKiB:process.resourceUsage().maxRSS}));
