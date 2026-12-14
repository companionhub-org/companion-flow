#!/usr/bin/env node
import {EvolutionStore} from './evolution.mjs';
import {readBounded} from '../checkpoint/checkpoint.mjs';
const text=p=>new TextDecoder('utf-8',{fatal:true}).decode(readBounded(p));
try{
 const [cmd,root,policyPath,...args]=process.argv.slice(2);
 if(!root||!policyPath)throw Error('usage: cli.mjs init|inspect|propose STORE POLICY [HEAD [SOURCE]]');
 const store=new EvolutionStore(root,JSON.parse(text(policyPath)));let result;
 if(cmd==='init'&&args.length===0)result=store.initialize();
 else if(cmd==='inspect'&&args.length<=1)result=store.inspect(args[0]);
 else if(cmd==='propose'&&args.length===2)result=store.propose(args[0],text(args[1]));
 else throw Error('E_EVOLUTION_ARGS');
 console.log(JSON.stringify(result));if(result.status==='not-accepted')process.exitCode=2;
}catch(e){console.error(e.message);process.exitCode=1;}
