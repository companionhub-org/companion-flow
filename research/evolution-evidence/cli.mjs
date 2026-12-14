#!/usr/bin/env node
import {EvidenceEvolutionStore} from './ledger.mjs';
import {plan,verify,encode} from '../evolution-search/search.mjs';
import {readBounded} from '../checkpoint/checkpoint.mjs';
const json=p=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readBounded(p)));
try{
 const [cmd,root,p,...args]=process.argv.slice(2);if(!root||!p)throw Error('usage: cli.mjs init|inspect|plan|verify|commit STORE POLICY [HEAD [REQUEST [DOCUMENT [ID]]]]');
 const policy=json(p),store=new EvidenceEvolutionStore(root,policy);let r;
 if(cmd==='init'&&!args.length)r=store.initialize();
 else if(cmd==='inspect'&&args.length<=1)r=store.inspect(args[0]);
 else if(cmd==='plan'&&args.length===2){process.stdout.write(encode(plan(store,policy,args[0],json(args[1]))));}
 else if(cmd==='verify'&&args.length===3)r=verify(store,policy,args[0],json(args[1]),json(args[2]));
 else if(cmd==='commit'&&args.length===4&&/^[1-9][0-9]*$/.test(args[3]))r=store.commit(args[0],json(args[1]),json(args[2]),Number(args[3]));
 else throw Error('E_EVPROOF_ARGS');
 if(r){console.log(JSON.stringify(r));if(r.status==='not-accepted')process.exitCode=2;}
}catch(e){console.error(e.message);process.exitCode=1;}
