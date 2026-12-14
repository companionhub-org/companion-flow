// Offline bounded trace monitors. No execution, clock reads, or state mutations.
// All timestamps are logical milliseconds; observation order is record/output order.
export function temporalCheck(r,t,publicValues,evaluatePredicate,names){
 const commits=t.records.flatMap((z,i)=>z.status==='commit'&&z.state?[{record:i,state:z.state,outputs:z.outputs??[]}]:[]);
 const frontier=t.position.frontier;
 const last=commits.at(-1);
 // A closed barrier includes all microsteps at its timestamp. A strictly later
 // committed transition also establishes closure of an earlier timestamp.
 const closure=deadline=>frontier!==null&&frontier>=deadline?{kind:'frontier',until:frontier}:last&&last.state.time[0]>deadline?{kind:'later-commit',record:last.record,time:last.state.time}:null;
 const windowClosed=closure(r.through)!==null;
 // Held-state semantics: the initial/last committed public values persist
 // until the next commit. At the inclusive lower boundary, include all commits
 // at that timestamp; only carry the predecessor if there is no such commit
 // and observation coverage proves that the timestamp has been reached/closed.
 if(r.scope==='always_state'){
  const samples=commits.filter(c=>c.state.time[0]>=r.from&&c.state.time[0]<=r.through).map(c=>({...c,time:c.state.time,held:false}));
  if(!commits.some(c=>c.state.time[0]===r.from)&&closure(r.from)!==null){
   const prev=commits.findLast(c=>c.state.time[0]<r.from);
   if(prev)samples.unshift({...prev,time:[r.from,0],held:true});
  }
  let unknown=0,violation=null;
  for(const c of samples){const values=publicValues(c.state,names),v=evaluatePredicate(r.predicate,values,c.state);
   if(v===null)unknown++;
   if(v===false&&violation===null)violation={record:c.record,time:c.time,stateTime:c.state.time,held:c.held,values};
  }
  const status=violation?'fail':windowClosed&&samples.length>0&&unknown===0?'pass':'inconclusive';
  return {id:r.id,status,reason:violation?(violation.held?'held-state-violation':'observed-violation'):status==='pass'?'all-window-states-match':unknown?'incomparable-operand':!windowClosed?'window-not-closed':'empty-observations',observed:samples.length,unknown,windowClosed,counterexample:violation};
 }
 if(r.scope==='eventually'||r.scope==='always'||r.scope==='always_commits'){
  let observed=0,unknown=0,witness=null,violation=null;
  for(const c of commits){const at=c.state.time[0];if(at<r.from||at>r.through)continue;
   const values=publicValues(c.state,names);const v=evaluatePredicate(r.predicate,values,c.state);observed++;
   if(v===null)unknown++;
   if(v===true&&witness===null)witness={record:c.record,time:c.state.time,values};
   if(v===false&&violation===null)violation={record:c.record,time:c.state.time,values};
  }
  if(r.scope==='always'||r.scope==='always_commits'){
   const status=violation?'fail':windowClosed&&observed>0&&unknown===0?'pass':'inconclusive';
   return {id:r.id,status,reason:violation?'observed-violation':status==='pass'?'all-window-observations-match':unknown?'incomparable-operand':!windowClosed?'window-not-closed':'empty-observations',observed,unknown,windowClosed,counterexample:violation};
  }
  const status=witness?'pass':windowClosed&&unknown===0?'fail':'inconclusive';
  return {id:r.id,status,reason:witness?'observed-witness':status==='fail'?'closed-window-no-witness':unknown?'incomparable-operand':'window-not-closed',observed,unknown,windowClosed,witness,counterexample:status==='fail'?{from:r.from,through:r.through,closure:closure(r.through)}:null};
 }
 // Output occurrences are public scalar markers. Each trigger creates one
 // obligation; each response consumes at most one oldest outstanding trigger.
 // Equal timestamps are ordered by committed record then output index.
 const pending=[];let head=0,matched=0,missed=0,firstMiss=null,observed=0;
 const expire=(eligible,proof)=>{while(head<pending.length&&eligible(pending[head].deadline)){
  const q=pending[head++];missed++;if(firstMiss===null)firstMiss={trigger:q.trigger,deadline:q.deadline,closure:proof(q.deadline)};
 }};
 for(const c of commits){const at=c.state.time[0];
  expire(d=>d<at,()=>({kind:'later-commit',record:c.record,time:c.state.time}));
  for(let i=0;i<c.outputs.length;i++){
   const value=c.outputs[i];observed++;
   if(value===r.trigger&&at>=r.from&&at<=r.through)pending.push({trigger:{record:c.record,output:i,time:c.state.time,value},deadline:at+r.within});
   else if(value===r.response&&head<pending.length){head++;matched++;}
  }
 }
 expire(d=>closure(d)!==null,closure);
 const outstanding=pending.length-head;
 const status=missed?'fail':windowClosed&&outstanding===0?'pass':'inconclusive';
 return {id:r.id,status,reason:missed?'response-deadline-missed':status==='pass'?(pending.length?'all-obligations-matched':'no-trigger-in-closed-window'):'window-or-obligations-open',observed,windowClosed,triggered:pending.length,matched,missed,outstanding,vacuous:status==='pass'&&pending.length===0,counterexample:firstMiss};
}
