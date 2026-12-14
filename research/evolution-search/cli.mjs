#!/usr/bin/env node
import {EvolutionStore} from '../evolution/evolution.mjs';
import {readBounded} from '../checkpoint/checkpoint.mjs';
import {plan,verify,commit,encode} from './search.mjs';
const json=p=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readBounded(p)));
try{
 const [cmd,root,policyPath,head,requestPath,...args]=process.argv.slice(2);
 if(!root||!policyPath||!head||!requestPath)throw Error('usage: cli.mjs plan|verify|commit STORE POLICY HEAD REQUEST [EVIDENCE [ID]]');
 const policy=json(policyPath),request=json(requestPath),store=new EvolutionStore(root,policy);let result;
 if(cmd==='plan'&&!args.length){process.stdout.write(encode(plan(store,policy,head,request)));}
 else if(cmd==='verify'&&args.length===1){result=verify(store,policy,head,request,json(args[0]));}
 else if(cmd==='commit'&&args.length===2){if(!/^[1-9][0-9]*$/.test(args[1]))throw Error('E_EVSEARCH_SELECTION');result=commit(store,policy,head,request,json(args[0]),Number(args[1]));}
 else throw Error('E_EVSEARCH_ARGS');
 if(result){console.log(JSON.stringify(result));if(result.status==='not-accepted')process.exitCode=2;}
}catch(e){console.error(e.message);process.exitCode=1;}
