export type Config={a:number,b:number,wrongAuditA:boolean,wrongAuditB:boolean};
export type Input={kind:'inject',name:string,args:never[],at:number};
export type State={pendingA:number,pendingB:number,doneA:number,doneB:number};
export type Observation={at:number,value:string|number};
export function run(c:Config,inputs:Input[],until:number){
 const state:State={pendingA:0,pendingB:0,doneA:0,doneB:0};
 const outputs:Observation[]=[], samples:State[]=[];
 const queue=inputs.map((i,seq)=>({name:i.name,at:i.at,seq}));let next=queue.length;
 while(queue.length){queue.sort((a,b)=>a.at-b.at||a.seq-b.seq);const e=queue[0];if(e.at>until)break;queue.shift();
  const k=e.name.endsWith('A')?'A':'B';const p=k==='A'?'pendingA':'pendingB',d=k==='A'?'doneA':'doneB';let value:string|number;
  if(e.name==='submit'+k){state[p]++;value='request'+k;queue.push({name:'finish'+k,at:e.at+(k==='A'?c.a:c.b),seq:next++});}
  else if(e.name==='finish'+k){state[p]--;state[d]++;value='done'+k;}
  else if(e.name==='audit'+k){value=state[(k==='A'?c.wrongAuditA:c.wrongAuditB)?(k==='A'?'doneB':'doneA'):d];}
  else throw Error('unknown action');
  outputs.push({at:e.at,value});samples.push({...state});
 }
 return {state,outputs,samples,queued:queue.length};
}
