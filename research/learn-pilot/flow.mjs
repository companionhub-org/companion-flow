// Existing closed G2 IR, no host callbacks in the program. Conditional IR has no textual syntax.
import {BatchSession} from '../g2/dist/session.js';
const r=ref=>({ref}),l=lit=>({lit}),op=(op,left,right)=>({op,left,right});
const eq=(a,b)=>op('==',a,b),lt=(a,b)=>op('<',a,b),and=(a,b)=>op('&&',a,b),or=(a,b)=>op('||',a,b),plus=(a,b)=>op('+',a,b),minus=(a,b)=>op('-',a,b);
const iff=(test,yes,no)=>({if:test,then:yes,else:no});
const set=(set,value)=>({set,value}),print=print=>({print});
const keys=['level','progress','streak','active','serial'];
export function program(threshold,variant='normal'){
 const open=lt(l(0),r('active')),matches=eq(r('active'),r('id'));
 const accepted=and(open,and(variant==='wrong-id'?l(true):matches,variant==='invalid-score'?l(true):or(eq(r('score'),l(0)),eq(r('score'),l(1)))));
 const cancelOK=and(open,variant==='wrong-cancel'?l(true):matches);
 const up=plus(r('level'),l(1)), down=minus(r('level'),l(1));
 const success=eq(r('score'),l(1)),promote=eq(plus(r('streak'),l(1)),l(threshold));
 const ask=variant==='duplicate'?l(true):eq(r('active'),l(0));
 const inc=variant==='equivalent'?plus(l(1),r('progress')):plus(r('progress'),l(1));
 return {signals:{level:2,progress:0,streak:0,active:0,serial:0,valid:false},derives:[],events:{ask:[],grade:['id','score'],cancel:['id']},handlers:[
 {event:'ask',body:[set('serial',iff(ask,plus(r('serial'),l(1)),r('serial'))),set('active',iff(ask,r('serial'),r('active'))),print(r('active'))]},
 {event:'grade',body:[set('valid',accepted),set('progress',iff(r('valid'),iff(success,inc,variant==='lost-progress'?minus(r('progress'),l(1)):r('progress')),r('progress'))),set('level',iff(r('valid'),iff(success,iff(promote,variant==='uncapped'?up:iff(lt(r('level'),l(4)),up,r('level')),r('level')),iff(lt(l(1),r('level')),down,r('level'))),r('level'))),set('streak',iff(r('valid'),iff(success,iff(promote,l(0),plus(r('streak'),l(1))),l(0)),r('streak'))),set('active',iff(r('valid'),l(0),r('active'))),...(variant==='missing-output'?[]:[print(r('valid'))])]},
 {event:'cancel',body:[set('valid',cancelOK),set('active',iff(r('valid'),l(0),r('active'))),print(r('valid'))]}
 ]};
}
export const plan=(actions,start=0)=>actions.map((a,i)=>({until:start+i+1,inputs:[{kind:'inject',name:a.kind,args:a.kind==='ask'?[]:a.kind==='cancel'?[a.id]:[a.id,a.score],at:start+i+1}]}));
export function finish(s){while(s.position().status==='paused')s.advance(64);if(s.position().status!=='complete')throw Error(JSON.stringify(s.position()));return s;}
export function session(actions,threshold,variant='normal'){return finish(new BatchSession(program(threshold,variant),plan(actions),{journal:1000}));}
export function project(s){const t=s.trace();if(t.finalState.queue.length||(t.finalState.pending??[]).length)throw Error('unexpected residual work');const rows=t.records.filter(x=>x.kind==='transition'&&x.status==='commit');if(rows.length!==t.plan.length)throw Error('unexpected number of commits');return rows.map((x,i)=>{if(x.state.time[0]!==t.plan[i].until||(x.outputs??[]).length>1)throw Error('unexpected time/output count');return {state:Object.fromEntries(keys.map(k=>[k,x.state.memory[k]])),output:x.outputs?.[0]??null};});}
export function run(actions,threshold,variant='normal'){return project(session(actions,threshold,variant));}
