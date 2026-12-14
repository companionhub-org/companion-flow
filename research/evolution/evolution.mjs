// Trusted local, bounded, replay-verified evolution ledger. No live-state migration.
import {createHash, randomUUID} from 'node:crypto';
import {mkdirSync,readdirSync,openSync,closeSync,writeFileSync,fsyncSync,linkSync,unlinkSync,constants as C} from 'node:fs';
import {resolve,join} from 'node:path';
import {canonical} from '../g2/dist/session.js';
import {validateSpec,reproduceScenario} from '../exploration/engine.mjs';
import {validate as validateFuture,analyze as futureAnalyze} from '../future/future.mjs';
import {readBounded,MAX_BYTES} from '../checkpoint/checkpoint.mjs';
export const VERSION='flow-evolution-1-preview';
export const MAX_RECORDS=32;
const need=(v,msg)=>{if(!v)throw Error(msg);};
const keys=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const same=(a,b)=>canonical(a)===canonical(b);
const channels=['final','barriers','outputs','outputValues','requests'];
const idCheck=id=>{need(typeof id==='string'&&/^[0-9a-f]{64}$/.test(id),'E_EVOLUTION_ID');return id;};
function bytes(v){const b=Buffer.from(canonical(v,MAX_BYTES));need(b.length<=MAX_BYTES,'E_EVOLUTION_SIZE');return b;}
export const hash=v=>createHash('sha256').update(bytes(v)).digest('hex');
export function validatePolicy(input){
 canonical(input,400000);need(keys(input,['spec','preserve','future']),'E_EVOLUTION_POLICY');
 const {spec,total}=validateSpec(input.spec);
 need(!Object.hasOwn(spec,'candidate')&&total<=spec.maxScenarios&&spec.maxScenarios<=32,'E_EVOLUTION_DOMAIN');
 need(Array.isArray(input.preserve)&&input.preserve.length<=channels.length&&input.preserve.every(c=>channels.includes(c))&&new Set(input.preserve).size===input.preserve.length,'E_EVOLUTION_PRESERVE');
 const {request}=validateFuture({...spec,candidate:spec.baseline},input.future);
 return {spec,preserve:[...input.preserve],future:request};
}
const passing=r=>r.summary.status==='complete'&&r.summary.checks.every(c=>c.status==='pass');
function channel(r,k){return k==='final'?r.summary.final:k==='outputValues'?r.projection.outputs.map(o=>o.value):r.projection[k];}
function triggers(s,r){return s.requirements.filter(q=>q.scope==='response').map(q=>({id:q.id,occurrences:r.projection.outputs.filter(o=>o.value===q.trigger&&o.at>=q.from&&o.at<=q.through)}));}
/** The same fixed policy applies to every edge. All scenarios must complete and pass.
 * A caller may intentionally change unprotected channels; this is not equivalence. */
export function assess(input,before,after){
 const p=validatePolicy(input);need(typeof before==='string'&&typeof after==='string','E_EVOLUTION_SOURCE');
 const {spec:s,total}=validateSpec({...p.spec,baseline:before,candidate:after});
 const rows=[];for(let i=0;i<total;i++){
  const r=reproduceScenario(s,i),a=r.baseline,b=r.candidate;
  const differences=p.preserve.filter(k=>!same(channel(a,k),channel(b,k)));
  const triggerHistoryMatches=same(triggers(s,a),triggers(s,b));
  rows.push({index:i,baselinePass:passing(a),candidatePass:passing(b),preservationDifferences:differences,triggerHistoryMatches,comparison:r.comparison,baselineChecks:a.summary.checks.map(c=>({id:c.id,status:c.status})),candidateChecks:b.summary.checks.map(c=>({id:c.id,status:c.status}))});
 }
 const future=futureAnalyze(s,p.future);
 const accepted=rows.every(r=>r.baselinePass&&r.candidatePass&&r.preservationDifferences.length===0&&r.triggerHistoryMatches)&&future.summary.verdict==='all-pass-in-finite-domain';
 return {status:accepted?'accepted-in-finite-domain':'not-accepted',domainSize:total,rows,future:{summary:future.summary,rows:future.rows.map(r=>({index:r.index,status:r.status,checks:r.checks.map(c=>({id:c.id,status:c.status})),probes:r.probes.map(c=>({id:c.id,status:c.status,differences:c.differences??[]}))})),digest:hash(future)},globalCorrectnessEstablished:false};
}
function record(policy,index,previous,source,assessment){
 const body={version:VERSION,policyId:hash(policy),index,previous,source,assessment};return {...body,id:hash(body)};
}
function decode(data){
 let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));}catch{throw Error('E_EVOLUTION_FORMAT');}
 need(keys(r,['version','policyId','index','previous','source','assessment','id'])&&r.version===VERSION&&bytes(r).equals(data),'E_EVOLUTION_FORMAT');return r;
}
const slot=i=>`${String(i).padStart(4,'0')}.evolution.json`;
/** Immutable sequence slots, atomic no-clobber publication. Caller controls root
 * and ancestors. No authenticity or rollback protection without external pins. */
