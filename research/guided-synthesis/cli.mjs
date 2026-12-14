import {readFileSync,statSync} from 'node:fs';
import {guided as synthesize,encode,verify} from './guided.mjs';
import {prepare} from '../synthesis/synthesis.mjs';
import {MAX_BYTES} from '../exploration/engine.mjs';
function read(f,max=1000000){const st=statSync(f);if(!st.isFile()||st.size>max)throw Error('E_FILE_SIZE');const b=readFileSync(f);if(b.length>max)throw Error('E_FILE_SIZE');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));}
try{const [cmd,...args]=process.argv.slice(2);if(cmd==='plan'&&args.length===2){const p=prepare(...args.map(x=>read(x)));console.log(JSON.stringify({grammarSize:p.grammarSize,originalExcluded:p.originalExcluded,alternatives:p.changeRequest.alternatives},null,2));}else if(cmd==='run'&&args.length===2){const [s,q]=args.map(x=>read(x));process.stdout.write(encode(s,q,synthesize(s,q)));}else if(cmd==='verify'&&args.length===3){console.log(JSON.stringify(verify(read(args[0],MAX_BYTES),read(args[1]),read(args[2])),null,2));}else throw Error('Usage: plan SPEC REQUEST | run SPEC REQUEST | verify DOCUMENT TRUSTED_SPEC TRUSTED_REQUEST');}catch(e){console.error(JSON.stringify({status:'error',message:e.message}));process.exitCode=1;}
