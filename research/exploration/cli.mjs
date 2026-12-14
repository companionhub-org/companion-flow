import {readFileSync,statSync} from 'node:fs';
import {explore,exploreShared,encode,verifyDocument,reproduceScenario,MAX_BYTES} from './engine.mjs';
function load(file,limit){const stat=statSync(file);if(!stat.isFile()||stat.size>limit)throw Error('E_FILE_SIZE');const b=readFileSync(file);if(b.length>limit)throw Error('E_FILE_SIZE');return JSON.parse(b.toString('utf8'));}
try{const [cmd,a,b,...rest]=process.argv.slice(2);if(rest.length)throw Error('E_USAGE');if((cmd==='run'||cmd==='run-shared')&&a&&!b){const spec=load(a,1000000);const out=encode(spec,(cmd==='run-shared'?exploreShared:explore)(spec));process.stdout.write(out);}
else if(cmd==='reproduce'&&a&&b&&/^(0|[1-9][0-9]*)$/.test(b)){const result=reproduceScenario(load(a,1000000),Number(b));const out=JSON.stringify(result);if(Buffer.byteLength(out,'utf8')>MAX_BYTES)throw Error('E_EVIDENCE_SIZE');process.stdout.write(out);}
else if(cmd==='verify'&&a&&b){const spec=load(b,1000000);const doc=load(a,MAX_BYTES);console.log(JSON.stringify(verifyDocument(doc,spec),null,2));}
else throw Error('Usage: node research/exploration/cli.mjs run SPEC | run-shared SPEC | verify DOCUMENT TRUSTED_SPEC | reproduce SPEC INDEX');}
catch(e){console.error(JSON.stringify({status:'error',message:e instanceof Error?e.message:String(e)}));process.exitCode=1;}
