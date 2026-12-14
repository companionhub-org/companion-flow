import {readFileSync,statSync} from 'node:fs';
import {MAX_BYTES} from '../exploration/engine.mjs';
import {minimize,encode,verifyDocument} from './minimize.mjs';
function load(file,limit){const st=statSync(file);if(!st.isFile()||st.size>limit)throw Error('E_FILE_SIZE');const b=readFileSync(file);if(b.length>limit)throw Error('E_FILE_SIZE');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));}
try{const [cmd,a,b,c,...rest]=process.argv.slice(2);if(rest.length)throw Error('E_USAGE');
 if(cmd==='run'&&a&&b&&!c){const s=load(a,1000000),r=load(b,10000);process.stdout.write(encode(s,r,minimize(s,r)));}
 else if(cmd==='verify'&&a&&b&&c){console.log(JSON.stringify(verifyDocument(load(a,MAX_BYTES),load(b,1000000),load(c,10000)),null,2));}
 else throw Error('Usage: node research/minimization/cli.mjs run SPEC REQUEST | verify DOCUMENT TRUSTED_SPEC TRUSTED_REQUEST');
}catch(e){console.error(JSON.stringify({status:'error',message:e instanceof Error?e.message:String(e)}));process.exitCode=1;}
