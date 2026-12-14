import {Runtime,replay,canonical} from '../dist/runtime.js';
const lit=lit=>({lit}),ref=ref=>({ref}),op=(op,left,right)=>({op,left,right});
const program={
 signals:{temperature:20,humidity:40},
 derives:[{name:'index',expr:op('+',ref('temperature'),op('/',ref('humidity'),lit(10)))}],
 events:{sensor:['t','h']},
 handlers:[{event:'sensor',body:[{set:'temperature',value:ref('t')},{set:'humidity',value:ref('h')},{print:ref('index')}]}],
 bootstrap:[{after:5000,body:[{emit:'sensor',args:[lit(25),lit(60)]}]}]
};
const runtime=new Runtime(program);
console.log('Initial:',runtime.state().memory,runtime.state().derived);
runtime.runUntil(5000);
for(const r of runtime.trace().records.filter(x=>x.item)) console.log('Tag',r.item.key,'outputs',r.outputs,'derived',r.state.derived);
console.log('Replay identical:',canonical(replay(program,runtime.trace()).trace())===canonical(runtime.trace()));
