import {cases,policies} from './cases.mjs';import * as f from './flow.mjs';import * as ts from './ordinary.js';import * as j from './journal.mjs';import {encodeCheckpoint,restoreCheckpoint} from '../checkpoint/checkpoint.mjs';
const mode=process.argv[2],p=policies[0];let result;
if(mode==='ts')result=cases.map(c=>ts.run(c,p));else if(mode==='flow')result=cases.map(c=>f.run(c,p));else if(mode==='tsJournal')result=cases.map(c=>{const b=j.encodeJournal(c,p);return j.restoreJournal(b,j.digest(b)).observations;});else if(mode==='flowJournal')result=cases.map(c=>{const b=encodeCheckpoint(f.session(c,p));return f.project(restoreCheckpoint(b,j.digest(b)).session);});else throw Error(mode);
console.log(JSON.stringify({mode,cases:result.length,peakRSSKiB:process.resourceUsage().maxRSS}));
