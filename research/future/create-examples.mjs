import {writeFileSync} from 'node:fs';
import {analyze,encode,verify,witness} from './future.mjs';
import * as f from './fixtures.mjs';
import {change} from '../change/change.mjs';
import {sites} from '../change/ast.mjs';
const dir=new URL('./examples/',import.meta.url);const save=(name,data)=>writeFileSync(new URL(name,dir),JSON.stringify(data,null,2)+'\n');
const target=sites(f.repairInput.baseline).find(t=>JSON.stringify(t.path)===JSON.stringify(['handlers',0,'body',1,'body',0,'value']));
const repairRequest={requirement:'nonnegative',target,alternatives:[{id:'positive',replacement:{ref:'amount'}}],maxCandidates:1,preserve:[]};
const repair=change(f.repairInput,repairRequest);save('repair-original.request.json',repairRequest);save('repair-original.result.json',repair);
const examples=[['timer',f.timer,f.timerRequest],['effects',f.effects,f.effectsRequest],['service',f.service,f.serviceRequest],['repair',{...f.repairInput,candidate:repair.selected.source},f.repairFutureRequest],['equal',{...f.timer,candidate:f.timer.baseline},f.timerRequest],['budget',{...f.timer,limits:{journal:4}},{rules:[],probes:f.timerRequest.probes}]];
const report=[];for(const [name,s,q] of examples){const result=analyze(s,q),text=encode(s,q,result),v=verify(JSON.parse(text),s,q);save(name+'.spec.json',s);save(name+'.request.json',q);writeFileSync(new URL(name+'.evidence.json',dir),text);save(name+'.verified.json',v);if(name==='timer'||name==='effects'||name==='service'||name==='repair')save(name+'.witness.json',witness(s,q,name==='repair'?1:0,q.probes[0].id));report.push({name,...result.summary,bytes:Buffer.byteLength(text),verified:v.status,rows:result.rows.map(r=>({index:r.index,history:r.historyComparison,status:r.status,checks:r.checks.map(c=>({id:c.id,status:c.status})),probes:r.probes.map(p=>({id:p.id,status:p.status,differences:p.differences??[]}))}))});}
save('results.json',report);console.log(JSON.stringify(report,null,2));
