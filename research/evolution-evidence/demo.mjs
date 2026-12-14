import {mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {EvidenceEvolutionStore} from './ledger.mjs';import {plan} from '../evolution-search/search.mjs';import {sequence,nextRequest} from './fixtures.mjs';
export function demo(){const {policy,request}=sequence(),dir=mkdtempSync(join(tmpdir(),'flow-evproof-demo-'));try{
 const store=new EvidenceEvolutionStore(dir,policy),g=store.initialize().record,d1=plan(store,policy,g.id,request),a=store.commit(g.id,request,d1,d1.result.frontier[0].id).record;
 const q2=nextRequest(a.source,request),s2=new EvidenceEvolutionStore(dir,policy),d2=plan(s2,policy,a.id,q2),b=s2.commit(a.id,q2,d2,d2.result.frontier[0].id).record;
 const verified=new EvidenceEvolutionStore(dir,policy).inspect(b.id);
 return {policy,request,secondRequest:q2,ledger:verified,objectiveValues:[d1.result.baseline.values,a.decision.document.result.frontier[0].values,b.decision.document.result.frontier[0].values]};
 }finally{rmSync(dir,{recursive:true,force:true});}}
if(process.argv[1]?.endsWith('/demo.mjs'))console.log(JSON.stringify(demo()));
