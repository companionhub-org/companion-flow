import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {EvolutionStore} from '../evolution/evolution.mjs';import {plan,verify,commit} from './search.mjs';import {tradeoff,latency} from './fixtures.mjs';
export function demo(f){const [policy,request]=f(),dir=mkdtempSync(join(tmpdir(),'flow-evsearch-demo-'));try{const store=new EvolutionStore(dir,policy),genesis=store.initialize().record,document=plan(store,policy,genesis.id,request),verified=verify(store,policy,genesis.id,request,document);let publication=null;
 if(f===latency){const choice=document.result.frontier[0];publication=commit(store,policy,genesis.id,request,document,choice.id);}
 const ledger=store.inspect(publication?.record.id??genesis.id);
 return {policy,request,genesis,document,verified,publication,ledger};
 }finally{rmSync(dir,{recursive:true,force:true});}}
if(process.argv[1]?.endsWith('/demo.mjs'))console.log(JSON.stringify({tradeoff:demo(tradeoff),latency:demo(latency)}));
