// Frozen, evaluator-owned scenario definitions. All fixtures here are PUBLIC.
// Oracle is direct arithmetic and event schedules, without importing Flow.
const inject=(name,args,at)=>({kind:'inject',name,args,at});
const stage=(until,inputs=[])=>({until,inputs});
const state=(memory,derived={})=>({memory,derived});
const rec=(kind,time,s,output=[],item=null,requests=[],code=null)=>({kind,time,...s,output,item,requests,code});
const ev=(name,args)=>({kind:'event',name,args});
const timer={kind:'timer'};
const result=(id,ok,value)=>({kind:'result',id,ok,value});
const start=s=>[rec('initialize',[0,0],s),rec('bootstrap',[0,0],s)];
const expected=(records,plan,{status='complete',diagnostic=null,queue=[],pending=[],actions=plan.flatMap(s=>s.inputs),frontier=plan.at(-1).until}={})=>({records,actions,status,diagnostic,frontier,final:{time:records.at(-1).time,memory:records.at(-1).memory,derived:records.at(-1).derived,lifecycle:status==='faulted'?'faulted':'ready',queue,pending}});
const sorted=inputs=>inputs.map((a,i)=>({...a,i})).sort((a,b)=>a.at-b.at||a.i-b.i);
const datasets=[[],[[2,3]],[[4,2],[1,-5],[1,7]],[[1,-10],[1,0],[2,9]],[[9,17],[3,-2],[5,4]],[[0,1],[0,-2],[0,6]],[[10,-4],[2,-8]],[[4,0],[4,0],[1,-1],[6,12]]];
export const TASKS={
 'reactive-diamond':{
 description:'Initialize stock=10; derive double=stock*2, plus=stock+1, total=double+plus. For each external adjust(delta), add delta to stock and print total. No extra outputs, events or effects. Observe initialization, bootstrap, every committed transition and final state. All times integer ms; equal-time inputs follow admission order.',
 cases:datasets.map((xs,i)=>({id:i,plan:[stage(10,xs.map(([at,d])=>inject('adjust',[d],at)))]})),
 oracle({plan}){let x=10;const s=()=>state({stock:x},{double:2*x,plus:x+1,total:3*x+1});const records=start(s());for(const a of sorted(plan[0].inputs)){x+=a.args[0];records.push(rec('transition',[a.at,a.at===0?1:0],s(),[3*x+1],ev(a.name,a.args)));}return expected(records,plan);}
 },
 'event-order':{
 description:'Initialize x=1. External add(n) has two ordered handlers: first x=x+n, print x, emit note(x); second x=x*2, print x. note(v) prints v then current x, without writing. Emitted note is dispatched at the next microstep. No other work. All external inputs admitted before dispatch. Same-tag external events ordered by admission.',
 cases:datasets.map((xs,i)=>({id:i,plan:[stage(10,xs.map(([at,d])=>inject('add',[d],at)))]})),
 oracle({plan}){let x=1;const s=()=>state({x});const records=start(s());const inputs=sorted(plan[0].inputs);for(const at of [...new Set(inputs.map(a=>a.at))]){const mu=at===0?1:0,notes=[];for(const a of inputs.filter(v=>v.at===at)){x+=a.args[0];const v=x;notes.push(v);x*=2;records.push(rec('transition',[at,mu],s(),[v,x],ev('add',a.args)));}for(const v of notes)records.push(rec('transition',[at,mu+1],s(),[v,x],ev('note',[v])));}return expected(records,plan);}
 },
 'temporal-boundaries':{
 description:'Initialize x=0. Exactly two one-shot timers: after 2 ms increment x by 2 and print x; after 5 ms multiply x by 3 and print x. External add(n) adds n and prints x. Timers were scheduled at bootstrap, before external admissions. No other work. All cases end at 5 ms.',
 cases:datasets.map((xs,i)=>({id:i,plan:[stage(5,xs.map(([at,d])=>inject('add',[d],at%6)))]})),
 oracle({plan}){let x=0;const s=()=>state({x});const records=start(s());const q=[{at:2,t:2},{at:5,t:5},...plan[0].inputs].map((a,i)=>({...a,i})).sort((a,b)=>a.at-b.at||a.i-b.i);for(const a of q){x=a.t===2?x+2:a.t===5?x*3:x+a.args[0];records.push(rec('transition',[a.at,a.at===0?1:0],s(),[x],a.t?timer:ev('add',a.args)));}return expected(records,plan);}
 },
 'transaction-rollback':{
 description:'Initialize x=2, derive ratio=12/x. On external setValue(v), set x=v, print x, emit note(x). On note(n), print n. Reconcile derives at commit. When v=0, transaction must fault with E_DIV_ZERO, rolling back x, derived, output and emitted note; consume failed input, retain remaining queue. A deliberately expected fault is a successful test outcome only if all specified rollback observations match.',
 cases:[2,0,-3,4,0,1,6,-2].map((v,i)=>({id:i,plan:[stage(4,[inject('setValue',[v],1),inject('setValue',[3],3)])]})),
 oracle({plan}){let x=2;const s=()=>state({x},{ratio:12/x});const records=start(s());for(const a of plan[0].inputs){const v=a.args[0];if(v===0){records.push(rec('fault',[a.at,0],s(),[],ev('setValue',[v]),[],'E_DIV_ZERO'));return expected(records,plan,{status:'faulted',diagnostic:'E_DIV_ZERO',frontier:null,queue:[{kind:'event',name:'setValue',args:[3],key:[3,0,1]}]});}x=v;records.push(rec('transition',[a.at,0],s(),[x],ev('setValue',[v])));records.push(rec('transition',[a.at,1],s(),[x],ev('note',[v])));}return expected(records,plan);}
 },
 'alternative-effects':{
 description:'Initialize reading=20, corrected=20, accepted=false; derive difference=corrected-reading. At 2 ms request mock(reading) then done; print "requested". On done(id,ok,v), set accepted=ok, corrected=v, print accepted then difference. At 6 ms print corrected. Grant mock:number. Common prefix closes at 2 ms; alternative cases provide different simulated responses to request 2 at 3..5 ms. No real I/O or extra work. Compare each case separately with the same prefix.',
 cases:[[-5,true,3],[23,true,4],[0,false,5],[20,true,5],[99,false,3],[21,true,3],[18,false,4],[40,true,5]].map(([value,ok,at],i)=>({id:i,plan:[stage(2),stage(6,[{kind:'respond',id:2,ok,value,at}])]})),
 capabilities:{mock:'number'},
 oracle({plan}){let corrected=20,accepted=false;const s=()=>state({reading:20,corrected,accepted},{difference:corrected-20});const records=start(s());records.push(rec('transition',[2,0],s(),['requested'],timer,[{id:2,capability:'mock',payload:20,reply:'done',status:'pending'}]));const a=plan[1].inputs[0];corrected=a.value;accepted=a.ok;records.push(rec('transition',[a.at,0],s(),[accepted,corrected-20],result(2,a.ok,a.value)));records.push(rec('transition',[6,0],s(),[corrected],timer));return expected(records,plan);}
 }
};
