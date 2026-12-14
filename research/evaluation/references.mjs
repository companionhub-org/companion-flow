import {Model,lit as l,ref as r,op as o,set as s,print as p,emit as e,after as a,request as q} from '../g1/builder.mjs';
const plus=(x,y)=>o('+',r(x),typeof y==='number'?l(y):r(y));
const times=(x,y)=>o('*',r(x),l(y));
export const sources={
 'reactive-diamond':'signal stock=10 derive double=stock*2 derive plus=stock+1 derive total=double+plus event adjust(delta) on adjust(delta){stock=stock+delta print(total)}',
 'event-order':'signal x=1 event add(n) event note(v) on add(n){x=x+n print(x) emit note(x)} on add(n){x=x*2 print(x)} on note(v){print(v) print(x)}',
 'temporal-boundaries':'signal x=0 event add(n) on add(n){x=x+n print(x)} after 2 ms {x=x+2 print(x)} after 5 ms {x=x*3 print(x)}',
 'transaction-rollback':'signal x=2 derive ratio=12/x event setValue(v) event note(n) on setValue(v){x=v print(x) emit note(x)} on note(n){print(n)}',
 'alternative-effects':'signal reading=20 signal corrected=20 signal accepted=false derive difference=corrected-reading event done(id,ok,v) on done(id,ok,v){accepted=ok corrected=v print(accepted) print(difference)} after 2 ms {request mock(reading) then done print("requested")} after 6 ms {print(corrected)}'
};
export const ir={
 'reactive-diamond':new Model().signal('stock',10).derive('double',times('stock',2)).derive('plus',plus('stock',1)).derive('total',plus('double','plus')).event('adjust','delta').on('adjust',s('stock',plus('stock','delta')),p(r('total'))).build(),
 'event-order':new Model().signal('x',1).event('add','n').event('note','v').on('add',s('x',plus('x','n')),p(r('x')),e('note',r('x'))).on('add',s('x',times('x',2)),p(r('x'))).on('note',p(r('v')),p(r('x'))).build(),
 'temporal-boundaries':new Model().signal('x',0).event('add','n').on('add',s('x',plus('x','n')),p(r('x'))).start(a(2,s('x',plus('x',2)),p(r('x'))),a(5,s('x',times('x',3)),p(r('x')))).build(),
 'transaction-rollback':new Model().signal('x',2).derive('ratio',o('/',l(12),r('x'))).event('setValue','v').event('note','n').on('setValue',s('x',r('v')),p(r('x')),e('note',r('x'))).on('note',p(r('n'))).build(),
 'alternative-effects':new Model().signal('reading',20).signal('corrected',20).signal('accepted',false).derive('difference',o('-',r('corrected'),r('reading'))).event('done','id','ok','v').on('done',s('accepted',r('ok')),s('corrected',r('v')),p(r('accepted')),p(r('difference'))).start(a(2,q('mock',r('reading'),'done'),p(l('requested'))),a(6,p(r('corrected')))).build()
};
