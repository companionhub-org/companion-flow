// G1.2 comparison contract: all record kinds, action order, complete queue items,
// effect lifecycle/IDs, committed values, outputs and terminal metadata.
// Excluded: Flow-specific fuel/caps/encoding/version and program schema.
// Missing state remains null, not guessed. Exact Replay is checked separately.
export function projectState(s){
  return s?{memory:s.memory,derived:s.derived,queue:s.queue,time:s.time,next:s.next,
    lifecycle:s.lifecycle,pending:s.pending??[]}:null;
}
export function projection(t){
  return {actions:t.actions,records:t.records.map(z=>({kind:z.kind,status:z.status,
    code:z.code??null,item:z.item??null,action:z.action??null,outputs:z.outputs??[],
    requests:z.requests??[],state:projectState(z.state)})),final:projectState(t.finalState)};
}
