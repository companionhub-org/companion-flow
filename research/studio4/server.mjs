// Local trusted single-user adapter. No arbitrary path or process execution API.
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {readBounded} from '../checkpoint/checkpoint.mjs';
import {validatePolicy,hash} from '../evolution/evolution.mjs';
import {canonical} from '../g2/dist/session.js';
const here=fileURLToPath(new URL('.',import.meta.url));
const json=p=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readBounded(p)));
const MAX_REQUEST=45_000_000, MAX_RESPONSE=100_000_000;
export function start(root,policyPath,port=0){
 root=resolve(root);mkdirSync(root,{recursive:true,mode:0o700});
 const policy=validatePolicy(json(policyPath)),stored=join(root,'policy.json'),data=canonical(policy);
 try{writeFileSync(stored,data,{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;if(canonical(validatePolicy(json(stored)))!==data)throw Error('E_STUDIO4_POLICY_MISMATCH');}
 const token=randomBytes(32).toString('hex');let busy=false;
 const html=readFileSync(join(here,'index.html'),'utf8').replace('__TOKEN__',token);
 const fixtures={request:json(join(here,'../evolution-evidence/examples/request.json')),secondRequest:json(join(here,'../evolution-evidence/examples/second-request.json')),futureSpec:json(join(here,'../future/examples/effects.spec.json')),futureRequest:json(join(here,'../future/examples/effects.request.json')),world:json(join(here,'../checkpoint/examples/model.json')),suffix:json(join(here,'../checkpoint/examples/branch-a.json'))};
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  const send=(status,obj)=>{if(res.destroyed)return;let text=JSON.stringify(obj);if(Buffer.byteLength(text)>MAX_RESPONSE){status=413;text=JSON.stringify({ok:false,error:'E_STUDIO4_RESPONSE_SIZE; inspect before retrying a write'});}res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(text);};
  const host=`127.0.0.1:${server.address().port}`,origin=`http://${host}`;
  if(req.headers.host!==host||(req.headers.origin!==undefined&&req.headers.origin!==origin)){send(403,{ok:false,error:'E_STUDIO4_ORIGIN'});return;}
  if(req.method==='GET'){
   const files={'/':['text/html; charset=utf-8',html],'/app.js':['text/javascript; charset=utf-8','app.js'],'/style.css':['text/css; charset=utf-8','style.css'],'/studio3':['text/html; charset=utf-8','../studio3/Companion-Flow-Studio-3.html']};
   if(!Object.hasOwn(files,req.url)){send(404,{ok:false,error:'E_STUDIO4_ROUTE'});return;}
   const [type,body]=files[req.url];res.writeHead(200,{'Content-Type':type});res.end(req.url==='/'?body:readFileSync(join(here,body)));return;
  }
  if(req.method!=='POST'||req.url!=='/api'){send(404,{ok:false,error:'E_STUDIO4_ROUTE'});return;}
  const key=req.headers['x-flow-token'];if(typeof key!=='string'||!/^[0-9a-f]{64}$/.test(key)||!timingSafeEqual(Buffer.from(key),Buffer.from(token))||req.headers['content-type']!=='application/json'){send(403,{ok:false,error:'E_STUDIO4_TOKEN'});return;}
  if(busy){send(409,{ok:false,error:'E_STUDIO4_BUSY'});return;}
  busy=true;
  try{
   let size=0;const chunks=[];for await(const b of req){size+=b.length;if(size>MAX_REQUEST){send(413,{ok:false,error:'E_STUDIO4_REQUEST_SIZE'});return;}chunks.push(b);}
   const q=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));if(!q||typeof q.op!=='string'||!q.args||typeof q.args!=='object'||Array.isArray(q.args))throw Error('E_STUDIO4_REQUEST');
   if(q.op==='fixtures'){send(200,{ok:true,result:{...fixtures,policyId:hash(policy)}});return;}
   const result=await new Promise((done)=>{
    const w=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:{root,policy,op:q.op,args:q.args},resourceLimits:{maxOldGenerationSizeMb:512,maxYoungGenerationSizeMb:64}});
    let settled=false;const finish=async r=>{if(settled)return;settled=true;clearTimeout(timer);await w.terminate();done(r);};
    const timer=setTimeout(()=>finish({ok:false,error:'E_STUDIO4_TIMEOUT; publication may have occurred; inspect before retrying'}),120000);
    w.once('message',finish);w.once('error',e=>finish({ok:false,error:e.message+'; inspect before retrying a write'}));w.once('exit',c=>finish({ok:false,error:`E_STUDIO4_WORKER_EXIT ${c}; inspect before retrying a write`}));
   });send(result.ok?200:400,result);
  }catch(e){send(400,{ok:false,error:String(e.message)});}finally{busy=false;}
 });
 server.requestTimeout=150000;server.headersTimeout=10000;
 return server.listen(port,'127.0.0.1');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [root,policy,port='8787']=process.argv.slice(2);if(!root||!policy||!/^\d+$/.test(port)||Number(port)>65535)throw Error('usage: node server.mjs WORKSPACE POLICY_JSON [PORT]');
 const server=start(root,policy,Number(port));server.on('listening',()=>console.log(`Companion Flow Studio 4: http://127.0.0.1:${server.address().port}/`));
}
