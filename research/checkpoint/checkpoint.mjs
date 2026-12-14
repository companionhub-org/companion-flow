// Portable, replay-verified checkpoints for the G2 fixed-plan runtime.
// No deserialization of private runtime fields. Trusted local repository only.
import {createHash, randomUUID} from 'node:crypto';
import {constants as C, openSync, closeSync, readSync, fstatSync, writeFileSync,
  fsyncSync, mkdirSync, linkSync, unlinkSync, rmdirSync, lstatSync, opendirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {BatchSession, canonical, replayBatch} from '../g2/dist/session.js';

export const VERSION='flow-checkpoint-1-preview';
export const MAX_BYTES=40_000_000;
// Fixed repository-wide logical quotas, not filesystem block accounting.
export const MAX_STORE_BYTES=160_000_000;
export const MAX_STORE_OBJECTS=256;
const MAX_SCAN_ENTRIES=1024;
const MANAGED=/^(?:[a-f0-9]{64}\.checkpoint\.json|\.tmp-[a-f0-9-]{36})$/;
const WAIT=new Int32Array(new SharedArrayBuffer(4));
const error=code=>new Error(code);
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
function idCheck(id){if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw error('E_CHECKPOINT_ID');return id;}
function bytesCheck(bytes){if(!Buffer.isBuffer(bytes))throw error('E_CHECKPOINT_FORMAT');if(bytes.length>MAX_BYTES)throw error('E_CHECKPOINT_SIZE');}
export function digest(bytes){bytesCheck(bytes);return createHash('sha256').update(bytes).digest('hex');}
function encodeTrace(trace){
  // Canonicalize trace independently, preserving the existing trace depth cap.
  const text=`{"version":"${VERSION}","trace":${canonical(trace,MAX_BYTES)}}`;
  if(Buffer.byteLength(text,'utf8')>MAX_BYTES)throw error('E_CHECKPOINT_SIZE');
  return Buffer.from(text,'utf8');
}
export function encodeCheckpoint(session){
  if(!(session instanceof BatchSession))throw error('E_CHECKPOINT_SESSION');
  return encodeTrace(session.trace());
}
export function restoreCheckpoint(bytes,expectedId){
  bytesCheck(bytes);
  const id=digest(bytes);
  if(expectedId!==undefined&&idCheck(expectedId)!==id)throw error('E_CHECKPOINT_DIGEST');
  let doc;
  try{doc=JSON.parse(decoder.decode(bytes));}catch{throw error('E_CHECKPOINT_FORMAT');}
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||Object.keys(doc).length!==2||!Object.hasOwn(doc,'trace')||doc.version!==VERSION)throw error('E_CHECKPOINT_FORMAT');
  // Reject duplicate keys, noncanonical numbers, whitespace, and extra fields.
  if(!encodeTrace(doc.trace).equals(bytes))throw error('E_CHECKPOINT_CANONICAL');
  const session=replayBatch(doc.trace); // validates plan, budgets, and all archived observations
  return {id,session};
}
/** A bounded regular-file read; reject symlinks and special files at the final path. */
export function readBounded(path){
  const fd=openSync(path,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  try{
    const s=fstatSync(fd);
    if(!s.isFile())throw error('E_CHECKPOINT_FILE');
    if(s.size>MAX_BYTES)throw error('E_CHECKPOINT_SIZE');
    const buf=Buffer.alloc(s.size);let pos=0;
    while(pos<buf.length){const n=readSync(fd,buf,pos,buf.length-pos,null);if(n===0)throw error('E_CHECKPOINT_FILE');pos+=n;}
    if(readSync(fd,Buffer.alloc(1),0,1,null)!==0)throw error('E_CHECKPOINT_FILE');
    return buf;
  }finally{closeSync(fd);}
}
// Cooperative writers in all new CLI and Studio processes share this lock.
// Never steal a stale lock: after a crash, an operator must check all writers
// have stopped before removing the empty lock directory.
function withWriteLock(root,fn){
  const lock=join(root,'.checkpoint-write-lock');
  const deadline=process.hrtime.bigint()+5_000_000_000n;
  for(;;){try{mkdirSync(lock,{mode:0o700});break;}catch(e){
    if(e.code!=='EEXIST')throw e;
    if(process.hrtime.bigint()>=deadline)throw error('E_CHECKPOINT_STORE_BUSY');
    Atomics.wait(WAIT,0,0,10);
  }}
  try{return fn();}finally{rmdirSync(lock);}
}
function checkQuota(root,bytes){
  const d=opendirSync(root);let count=0,total=0,entries=0;
  try{for(let e;(e=d.readSync())!==null;){
    if(++entries>MAX_SCAN_ENTRIES)throw error('E_CHECKPOINT_STORE_SCAN');
    if(!MANAGED.test(e.name))continue;
    const stat=lstatSync(join(root,e.name));
    if(!stat.isFile())throw error('E_CHECKPOINT_FILE');
    count++;total+=stat.size;
    if(count>=MAX_STORE_OBJECTS||total>MAX_STORE_BYTES-bytes)throw error('E_CHECKPOINT_STORE_QUOTA');
  }}finally{d.closeSync();}
}
function syncDir(path){const fd=openSync(path,C.O_RDONLY|C.O_DIRECTORY);try{fsyncSync(fd);}finally{closeSync(fd);}}
/** Content-addressed repository. Publication by hard link is atomic and no-clobber.
 * Root and its ancestors must be controlled by the caller. Not a hostile filesystem sandbox.
 * File/dir fsync is requested; no claim of crash/power-loss certification.
 */
export class CheckpointStore {
  #root;
  constructor(root){this.#root=resolve(root);mkdirSync(this.#root,{recursive:true,mode:0o700});}
  #path(id){return join(this.#root,`${idCheck(id)}.checkpoint.json`);}
  save(session){return this.import(encodeCheckpoint(session));}
  import(bytes,expectedId){
    // Copy caller bytes before checking and writing. No mutable alias to caller data.
    bytesCheck(bytes);const data=Buffer.from(bytes);
    const {id}=restoreCheckpoint(data,expectedId);
    const dest=this.#path(id);
    return withWriteLock(this.#root,()=>{
      // Idempotent writes do not consume quota. Check the actual bytes, never
      // overwrite an existing or damaged object, including at capacity.
      try{if(!readBounded(dest).equals(data))throw error('E_CHECKPOINT_CONFLICT');return id;}
      catch(e){if(e.code!=='ENOENT')throw e;}
      checkQuota(this.#root,data.length);
      const tmp=join(this.#root,`.tmp-${randomUUID()}`);
      const fd=openSync(tmp,'wx',0o600);
      try{
        try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
        try{linkSync(tmp,dest);}catch(e){if(e.code!=='EEXIST')throw e;if(!readBounded(dest).equals(data))throw error('E_CHECKPOINT_CONFLICT');}
        // Sync after publication. If this throws, destination may already exist.
        syncDir(this.#root);
      }finally{unlinkSync(tmp);}
      return id;
    });
  }
  load(id){return restoreCheckpoint(readBounded(this.#path(id)),id).session;}
  export(id){const bytes=readBounded(this.#path(id));restoreCheckpoint(bytes,id);return bytes;}
}
