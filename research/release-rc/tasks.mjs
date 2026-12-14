const t=(id,title,source,old,next,reference,inputs='act',horizon=12)=>({id,title,source,old,next,reference,inputs,horizon});
export const tasks=[
 t('deposit','Account deposits',`signal balance = 10\nevent act(n)\non act(n) { balance = balance + n print(balance) }`,'balance + n','balance + n + 1',(r,m,n)=>{r.s.balance+=n+(m?1:0);r.out(r.s.balance)}),
 t('stock','Stock issue and replenishment',`signal stock = 20\nevent act(n)\non act(n) { stock = stock - n after 3 ms { stock = stock + 2 } }`,'stock + 2','stock + 1',(r,m,n)=>{r.s.stock-=n;r.after(3,()=>r.s.stock+=m?1:2)}),
 t('threshold','Alarm threshold',`signal level = 0\nderive alarm = 5 < level\nevent act(n)\non act(n) { level = level + n print(alarm) }`,'5 < level','3 < level',(r,m,n)=>{r.s.level+=n;r.out(r.s.level>(m?3:5))}),
 t('usage','Metered usage',`signal usage = 0\nevent act(n)\non act(n) { usage = usage + n * 2 print(usage) }`,'n * 2','n * 3',(r,m,n)=>{r.s.usage+=n*(m?3:2);r.out(r.s.usage)}),
 t('lease','Expiring resource lease',`signal active = 0\nevent act(n)\non act(n) { active = active + 1 after 5 ms { active = active - 1 print(active) } }`,'5 ms','7 ms',(r,m)=>{r.s.active++;r.after(m?7:5,()=>{r.s.active--;r.out(r.s.active)})}),
 t('reminder','Reminder queue',`signal pending = 0\nevent act(n)\non act(n) { pending = pending + 1 after 4 ms { pending = pending - 1 print("remind") } }`,'"remind"','"cancel"',(r,m)=>{r.s.pending++;r.after(4,()=>{r.s.pending--;r.out(m?'cancel':'remind')})}),
 t('retry','Retry attempts',`signal attempts = 0\nevent act(n)\non act(n) { attempts = attempts + 1 after 2 ms { attempts = attempts + 1 after 2 ms { attempts = attempts + 1 } } }`,'after 2 ms { attempts = attempts + 1 }','after 2 ms { attempts = attempts + 2 }',(r,m)=>{r.s.attempts++;r.after(2,()=>{r.s.attempts++;r.after(2,()=>r.s.attempts+=m?2:1)})}),
 t('dispatch','Delayed dispatch',`signal queued = 0\nsignal delivered = 0\nevent act(n)\non act(n) { queued = queued + n after 6 ms { delivered = delivered + 1 print(delivered) } }`,'delivered + 1','delivered + 2',(r,m,n)=>{r.s.queued+=n;r.after(6,()=>{r.s.delivered+=m?2:1;r.out(r.s.delivered)})}),
 t('sample','Periodic sensor sample',`signal reading = 0\nevent act(n)\non act(n) { reading = n }\nevery 3 ms { print(reading) }`,'3 ms','4 ms',(r,m,n)=>{r.s.reading=n}),
 t('cascade','Event cascade',`signal total = 0\nevent act(n)\nevent add(n)\non act(n) { emit add(n) }\non add(n) { total = total + n print(total) }`,'total + n','total + n + 1',(r,m,n)=>r.emit(()=>{r.s.total+=n+(m?1:0);r.out(r.s.total)})),
 t('convert','Unit conversion',`signal units = 1\nderive converted = units * 10\nevent act(n)\non act(n) { units = n print(converted) }`,'units * 10','units * 11',(r,m,n)=>{r.s.units=n;r.out(n*(m?11:10))}),
 t('rollback','Invalid denominator rollback',`signal value = 10\nsignal divisor = 2\nderive result = value / divisor\nevent act(n)\non act(n) { value = value + 2 divisor = n print(result) }`,'divisor = n','divisor = n + 1',(r,m,n)=>{let d=n+(m?1:0);if(d===0){r.status='faulted';return}r.s.value+=2;r.s.divisor=d;r.out(r.s.value/d)})
];
export const scenarios=[[],[[1,1]],[[1,2],[2,4]],[[1,0],[5,3]]];
export const source=(t,m)=>m?t.source.replace(t.old,t.next):t.source;
export const plan=(t,scenario)=>[{until:4,inputs:scenario.filter(([at])=>at<=4).map(([at,n])=>({kind:'inject',name:'act',args:[n],at}))},{until:t.horizon,inputs:scenario.filter(([at])=>at>4).map(([at,n])=>({kind:'inject',name:'act',args:[n],at}))}];
