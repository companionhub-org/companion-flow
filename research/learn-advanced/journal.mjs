// Domain-specific comparator, not a second general-purpose runtime.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as eq} from 'node:util';
import {run} from './ordinary.js';
export const VERSION='learn-domain-journal-1';
const MAX=2_000_000;
const fail=()=>{throw Error('E_LEARN_JOURNAL');};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
export function validate(s,p){
 if(!exact(p,['threshold','timeout'])||![2,3].includes(p.threshold)||![4,6].includes(p.timeout))fail();
 if(!exact(s,['horizon','actions'])||!integer(s.horizon,1,32)||!Array.isArray(s.actions)||s.actions.length>128)fail();
 let prev=1;
 for(const a of s.actions){if(!a||!['A','B'].includes(a.track)||!['submit','grade','cancel'].includes(a.kind)||!integer(a.at,prev,s.horizon))fail();
 const keys=['at','track','kind',...(a.kind==='submit'?[]:['id']),...(a.kind==='grade'?['score']:[])];
 if(!exact(a,keys)||a.kind!=='submit'&&!integer(a.id,-1000,1000)||a.kind==='grade'&&!integer(a.score,-1000,1000))fail();prev=a.at;}
}
// Data from trusted local callers or JSON.parse only; bounded document size.
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const digest=b=>createHash('sha256').update(b).digest('hex');
export function encodeJournal(scenario,policy){validate(scenario,policy);const observations=run(scenario,policy);const bytes=Buffer.from(canonical({version:VERSION,scenario,policy,observations}));if(bytes.length>MAX)fail();return bytes;}
export function restoreJournal(bytes,pin){if(!Buffer.isBuffer(bytes)||bytes.length>MAX||typeof pin!=='string'||!/^[0-9a-f]{64}$/.test(pin)||digest(bytes)!==pin)fail();
 let d;try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail();}
 if(!exact(d,['version','scenario','policy','observations'])||d.version!==VERSION)fail();validate(d.scenario,d.policy);
 if(!encodeJournal(d.scenario,d.policy).equals(bytes))fail();return {scenario:d.scenario,policy:d.policy,observations:d.observations};}
export function forkJournal(parent,suffix){const start=parent.scenario.horizon;const scenario={horizon:suffix.horizon,actions:[...parent.scenario.actions,...suffix.actions]};validate(scenario,parent.policy);
 if(suffix.horizon<=start||suffix.actions.some(a=>a.at<=start))fail();
 const observations=[...parent.observations,...run(suffix,parent.policy,'normal',start,parent.observations.at(-1).state)];
 if(!eq(observations,run(scenario,parent.policy)))fail();return {scenario,policy:parent.policy,observations};}