export class EvolutionStore{
 #root;#policy;
 constructor(root,policy){this.#policy=validatePolicy(policy);this.#root=resolve(root);mkdirSync(this.#root,{recursive:true,mode:0o700});}
 #publish(r){
  const data=bytes(r),tmp=join(this.#root,`.tmp-evolution-${randomUUID()}`),dest=join(this.#root,slot(r.index));
  const fd=openSync(tmp,'wx',0o600);
  try{try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
   try{linkSync(tmp,dest);}catch(e){if(e.code==='EEXIST')throw Error('E_EVOLUTION_STALE_HEAD');throw e;}
   // If syncing fails after link, the record may already have been published.
   const dir=openSync(this.#root,C.O_RDONLY|C.O_DIRECTORY);try{fsyncSync(dir);}finally{closeSync(dir);}
  }finally{unlinkSync(tmp);}
 }
 inspect(expectedHead){
  if(expectedHead!==undefined)idCheck(expectedHead);
  const files=readdirSync(this.#root).filter(n=>n.endsWith('.evolution.json')).sort();
  need(files.length<=MAX_RECORDS,'E_EVOLUTION_CAPACITY');const records=[];
  let before=this.#policy.spec.baseline,previous=null;
  for(const [i,file] of files.entries()){
   need(file===slot(i),'E_EVOLUTION_GAP');const r=decode(readBounded(join(this.#root,file)));
   need(r.index===i&&r.previous===previous&&r.policyId===hash(this.#policy)&&(i===0?r.source===before:r.source!==before),'E_EVOLUTION_CHAIN');
   const a=assess(this.#policy,before,r.source);
   need(a.status==='accepted-in-finite-domain'&&same(r,record(this.#policy,i,previous,r.source,a)),'E_EVOLUTION_EVIDENCE');
   records.push(r);previous=r.id;before=r.source;
  }
  if(expectedHead!==undefined)need(previous===expectedHead,'E_EVOLUTION_STALE_HEAD');
  return {policyId:hash(this.#policy),head:previous,records};
 }
 initialize(){
  need(this.inspect().records.length===0,'E_EVOLUTION_EXISTS');const source=this.#policy.spec.baseline;
  const assessment=assess(this.#policy,source,source);
  if(assessment.status!=='accepted-in-finite-domain')return {status:'not-accepted',assessment};
  const r=record(this.#policy,0,null,source,assessment);this.#publish(r);return {status:'committed',record:r};
 }
 propose(expectedHead,source){
  const h=this.inspect(idCheck(expectedHead));need(h.records.length>0,'E_EVOLUTION_EMPTY');need(h.records.length<MAX_RECORDS,'E_EVOLUTION_CAPACITY');
  const before=h.records.at(-1).source;need(source!==before,'E_EVOLUTION_NO_CHANGE');
  const assessment=assess(this.#policy,before,source);
  if(assessment.status!=='accepted-in-finite-domain')return {status:'not-accepted',assessment};
  const r=record(this.#policy,h.records.length,h.head,source,assessment);this.#publish(r);return {status:'committed',record:r};
 }
}
