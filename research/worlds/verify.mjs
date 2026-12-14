import {readFileSync,statSync} from 'node:fs';
import {verifyDocument,MAX_EVIDENCE_BYTES} from './dist/worlds.js';
function read(file,max){if(statSync(file).size>max)throw Error('File too large');const b=readFileSync(file);if(b.length>max)throw Error('File too large');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));}
try{
  const file=process.argv[2];if(!file)throw Error('Usage: node research/worlds/verify.mjs evidence.json [independent-spec.json]');
  const doc=read(file,MAX_EVIDENCE_BYTES),spec=process.argv[3]?read(process.argv[3],1_000_000):undefined;
  const verified=verifyDocument(doc,spec);
  console.log(JSON.stringify(verified));
}catch(e){console.error(JSON.stringify({status:'error',code:e.code??'E_EVIDENCE',path:e.path??null,message:e.message}));process.exitCode=1;}
