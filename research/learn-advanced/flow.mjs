import {BatchSession} from '../g2/dist/session.js';
const l=lit=>({lit}),r=ref=>({ref}),op=(op,left,right)=>({op,left,right}),eq=(a,b)=>op('==',a,b),lt=(a,b)=>op('<',a,b),and=(a,b)=>op('&&',a,b),or=(a,b)=>op('||',a,b),add=(a,b)=>op('+',a,b),sub=(a,b)=>op('-',a,b),iff=(test,yes,no)=>({if:test,then:yes,else:no}),set=(set,value)=>({set,value}),print=print=>({print});
const keys=['level','progress','streak','active','serial','deadline','expired'];
export function program(policy,variant='normal'){
 const signals={clock:0,valid:false,open:false,promote:false,expiredNow:false},events={},handlers=[],timer=[set('clock',add(r('clock'),l(1)))];
 for(const k of ['A','B']){
  for(const n of keys)signals[k+n]=n==='level'?2:0;
  const R=n=>r(k+n),S=(n,v)=>set(k+n,v),active=lt(l(0),R('active'));
  const expire=and(active,lt(add(R('deadline'),l(variant==='late'?0:-1)),r('clock')));
  timer.push(set('expiredNow',expire),S('expired',iff(r('expiredNow'),add(R('expired'),l(1)),R('expired'))),S('deadline',iff(r('expiredNow'),l(0),R('deadline'))),S('active',iff(r('expiredNow'),l(0),R('active'))));
  if(variant==='lost-progress')timer.push(S('progress',iff(r('expiredNow'),l(0),R('progress'))));
  events['submit'+k]=[];events['grade'+k]=['id','score'];events['cancel'+k]=['id'];
  handlers.push({event:'submit'+k,body:[set('open',eq(R('active'),l(0))),S('serial',iff(r('open'),add(R('serial'),l(1)),R('serial'))),S('active',iff(r('open'),R('serial'),R('active'))),S('deadline',iff(variant==='slide'?l(true):r('open'),add(r('clock'),l(policy.timeout)),R('deadline'))),print(R('active'))]});
  const same=eq(R('active'),r('id')),valid=and(active,and(variant==='stale'?l(true):same,variant==='bad-score'?l(true):or(eq(r('score'),l(0)),eq(r('score'),l(1))))),success=eq(r('score'),l(1)),next=add(R('streak'),l(1)),promote=eq(next,l(policy.threshold)),up=add(R('level'),l(1)),down=sub(R('level'),l(1));
  const guarded=(n,v)=>S(n,iff(r('valid'),v,R(n)));
  handlers.push({event:'grade'+k,body:[set('valid',valid),set('promote',promote),guarded('progress',iff(success,add(R('progress'),l(1)),R('progress'))),guarded('level',iff(success,iff(r('promote'),variant==='uncapped'?up:iff(lt(R('level'),l(4)),up,R('level')),R('level')),iff(lt(l(1),R('level')),down,R('level')))),guarded('streak',iff(success,iff(r('promote'),l(0),next),l(0))),guarded('active',l(0)),guarded('deadline',l(0)),print(r('valid'))]});
  const other=k==='A'?'B':'A';handlers.push({event:'cancel'+k,body:[set('valid',and(active,variant==='wrong-cancel'?l(true):same)),guarded('active',l(0)),guarded('deadline',l(0)),...(variant==='cross-cancel'?['active','deadline'].map(n=>set(other+n,iff(r('valid'),l(0),r(other+n)))):[]),print(r('valid'))]});
 }
 return {signals,derives:[],events,handlers,bootstrap:[{after:1,repeat:true,body:timer}]};
}
export function plan(scenario,start=0){return Array.from({length:scenario.horizon-start},(_,i)=>{const t=start+i+1;return {until:t,inputs:scenario.actions.filter(a=>a.at===t).map(a=>({kind:'inject',name:a.kind+a.track,args:a.kind==='submit'?[]:a.kind==='cancel'?[a.id]:[a.id,a.score],at:t}))};});}
export function finish(s){while(s.position().status==='paused')s.advance(128);if(s.position().status!=='complete')throw Error(JSON.stringify(s.position()));return s;}
export function session(scenario,policy,variant='normal'){return finish(new BatchSession(program(policy,variant),plan(scenario),{journal:1000}));}
const projectState=m=>Object.fromEntries(['A','B'].map(k=>[k,Object.fromEntries(keys.map(n=>[n,m[k+n]]))]));
export function project(s){const t=s.trace(),rows=t.plan.map(p=>({at:p.until,inputs:[],state:null}));for(const record of t.records){if(record.kind!=='transition'||record.status!=='commit')continue;const at=record.state.time[0],row=rows[at-1];if(!row)throw Error('unexpected time');const state=projectState(record.state.memory);row.state=state;if(record.item.kind==='event'){if(record.outputs.length!==1)throw Error('expected one reply');row.inputs.push({output:record.outputs[0],state});}else if(record.item.kind!=='timer'||record.outputs.length)throw Error('unexpected action');}if(rows.some((r,i)=>!r.state||r.inputs.length!==t.plan[i].inputs.length))throw Error('missing observation');return rows;}
export function run(scenario,policy,variant='normal'){return project(session(scenario,policy,variant));}
