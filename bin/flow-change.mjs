#!/usr/bin/env node
import {readFileSync,statSync} from 'node:fs';
import {audit,verify} from '../research/change-audit/audit.mjs';
const read=(p,max)=>{if(statSync(p).size>max)throw Error('File size limit');return JSON.parse(readFileSync(p,'utf8'));};
try{const [op,spec,report]=process.argv.slice(2);if(!op||op==='--help'){console.log('Usage: node bin/flow-change.mjs audit SPEC.json > report.json\n       node bin/flow-change.mjs verify SPEC.json REPORT.json\nLocal trusted files only. No automatic writes. Exit 0: preserved/verified, 1: invalid input, 2: differences or unknown.');}else if(op==='audit'&&spec&&!report){const r=audit(read(spec,1000000));console.log(JSON.stringify(r.report,null,2));if(r.report.verdict!=='preserved-in-declared-cases')process.exitCode=2;}else if(op==='verify'&&spec&&report){console.log(JSON.stringify(verify(read(spec,1000000),read(report,32000000))));}else throw Error('Invalid arguments');}catch(e){console.error(e.message);process.exitCode=1;}
