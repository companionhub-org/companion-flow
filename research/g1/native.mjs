// Scenario-specific DES oracle, no Flow imports. Full selected observations,
// not an implementation of Flow validation, cost schedule or arbitrary IR.
const drain=[{set:'level',value:{op:'-',left:{ref:'level'},right:{ref:'rate'}}},{print:{ref:'level'}},{print:{ref:'low'}}];
const refillTimer=[{emit:'refill',args:[{lit:5}]}];
const calibrate=[{request:'calibrate',payload:{ref:'level'},reply:'calibrated'}];
const marker=[{print:{lit:'checkpoint'}}];
export function native(rate=2, faulty=false){
  let memory={level:10,rate,scale:1}, time=[0,0], next=0, lifecycle='ready';
  const queue=[], records=[], actions=[];
  let pending=[];
  const derive=m=>({reserve:m.level*m.scale,low:m.level<8,ratio:100/m.level});
  const sort=()=>queue.sort((a,b)=>a.key[0]-b.key[0]||a.key[1]-b.key[1]||a.key[2]-b.key[2]);
  const add=(t,mu,item)=>{queue.push({...item,key:[t,mu,next++]});sort();};
  const state=()=>structuredClone({memory,derived:derive(memory),time,next,lifecycle,queue,pending});
  const record=(kind,status,extras={})=>records.push(structuredClone({kind,status,code:null,item:null,action:null,outputs:[],requests:[],...extras,state:state()}));
  record('initialize','commit');
  add(2,0,{kind:'timer',body:drain,period:2});add(4,0,{kind:'timer',body:refillTimer});
  add(3,0,{kind:'timer',body:calibrate});add(8,0,{kind:'timer',body:marker});
  record('bootstrap','commit');
  const run=horizon=>{
    actions.push({kind:'runUntil',horizon});
    while(lifecycle==='ready'&&queue.length&&queue[0].key[0]<=horizon){
      const item=queue.shift(),{key,kind}=item;time=key.slice(0,2);
      const candidate={...memory},outputs=[],requests=[];
      if(kind==='event'){candidate.level+=item.args[0];outputs.push('refilled',candidate.level*candidate.scale);}
      else if(kind==='result'){pending=pending.filter(r=>r.id!==item.id);candidate.scale=item.value;outputs.push(item.ok,candidate.level*candidate.scale);}
      else if(item.body===drain){candidate.level-=rate;outputs.push(candidate.level,candidate.level<8);}
      else if(item.body===marker)outputs.push('checkpoint');
      else if(item.body!==refillTimer&&item.body!==calibrate)throw Error('Unknown task');
      if(candidate.level===0){lifecycle='faulted';record('fault','fault',{item,code:'E_DIV_ZERO'});break;}
      if(item.body===drain)add(key[0]+2,0,{kind:'timer',body:drain,period:2});
      if(item.body===refillTimer)add(key[0],key[1]+1,{kind:'event',name:'refill',args:[5]});
      if(item.body===calibrate){const req={id:next++,capability:'calibrate',payload:candidate.level,reply:'calibrated',status:'pending'};pending.push(req);requests.push(req);}
      memory=candidate;record('transition','commit',{item,outputs,requests});
    }
    if(lifecycle==='ready'&&horizon>time[0]){time=[horizon,0];record('advance','commit');}
  };
  run(3);
  if(pending.length!==1)throw Error('Missing calibration request');
  const id=pending[0].id;
  const respond={kind:'respond',id,ok:true,value:3,at:4};
  pending=[{...pending[0],status:'responded'}];add(4,0,{kind:'result',id,ok:true,value:3});actions.push(respond);record('boundary','accepted',{action:respond});
  if(faulty){const action={kind:'inject',name:'refill',args:[-7],at:9};add(9,0,{kind:'event',name:'refill',args:[-7]});actions.push(action);record('boundary','accepted',{action});}
  run(10);
  return {records,actions,final:state()};
}
