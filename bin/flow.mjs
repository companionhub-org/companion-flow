#!/usr/bin/env node
import {readFileSync, statSync} from 'node:fs';
import {parse} from '../dist/parser.js';
import {Runtime,replay,canonical} from '../dist/runtime.js';
const read=(file,max)=>{
  const st=statSync(file);if(!st.isFile()||st.size>max)throw Error('File exceeds input limit or is not a regular file');
  const text=readFileSync(file,'utf8');if(Buffer.byteLength(text)>max)throw Error('File exceeds input limit');return text;
};
const shape=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function script(file){
 const s=JSON.parse(read(file,1_000_000));canonical(s,1_000_000);
 if(!shape(s,['capabilities','actions'])||!s.capabilities||typeof s.capabilities!=='object'||Array.isArray(s.capabilities)||!Array.isArray(s.actions)||s.actions.length>1000)throw Error('Invalid host script');
 for(const a of s.actions){if(a?.kind==='runUntil'&&shape(a,['kind','horizon']))continue;if(a?.kind==='step'&&shape(a,['kind']))continue;if(a?.kind==='respond'&&shape(a,['kind','id','ok','value','at']))continue;if(a?.kind==='inject'&&shape(a,['kind','name','args','at']))continue;throw Error('Invalid host action');}
 return s;
}
try {
 const [file,...args]=process.argv.slice(2);
 if(!file||file==='--help'){console.log('Usage: flow FILE.flow [--until MILLISECONDS] [--host SCRIPT.json] [--trace] [--verify] [--jsonl]\n       flow --version\n       flow --help');process.exit(0);}
 if(file==='--version'&&args.length===0){console.log(JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version);process.exit(0);}
 let horizon,trace=false,verify=false,jsonl=false,host;
 for(let i=0;i<args.length;i++){
  if(args[i]==='--until'){if(horizon!==undefined)throw Error('Expected one horizon');const v=args[++i];if(!v||!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))throw Error('Invalid horizon');horizon=Number(v);}
  else if(args[i]==='--host'){if(host||!args[i+1])throw Error('Expected one host script');host=script(args[++i]);}
  else if(args[i]==='--jsonl')jsonl=true;else if(args[i]==='--trace')trace=true;else if(args[i]==='--verify')verify=true;else throw Error('Unknown option '+args[i]);
 }
 const p=parse(read(file,400_000));const r=new Runtime(p,{},host?.capabilities??{});
 // Initialization errors have no returned instance. Once one exists, even
 // a rejected driver action must not hide its already committed prefix.
 let driverFailed=false, driverError;
 try {
  for(const a of host?.actions??[]){
   if(r.state().lifecycle!=='ready')break;
   if(a.kind==='runUntil')r.runUntil(a.horizon);else if(a.kind==='step')r.step();else if(a.kind==='respond')r.respond(a.id,a.ok,a.value,a.at);else r.inject(a.name,a.args,a.at);
  }
  if(r.state().lifecycle==='ready'&&(!host||horizon!==undefined))r.runUntil(horizon??0);
 } catch(e) { driverFailed=true;driverError=e; }
 const t=r.trace();
 // Avoid util.inspect/console formatting of scalar values (e.g. FORCE_COLOR).
 const line=text=>process.stdout.write(text+'\n');
 for(const entry of t.records)for(const value of entry.outputs??[])line(jsonl?JSON.stringify({kind:'output',value}):String(value));
 if(trace)line(jsonl?`{"kind":"trace","trace":${canonical(t)}}`:canonical(t));
 if(verify){
  try{replay(p,t);console.error('Replay verified');}
  catch(e){if(driverFailed)console.error('Flow: '+driverError.message);throw e;}
 }
 if(driverFailed)throw driverError;
 if(r.state().lifecycle==='faulted')throw Error(t.records.at(-1).code);
}catch(e){console.error('Flow: '+e.message);process.exitCode=1;}
