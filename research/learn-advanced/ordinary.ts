export type Track='A'|'B';
export type Action={at:number,track:Track,kind:'submit'|'grade'|'cancel',id?:number,score?:number};
export type Policy={threshold:number,timeout:number};
export type Course={level:number,progress:number,streak:number,active:number,serial:number,deadline:number,expired:number};
export type State=Record<Track,Course>;
export type Row={at:number,inputs:{output:number|boolean,state:State}[],state:State};
export type Scenario={horizon:number,actions:Action[]};
const course=():Course=>({level:2,progress:0,streak:0,active:0,serial:0,deadline:0,expired:0});
export const initial=():State=>({A:course(),B:course()});
const copy=(s:State):State=>({A:{...s.A},B:{...s.B}});
export function run(scenario:Scenario,policy:Policy,variant='normal',start=0,base=initial()):Row[]{
 const s=copy(base),rows:Row[]=[];let i=0;
 for(let t=start+1;t<=scenario.horizon;t++){
  for(const c of [s.A,s.B])if(c.active&&t>=c.deadline+(variant==='late'?1:0)){c.active=0;c.deadline=0;c.expired++;if(variant==='lost-progress')c.progress=0;}
  const inputs:Row['inputs']=[];
  while(i<scenario.actions.length&&scenario.actions[i].at===t){const a=scenario.actions[i++],c=s[a.track];let output:number|boolean;
   if(a.kind==='submit'){if(!c.active){c.active=++c.serial;c.deadline=t+policy.timeout;}else if(variant==='slide')c.deadline=t+policy.timeout;output=c.active;}
   else {const same=c.active>0&&(c.active===a.id||(a.kind==='grade'?variant==='stale':variant==='wrong-cancel'));const valid=same&&(a.kind==='cancel'||a.score===0||a.score===1||variant==='bad-score');output=valid;
    if(valid){c.active=0;c.deadline=0;if(a.kind==='cancel'){if(variant==='cross-cancel'){const other=s[a.track==='A'?'B':'A'];other.active=0;other.deadline=0;}}else if(a.score===1){c.progress++;if(++c.streak>=policy.threshold){c.streak=0;c.level=variant==='uncapped'?c.level+1:Math.min(4,c.level+1);}}else{c.streak=0;c.level=Math.max(1,c.level-1);}}}
   inputs.push({output,state:copy(s)});
  }rows.push({at:t,inputs,state:copy(s)});
 }if(i!==scenario.actions.length)throw Error('invalid schedule');return rows;
}
