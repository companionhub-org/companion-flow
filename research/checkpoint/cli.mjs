#!/usr/bin/env node
import {BatchSession,parse} from '../g2/dist/session.js';
import {CheckpointStore,readBounded} from './checkpoint.mjs';
const json=path=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readBounded(path)));
function advance(s,units){
  if(units==='all'){while(s.position().status==='paused')s.advance(10000);}
  else if(units!==undefined){if(!/^(0|[1-9][0-9]*)$/.test(units)||Number(units)>10000)throw new Error('E_CHECKPOINT_UNITS');if(Number(units)>0)s.advance(Number(units));}
  return s;
}
function report(id,s){return {id,position:s.position(),state:s.state()};}
try{
  const [cmd,root,...args]=process.argv.slice(2);
  if(!root)throw new Error('usage: cli.mjs create|inspect|resume|fork|export|import STORE ...');
  const store=new CheckpointStore(root);let id,s;
  switch(cmd){
    case 'create': {
      if(args.length<1||args.length>2)throw new Error('E_CHECKPOINT_ARGS');
      const spec=json(args[0]);
      if(!spec||typeof spec.source!=='string'||Object.keys(spec).some(k=>!['source','plan','limits','capabilities'].includes(k)))throw new Error('E_CHECKPOINT_SPEC');
      s=advance(new BatchSession(parse(spec.source),spec.plan,spec.limits,spec.capabilities),args[1]);id=store.save(s);break;
    }
    case 'inspect':if(args.length!==1)throw new Error('E_CHECKPOINT_ARGS');id=args[0];s=store.load(id);break;
    case 'resume':if(args.length!==2)throw new Error('E_CHECKPOINT_ARGS');s=store.load(args[0]);if(s.position().status!=='paused')throw new Error('E_CHECKPOINT_NOT_PAUSED');advance(s,args[1]);id=store.save(s);break;
    case 'fork':if(args.length<2||args.length>3)throw new Error('E_CHECKPOINT_ARGS');s=advance(store.load(args[0]).forkAtBarrier(json(args[1])),args[2]);id=store.save(s);break;
    case 'export':if(args.length!==1)throw new Error('E_CHECKPOINT_ARGS');process.stdout.write(store.export(args[0]));break;
    case 'import':if(args.length<1||args.length>2)throw new Error('E_CHECKPOINT_ARGS');id=store.import(readBounded(args[0]),args[1]);s=store.load(id);break;
    default:throw new Error('E_CHECKPOINT_COMMAND');
  }
  if(s)console.log(JSON.stringify(report(id,s)));
}catch(e){console.error(e.message);process.exitCode=1;}
