import {readFileSync,statSync} from 'node:fs';
import {sites} from './ast.mjs';
import {change,encode,verify} from './change.mjs';
import {MAX_BYTES} from '../exploration/engine.mjs';
function read(f,max){const st=statSync(f);if(!st.isFile()||st.size>max)throw Error('E_FILE_SIZE');const b=readFileSync(f);if(b.length>max)throw Error('E_FILE_SIZE');return new TextDecoder('utf-8',{fatal:true}).decode(b);}
const json=(f,max=1000000)=>JSON.parse(read(f,max));
try{const [cmd,...args]=process.argv.slice(2);if(cmd==='sites'&&args.length===1)console.log(JSON.stringify(sites(read(args[0],400000)),null,2));else if(cmd==='run'&&args.length===2){const [s,q]=args.map(x=>json(x));process.stdout.write(encode(s,q,change(s,q)));}else if(cmd==='verify'&&args.length===3)console.log(JSON.stringify(verify(json(args[0],MAX_BYTES),json(args[1]),json(args[2])),null,2));else throw Error('Usage: sites SOURCE | run SPEC REQUEST | verify DOCUMENT TRUSTED_SPEC TRUSTED_REQUEST');}catch(e){console.error(JSON.stringify({status:'error',message:e.message}));process.exitCode=1;}
