// Scenario-specific imperative TypeScript/JavaScript alternative, no Flow imports.
// Independent expected ordering: t=4 refill timer schedules work after the drain;
// at t=8 the initially scheduled checkpoint precedes the recurring drain.
export function reservoirReference() {
  let level=10;
  const output=[], tags=[];
  const drain=t=>{level-=2; output.push(level,level<8);tags.push([t,0]);};
  drain(2);drain(4);
  level+=5;output.push('refilled',level*10);tags.push([4,1]);
  drain(6);output.push('checkpoint');tags.push([8,0]);drain(8);
  return {output,tags,memory:{level,rate:2},derived:{reserve:level*10,low:level<8}};
}
