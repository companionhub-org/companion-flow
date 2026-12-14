// A separate expected spec is mandatory. Caller must get it from a trusted source.
import {readFileSync,statSync} from 'node:fs';
import {verifyDocument,MAX_EVIDENCE_BYTES} from '../worlds/dist/worlds.js';
function read(file,cap){if(statSync(file).size>cap)throw Error('Input too large');const b=readFileSync(file);if(b.length>cap)throw Error('Input too large');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));}
try{if(process.argv.length!==4)throw Error('Usage: verify-bound.mjs evidence.json trusted-spec.json');const d=read(process.argv[2],MAX_EVIDENCE_BYTES),s=read(process.argv[3],1_000_000);const v=verifyDocument(d,s);console.log(JSON.stringify({...v,specificationBinding:'matches-caller-supplied-spec',authenticity:'not-checked'}));}catch(e){console.error(JSON.stringify({status:'error',code:e.code??'E_EVIDENCE',diagnostic:e.message}));process.exitCode=1;}
