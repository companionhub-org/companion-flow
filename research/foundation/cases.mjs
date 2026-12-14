// Domain fixtures and explicit contract. Oracle consumes plain inputs, not Flow code or traces.
export const inject=(name,n,at)=>({kind:'inject',name,args:[n],at});
const stage=(until,inputs=[])=>({until,inputs});
const label=(i,inputs)=>({label:`c${i}`,inputs});
const pred=(op,name,right)=>({op,left:{ref:name},right});
const req=(id,name,op,right)=>({id,scope:'commits',predicate:pred(op,name,right)});
const base={version:'flow-exploration-2-preview',maxWitnesses:3};
const warehouseSource=`signal stock=12 signal reserved=0 signal shipped=0 signal received=0
 derive accounted=stock+reserved+shipped derive supplied=12+received
 event intake(n) event reserve(n) event pack(n)
 on intake(n){stock=stock+n received=received+n print(stock)}
 on reserve(n){stock=stock-n reserved=reserved+n emit pack(n) print(stock)}
 on pack(n){reserved=reserved-n shipped=shipped+n print(shipped)}
 every 3 ms {print(accounted)}`;
const first=[[],[inject('reserve',4,2)],[inject('intake',5,3),inject('reserve',13,3)],
 [inject('reserve',13,3),inject('intake',5,3)],[inject('reserve',5,8)],
 [inject('reserve',3,4),inject('intake',4,2)],[inject('reserve',0,4)],
 [inject('reserve',11,2),inject('reserve',2,2)]];
const second=[[],[inject('reserve',3,5)],[inject('intake',5,6),inject('reserve',8,6)],
 [inject('reserve',8,6),inject('intake',5,6)],[inject('reserve',2,10)],
 [inject('reserve',7,8),inject('intake',1,5)],[inject('reserve',0,9)],
 [inject('reserve',2,8),inject('reserve',4,8)]];
export const warehouse={...base,baseline:warehouseSource,candidate:warehouseSource.replace('shipped=shipped+n','shipped=shipped+n*2'),prefix:[stage(1)],suffix:[stage(4),stage(9)],axes:[{name:'early',stage:0,choices:first.map((x,i)=>label(i,x))},{name:'late',stage:1,choices:second.map((x,i)=>label(i,x))}],observe:['stock','reserved','shipped','received','accounted','supplied'],requirements:[req('stock','stock','gte',{lit:0}),req('conservation','accounted','eq',{ref:'supplied'}),req('reserved','reserved','gte',{lit:0})],maxScenarios:64};
const cases=first.flatMap(a=>second.map(b=>({plan:[stage(1),stage(4,a),stage(9,b)]})));
const resp=(at,value,id=1)=>({kind:'respond',id,ok:true,value,at});
const responses=[null,resp(2,2),resp(3,3),resp(4,6),resp(5,12),resp(6,4),resp(7,2),resp(2,0),resp(3,0),resp(4,0),resp(5,0),resp(6,0),resp(2,-2),resp(5,-3),resp(2,2,99),resp(7,0)];
export const service={...base,baseline:`signal reading=4 derive inverse=12/reading event begin() event received(id,ok,v) on begin(){print("request") request instrument(12) then received} on received(id,ok,v){reading=v print("response") print(inverse)}`,prefix:[stage(1,[{kind:'inject',name:'begin',args:[],at:1}])],suffix:[stage(3),stage(6)],axes:[{name:'reply',stage:0,choices:responses.map((x,i)=>label(i,x?[x]:[]))}],observe:['reading','inverse'],requirements:[{id:'timely',scope:'response',from:0,through:1,within:3,trigger:'request',response:'response'},req('positive','reading','gte',{lit:0})],capabilities:{instrument:'number'},maxScenarios:16};
export const scheduling={...base,baseline:`signal size=0 signal work=0 derive expected=size*2 event job(v) on job(v){size=v work=v*4 print("request") after 4 ms {print("response")}}`,prefix:[stage(0)],suffix:[stage(10)],axes:[{name:'job',stage:0,choices:[1,3,5,7].map((v,i)=>label(i,[inject('job',v,i+1)]))}],observe:['size','work','expected'],requirements:[{id:'amount',scope:'final',predicate:pred('eq','work',{ref:'expected'})},{id:'timely',scope:'response',from:0,through:4,within:3,trigger:'request',response:'response'}],maxScenarios:4};
export const oracleInput={warehouse:cases,service:responses.map(response=>({response})),optimization:{multipliers:[1,2,3],delays:[1,2,3],sizes:[1,3,5,7],times:[1,2,3,4]}};
