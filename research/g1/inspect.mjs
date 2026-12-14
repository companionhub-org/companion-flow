// Read-only view; no Runtime or driver calls. Input is a stored trace, not a proof.
export function inspect(trace,index){
  if(!Number.isInteger(index)||index<0||index>=trace.records.length)throw RangeError('Record index');
  const record=trace.records[index];
  const terminalFault=index===trace.records.length-1 && record.kind==='fault' && trace.finalState?.lifecycle==='faulted';
  const state=record.state ?? (terminalFault?trace.finalState:undefined);
  return structuredClone({index,kind:record.kind,status:record.status,code:record.code??null,
    stateSource:record.state?'record':state?'finalState':'unavailable',
    time:state?.time??null,memory:state?.memory??null,derived:state?.derived??null,
    lifecycle:state?.lifecycle??null,fuel:state?.fuel??null,queue:state?.queue??null,
    item:record.item??null,itemAvailable:record.item!==undefined,
    outputs:record.outputs??[],requests:record.requests??[]});
}
