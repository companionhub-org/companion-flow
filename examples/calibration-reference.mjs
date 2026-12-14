// Independent, deliberately scenario-specific JS oracle. No Flow import.
// Fixed fixture: read at 5ms, host responds at 8ms, observe at 10ms.
// This is not a competing general runtime or a speed benchmark.
export function calibrationReference(reading=20, returned=23){
 let corrected=reading,accepted=false;
 const output=[];
 output.push('calibration requested'); // t=5
 accepted=true;corrected=returned; // t=8, result admission already simulated
 output.push(accepted,corrected-reading);
 output.push(corrected); // t=10
 return {output,memory:{reading,corrected,accepted},derived:{difference:corrected-reading}};
}
