import {parentPort,workerData} from 'node:worker_threads';
import {execute} from './operations.mjs';
try{const {root,policy,op,args}=workerData;const result=execute(root,policy,op,args);parentPort.postMessage({ok:true,result});}catch(e){parentPort.postMessage({ok:false,error:String(e.message)});}
