// v2 ledger: each non-genesis record atomically binds a full search document and selection.
// Trusted local repository. Neither proof of unbounded correctness nor authenticity.
import {randomUUID} from 'node:crypto';
import {mkdirSync,readdirSync,openSync,closeSync,writeFileSync,fsyncSync,linkSync,unlinkSync,constants as C} from 'node:fs';
import {resolve,join} from 'node:path';
import {canonical} from '../g2/dist/session.js';
import {assess,hash,validatePolicy,MAX_RECORDS} from '../evolution/evolution.mjs';
import {search,VERSION as SEARCH_VERSION} from '../evolution-search/search.mjs';
import {readBounded,MAX_BYTES} from '../checkpoint/checkpoint.mjs';
export const VERSION='flow-evolution-evidence-2-preview';
export const MAX_LEDGER_BYTES=80_000_000;
const need=(v,c)=>{if(!v)throw Error(c);};
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
function bytes(v){const b=Buffer.from(canonical(v,MAX_BYTES));need(b.length<=MAX_BYTES,'E_EVPROOF_SIZE');return b;}
const same=(a,b)=>bytes(a).equals(bytes(b));
const idCheck=id=>{need(typeof id==='string'&&/^[0-9a-f]{64}$/.test(id),'E_EVPROOF_ID');return id;};
const slot=i=>`${String(i).padStart(4,'0')}.evolution.json`;
function makeRecord(policy,index,previous,source,assessment,decision){
 const body={version:VERSION,policyId:hash(policy),index,previous,source,assessment,decision};
 return {...body,id:hash(body)};
}
function decode(data){
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));}catch{throw Error('E_EVPROOF_FORMAT');}
 need(keys(r,['version','policyId','index','previous','source','assessment','decision','id'])&&r.version===VERSION&&bytes(r).equals(data),'E_EVPROOF_FORMAT');return r;
}
// Historical verification must use the record's parent, not the current HEAD.
// The expected request is supplied by the caller at publication; during historical
// inspection it is the recorded request, authenticated only by an external pin.
function verifyDecision(policy,before,parent,request,decision){
 need(keys(decision,['document','selectedId']),'E_EVPROOF_DECISION');
 const {document,selectedId}=decision;
 bytes(document);
 need(keys(document,['version','policyId','parent','request','result'])&&document.version===SEARCH_VERSION&&document.policyId===hash(policy)&&document.parent===parent&&same(document.request,request),'E_EVPROOF_BINDING');
 const fresh={version:SEARCH_VERSION,policyId:hash(policy),parent,request:structuredClone(request),result:search(policy,before,request)};
 need(same(document,fresh),'E_EVPROOF_SEARCH');
 need(fresh.result.summary.frontierEstablishedInPool,'E_EVPROOF_INCOMPLETE');
 const selected=fresh.result.frontier.find(x=>x.id===selectedId);
 need(Number.isSafeInteger(selectedId)&&selectedId>0&&selected&&selected.source!==before,'E_EVPROOF_SELECTION');
 return selected.source;
}
export class EvidenceEvolutionStore{
 #root;#policy;
 constructor(root,policy){this.#policy=validatePolicy(policy);this.#root=resolve(root);mkdirSync(this.#root,{recursive:true,mode:0o700});}
 #publish(r,used){
  const data=bytes(r);need(used+data.length<=MAX_LEDGER_BYTES,'E_EVPROOF_CAPACITY');
  const tmp=join(this.#root,`.tmp-evproof-${randomUUID()}`),dest=join(this.#root,slot(r.index));
  const fd=openSync(tmp,'wx',0o600);
  try{try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
   try{linkSync(tmp,dest);}catch(e){if(e.code==='EEXIST')throw Error('E_EVPROOF_STALE_HEAD');throw e;}
   // A failure after link can mean publication occurred: inspect before retrying.
   const dir=openSync(this.#root,C.O_RDONLY|C.O_DIRECTORY);try{fsyncSync(dir);}finally{closeSync(dir);}
  }finally{unlinkSync(tmp);}
 }
 inspect(expectedHead){
  if(expectedHead!==undefined)idCheck(expectedHead);
  const files=readdirSync(this.#root).filter(n=>n.endsWith('.evolution.json')).sort();
  need(files.length<=MAX_RECORDS,'E_EVPROOF_CAPACITY');
  const records=[];let before=this.#policy.spec.baseline,previous=null,storedBytes=0;
  for(const [i,file] of files.entries()){
   need(file===slot(i),'E_EVPROOF_GAP');const data=readBounded(join(this.#root,file));storedBytes+=data.length;need(storedBytes<=MAX_LEDGER_BYTES,'E_EVPROOF_CAPACITY');const r=decode(data);
   need(r.index===i&&r.previous===previous&&r.policyId===hash(this.#policy),'E_EVPROOF_CHAIN');
   if(i===0)need(r.decision===null&&r.source===before,'E_EVPROOF_GENESIS');
   else {need(r.decision!==null&&r.source===verifyDecision(this.#policy,before,previous,r.decision?.document?.request,r.decision),'E_EVPROOF_SOURCE');}
   const a=assess(this.#policy,before,r.source);
   need(a.status==='accepted-in-finite-domain'&&same(r,makeRecord(this.#policy,i,previous,r.source,a,r.decision)),'E_EVPROOF_RECORD');
   records.push(r);previous=r.id;before=r.source;
  }
  if(expectedHead!==undefined)need(previous===expectedHead,'E_EVPROOF_STALE_HEAD');
  return {policyId:hash(this.#policy),head:previous,records,storedBytes};
 }
 initialize(){
  need(this.inspect().records.length===0,'E_EVPROOF_EXISTS');const source=this.#policy.spec.baseline,a=assess(this.#policy,source,source);
  if(a.status!=='accepted-in-finite-domain')return {status:'not-accepted',assessment:a};
  const r=makeRecord(this.#policy,0,null,source,a,null);this.#publish(r,0);return {status:'committed',record:r};
 }
 // No raw-source propose method. Every successor requires explicit search selection.
 commit(expectedHead,request,document,selectedId){
  const h=this.inspect(idCheck(expectedHead));need(h.records.length>0,'E_EVPROOF_EMPTY');need(h.records.length<MAX_RECORDS,'E_EVPROOF_CAPACITY');
  const before=h.records.at(-1).source;const decision={document:structuredClone(document),selectedId};
  const source=verifyDecision(this.#policy,before,h.head,request,decision);
  const a=assess(this.#policy,before,source);need(a.status==='accepted-in-finite-domain','E_EVPROOF_POLICY');
  const r=makeRecord(this.#policy,h.records.length,h.head,source,a,decision);this.#publish(r,h.storedBytes);return {status:'committed',record:r};
 }
}
