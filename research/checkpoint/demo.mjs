import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BatchSession,parse,canonical} from '../g2/dist/session.js';
import {CheckpointStore} from './checkpoint.mjs';
const here=fileURLToPath(new URL('.',import.meta.url));
const ex=join(here,'examples'),root=mkdtempSync(join(tmpdir(),'cf-checkpoint-demo-')),repo=join(root,'repo');
const cli=(...args)=>execFileSync(process.execPath,[join(here,'cli.mjs'),...args]);
const run=(...args)=>JSON.parse(cli(...args));
const finish=s=>{while(s.position().status==='paused')s.advance(1000);return s;};
const json=p=>JSON.parse(readFileSync(join(ex,p),'utf8'));
try{
  const parent=run('create',repo,join(ex,'model.json'),'all');
  const a=run('fork',repo,parent.id,join(ex,'branch-a.json'),'all');
  const b=run('fork',repo,parent.id,join(ex,'branch-b.json'),'all');
  const store=new CheckpointStore(repo),model=json('model.json');
  const rows=[];
  for(const [label,r,suffix] of [['parent',parent,[]],['branch-a',a,json('branch-a.json')],['branch-b',b,json('branch-b.json')]]){
    const s=store.load(r.id),t=s.trace(),fresh=finish(new BatchSession(parse(model.source),[...model.plan,...suffix],{},model.capabilities));
    assert.equal(canonical(t),canonical(fresh.trace()));
    const bytes=cli('export',repo,r.id);writeFileSync(join(ex,label+'.checkpoint.json'),bytes);
    rows.push({label,id:r.id,bytes:bytes.length,position:r.position,finalState:r.state,outputs:t.records.flatMap(e=>e.outputs??[]),records:t.records.length,exactFreshTrace:true});
  }
  assert.deepEqual(run('inspect',repo,parent.id),parent);
  const imported=run('import',join(root,'new-repo'),join(ex,'branch-b.checkpoint.json'),b.id);assert.deepEqual(imported,b);
  console.log(JSON.stringify({version:'flow-checkpoint-demo-1',rows,parentUnchanged:true,importIntoNewRepo:true,processBoundary:true},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
