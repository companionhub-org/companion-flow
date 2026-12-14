// Each CLI invocation is a separate Node process; output is reproducible.
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {policy,source,hidden} from './fixtures.mjs';
const cli=fileURLToPath(new URL('./cli.mjs',import.meta.url));
const root=mkdtempSync(join(tmpdir(),'flow-evolution-demo-'));
try{
 const store=join(root,'ledger'),pin=join(root,'policy.json');writeFileSync(pin,JSON.stringify(policy));
 function run(cmd,args=[],exit=0){const r=spawnSync(process.execPath,[cli,cmd,store,pin,...args],{encoding:'utf8',maxBuffer:40_000_000});if(r.status!==exit)throw Error(r.stderr||`unexpected exit ${r.status}`);return JSON.parse(r.stdout);}
 function propose(head,code,exit=0){const path=join(root,'candidate.flow');writeFileSync(path,code);return run('propose',[head,path],exit);}
 const g=run('init').record;
 const a=propose(g.id,source(2)).record;
 const rejected=propose(a.id,hidden.replace('n*2','n*3'),2);
 const negative=propose(a.id,source(-1),2);
 const output=propose(a.id,source(3).replace('"done"','"changed"'),2);
 const b=propose(a.id,source(3)).record;
 const verified=run('inspect',[b.id]);
 const result={version:'flow-evolution-demo-1',policyId:verified.policyId,head:verified.head,versions:verified.records.map(r=>({index:r.index,id:r.id,previous:r.previous,source:r.source,scenarios:r.assessment.domainSize,changed:r.assessment.rows.filter(x=>x.comparison.status==='changed').length,bytes:readFileSync(join(store,`${String(r.index).padStart(4,'0')}.evolution.json`)).length})),rejections:{hiddenTimer:rejected.assessment,negative:negative.assessment,changedOutput:output.assessment},verifiedAcrossProcesses:true};
 if(process.argv[2]){const dest=process.argv[2];mkdirSync(join(dest,'ledger'),{recursive:true});writeFileSync(join(dest,'policy.json'),JSON.stringify(policy,null,2)+'\n');for(const r of verified.records){const name=`${String(r.index).padStart(4,'0')}.evolution.json`;writeFileSync(join(dest,'ledger',name),readFileSync(join(store,name)));}writeFileSync(join(dest,'trusted-head.txt'),b.id+'\n');writeFileSync(join(dest,'candidate.flow'),source(3)+'\n');}
 console.log(JSON.stringify(result,null,2));
}finally{rmSync(root,{recursive:true,force:true});}
