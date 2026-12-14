import {BatchSession,parse,canonical,replayBatch,type BatchTrace,type Stage} from '../../g2/dist/session.js';
import type {Value,Limits,Capabilities} from '../../g2/dist/kernel.js';
export const VERSION='flow-worlds-1-preview'; // input specification schema
export const RESULT_VERSION='flow-worlds-result-2-preview';
export const DOCUMENT_VERSION='flow-worlds-document-2-preview';
export const MAX_EVIDENCE_BYTES=40_000_000;
export class ExperimentError extends Error {
  constructor(public readonly code:string,public readonly path:string,message:string){super(message);}
}
const fail=(code:string,path:string,message:string):never=>{throw new ExperimentError(code,path,message);};
const eq=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const own=(x:object,k:string)=>Object.hasOwn(x,k);
const obj=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
function fields(x:unknown, required:string[], optional:string[], path:string):Record<string,unknown>{
  if(!obj(x)||required.some(k=>!own(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return fail('E_SPEC',path,'Invalid object fields');return x;
}
const identifier=(x:unknown):x is string=>typeof x==='string'&&x.length<=128&&/^[A-Za-z_][A-Za-z_0-9]*$/.test(x);
const scalar=(x:unknown):x is Value=>x===null||typeof x==='boolean'||typeof x==='string'||(typeof x==='number'&&Number.isFinite(x));
export type WorldSpec={name:string; suffix:Stage[]};
export type Check={id:string;world:string;scope:'final'|'commits';field:'memory'|'derived';name:string;op:'eq'|'gte'|'lte';value:Value};
export type ExperimentSpec={version:typeof VERSION;source:string;prefix:Stage[];worlds:WorldSpec[];checks:Check[];limits?:Partial<Limits>;capabilities?:Capabilities};
export type CheckResult={id:string;world:string;status:'pass'|'fail'|'inconclusive';reason:string;observed:number;counterexample:null|{record:number|null;value:Value}};
export type WorldResult={name:string;trace:BatchTrace;checks:CheckResult[]};
export type ExperimentResult={version:typeof RESULT_VERSION;prefix:BatchTrace;worlds:WorldResult[];status:'pass'|'fail'|'inconclusive'};
const caps:Partial<Limits>={journal:256,historyChars:1_000_000,stateChars:100_000,recordChars:100_000,programChars:100_000,fuel:100_000};
function validate(spec:unknown):ExperimentSpec{
  try{canonical(spec,250_000);}catch{return fail('E_SPEC','$','Experiment must be bounded canonical JSON data');}
  const s=fields(spec,['version','source','prefix','worlds','checks'],['limits','capabilities'],'$');
  if(s.version!==VERSION||typeof s.source!=='string'||s.source.length>100_000||!Array.isArray(s.prefix)||s.prefix.length<1||!Array.isArray(s.worlds)||s.worlds.length<2||s.worlds.length>4||!Array.isArray(s.checks)||s.checks.length>32)return fail('E_SPEC','$','Expected 2–4 worlds, nonempty prefix and at most 32 checks');
  const names=new Set<string>();
  for(const [i,w] of s.worlds.entries()){
    const p=`worlds[${i}]`,o=fields(w,['name','suffix'],[],p);
    if(!identifier(o.name)||names.has(o.name)||!Array.isArray(o.suffix)||o.suffix.length<1)return fail('E_SPEC',p,'World needs a unique name and nonempty suffix');names.add(o.name);
  }
  const ids=new Set<string>();
  for(const [i,c] of s.checks.entries()){
    const p=`checks[${i}]`,o=fields(c,['id','world','scope','field','name','op','value'],[],p);
    if(!identifier(o.id)||ids.has(o.id)||typeof o.world!=='string'||!names.has(o.world)||!['final','commits'].includes(o.scope as string)||!['memory','derived'].includes(o.field as string)||!identifier(o.name)||!['eq','gte','lte'].includes(o.op as string)||!scalar(o.value)||(o.op!=='eq'&&typeof o.value!=='number'))return fail('E_SPEC',p,'Invalid check');ids.add(o.id);
  }
  if(own(s,'limits')){
    if(!obj(s.limits))return fail('E_SPEC','limits','Limits must be an object');
    for(const [k,v] of Object.entries(s.limits))if(own(caps,k)&& (typeof v!=='number'||v>(caps as Record<string,number>)[k]))return fail('E_SPEC',`limits.${k}`,'Exceeds Worlds preview ceiling');
  }
  if(own(s,'capabilities')&&!obj(s.capabilities))return fail('E_SPEC','capabilities','Capabilities must be an object');
  return structuredClone(spec) as ExperimentSpec;
}
export function finish(s:BatchSession,slice=64):BatchTrace{
  while(s.position().status==='paused')s.advance(slice);return s.trace();
}
/** A cut is a successfully completed, closed prefix plan; never a timestamp or UI cursor. */
export function forkAtBarrier(prefix:BatchTrace,suffix:Stage[]):BatchSession{
  let base:BatchSession;
  try{base=replayBatch(prefix);}catch{return fail('E_PREFIX','prefix','Prefix is not replay-consistent');}
  return extendLive(base,suffix);
}
/** Only the locally produced, live session is trusted. External data uses replayBatch. */
function extendLive(base:BatchSession,suffix:Stage[]):BatchSession{
  try{return base.forkAtBarrier(suffix);}catch(e){
    if(e instanceof Error&&e.message==='E_CUT')return fail('E_CUT','prefix','Only a successfully closed prefix can be extended');
    return fail('E_SUFFIX','suffix',e instanceof Error?e.message:'Invalid plan');
  }
}
function runCheck(c:Check,t:BatchTrace):CheckResult{
  const base={id:c.id,world:c.world};let observed=0;
  const samples=c.scope==='final'?[{record:null,state:t.finalState}]:t.records.flatMap((r,i)=>r.status==='commit'&&r.state?[{record:i,state:r.state}]:[]);
  // Final-state assertions refer only to completed scenarios; earlier observed violations are conclusive even if later execution aborts.
  if(c.scope==='final'&&t.position.status!=='complete')return {...base,status:'inconclusive',reason:'scenario-not-complete',observed,counterexample:null};
  for(const {record,state} of samples){
    if(!own(state[c.field],c.name))return {...base,status:'inconclusive',reason:'missing-observation',observed,counterexample:null};
    const value=state[c.field][c.name];observed++;
    const matches=c.op==='eq'?value===c.value:typeof value==='number'&&typeof c.value==='number'&&(c.op==='gte'?value>=c.value:value<=c.value);
    if(!matches)return {...base,status:'fail',reason:'observed-violation',observed,counterexample:{record,value}};
  }
  return {...base,status:t.position.status==='complete'&&observed>0?'pass':'inconclusive',reason:t.position.status==='complete'&&observed>0?'all-selected-observations-match':'incomplete-or-empty-observations',observed,counterexample:null};
}
/** Finite experiments, not symbolic execution or a proof over all possible inputs. */
export function runExperiment(input:unknown,slice=64):ExperimentResult{
  const spec=validate(input);
  if(!Number.isSafeInteger(slice)||slice<1||slice>10000)return fail('E_SLICE','slice','Invalid slice size');
  let p;
  try{p=parse(spec.source);}catch(e){return fail('E_PARSE','source',e instanceof Error?e.message:'Parser error');}
  const limits={...caps,...spec.limits};
  let initial:BatchSession;
  try{
    initial=new BatchSession(p,spec.prefix,limits,spec.capabilities??{});
    // Validate all full plans before running the shared prefix. Does not pre-admit future actions.
    for(const w of spec.worlds)new BatchSession(p,[...spec.prefix,...w.suffix],limits,spec.capabilities??{});
  }catch(e){return fail('E_INIT','prefix/worlds',e instanceof Error?e.message:'Invalid program or plan');}
  for(const c of spec.checks){const exists=c.field==='memory'?own(p.signals,c.name):p.derives.some(d=>d.name===c.name);if(!exists)return fail('E_CHECK',`checks.${c.id}`,'Unknown observed name');}
  const prefix=finish(initial,slice);
  if(prefix.position.status!=='complete')return {version:RESULT_VERSION,prefix,worlds:[],status:'inconclusive'};
  const worlds=spec.worlds.map(w=>{const trace=finish(extendLive(initial,w.suffix),slice);return {name:w.name,trace,checks:spec.checks.filter(c=>c.world===w.name).map(c=>runCheck(c,trace))};});
  const checks=worlds.flatMap(w=>w.checks);
  const status=checks.some(c=>c.status==='fail')?'fail':worlds.some(w=>w.trace.position.status!=='complete'||w.checks.length===0)||checks.some(c=>c.status==='inconclusive')?'inconclusive':'pass';
  return {version:RESULT_VERSION,prefix,worlds,status};
}
/** Exact record comparison is intentionally separate from finite observed contracts. */
export function compareWorlds(a:WorldResult,b:WorldResult){
  const x=a.trace,y=b.trace;let common=0;
  while(common<Math.min(x.records.length,y.records.length)&&eq(x.records[common],y.records[common]))common++;
  const values=(field:'memory'|'derived')=>Object.keys({...x.finalState[field],...y.finalState[field]}).sort().flatMap(name=>{
    const av=own(x.finalState[field],name)?x.finalState[field][name]:undefined,bv=own(y.finalState[field],name)?y.finalState[field][name]:undefined;
    return av===bv?[]:[{name,a:av===undefined?{missing:true}:{value:av},b:bv===undefined?{missing:true}:{value:bv}}];
  });
  return {a:a.name,b:b.name,commonRecords:common,firstDifferentRecord:common===x.records.length&&common===y.records.length?null:common,memory:values('memory'),derived:values('derived'),status:[x.position.status,y.position.status],diagnostic:[x.position.diagnostic,y.position.diagnostic],fuel:[x.finalState.fuel,y.finalState.fuel],queueEqual:eq(x.finalState.queue,y.finalState.queue),pendingEqual:eq(x.finalState.pending??[],y.finalState.pending??[]),outputsEqual:eq(x.records.flatMap(r=>r.outputs??[]),y.records.flatMap(r=>r.outputs??[])),actionsEqual:eq(x.actions,y.actions),finalStateEqual:eq(x.finalState,y.finalState)};
}
/** Re-run an experiment from an independently supplied spec and compare all evidence.
 * Compare traces individually to retain the G2 trace-envelope depth bound. */
export function verifyExperiment(spec:unknown,evidence:unknown):true{
  try{
    const actual=runExperiment(spec);
    const e=fields(evidence,['version','prefix','worlds','status'],[],'evidence');
    if(e.version!==actual.version||e.status!==actual.status||!eq(e.prefix,actual.prefix)||!Array.isArray(e.worlds)||e.worlds.length!==actual.worlds.length)throw Error('Experiment mismatch');
    for(const [i,w] of actual.worlds.entries()){
      const b=fields(e.worlds[i],['name','trace','checks'],[],`evidence.worlds[${i}]`);
      if(b.name!==w.name||!eq(b.trace,w.trace)||!eq(b.checks,w.checks))throw Error(`World mismatch: ${w.name}`);
    }
    return true;
  }catch(e){return fail('E_EVIDENCE','evidence',e instanceof Error?e.message:'Evidence mismatch');}
}

/** Plan completion is not termination or discharge of future obligations. */
export function coverage(t:BatchTrace){
  const queued=t.finalState.queue.length;
  const pending=t.finalState.pending??[];
  const awaitingResponse=pending.filter(p=>p.status==='pending').length;
  const awaitingDelivery=pending.filter(p=>p.status==='responded').length;
  const planComplete=t.position.status==='complete';
  return {requestedHorizon:t.plan.at(-1)!.until,closedFrontier:t.position.frontier,
    planComplete,queued,awaitingResponse,awaitingDelivery,
    quiescentAtHorizon:planComplete&&queued===0&&pending.length===0,
    status:t.position.status,diagnostic:t.position.diagnostic};
}
/** Presentation only; computed from the result, never an independent field of the envelope. */
export function summarize(r:ExperimentResult){
  return {version:r.version,status:r.status,scope:'selected-observations-only',
    prefix:coverage(r.prefix),commonPrefixRecords:r.prefix.records.length,
    worlds:r.worlds.map(w=>({name:w.name,coverage:coverage(w.trace),state:w.trace.finalState,checks:w.checks})),
    comparisons:r.worlds.slice(1).map(w=>compareWorlds(r.worlds[0],w))};
}
export type EvidenceDocument={version:typeof DOCUMENT_VERSION;spec:ExperimentSpec;evidence:ExperimentResult};
/** Both CLI and browser use the same compact UTF-8 transport contract. */
export function encodeDocument(spec:unknown,evidence:ExperimentResult,maxBytes=MAX_EVIDENCE_BYTES):string{
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>MAX_EVIDENCE_BYTES)return fail('E_EVIDENCE_SIZE','document','Invalid evidence byte limit');
  const document:EvidenceDocument={version:DOCUMENT_VERSION,spec:validate(spec),evidence};
  const text=JSON.stringify(document);
  if(new TextEncoder().encode(text).length>maxBytes)return fail('E_EVIDENCE_SIZE','document','Evidence exceeds transport byte limit');
  return text;
}
/** Reject unverified fields, including legacy summaries. An external spec pins the entire input. */
export function verifyDocument(document:unknown,expectedSpec?:unknown){
  try{
    const d=fields(document,['version','spec','evidence'],[],'document');
    if(d.version!==DOCUMENT_VERSION)throw Error('Unsupported document version; regenerate from a trusted specification');
    const spec=validate(d.spec);
    if(expectedSpec!==undefined&&!eq(spec,validate(expectedSpec)))throw Error('Embedded specification differs from expected specification');
    // verifyExperiment checks every evidence field and compares the full traces.
    verifyExperiment(spec,d.evidence);
    const result=d.evidence as ExperimentResult;
    encodeDocument(spec,result);
    return {status:'verified' as const,scope:'experiment-consistency' as const,
      independentSpec:expectedSpec!==undefined,summary:summarize(result)};
  }catch(e){return fail('E_EVIDENCE','document',e instanceof Error?e.message:'Evidence mismatch');}
}
