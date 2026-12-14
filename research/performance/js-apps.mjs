// Separate, complete domain-specific JS application definitions, each variant
// encoded as a source file below. Scheduler is shared; no Flow runtime used.
export const apps={
 deposit:[`export default {initial:{balance:10}, jobs:{act(r,n){r.s.balance+=n;r.out(r.s.balance)}}}`, '+=n;', '+=n+1;'],
 stock:[`export default {initial:{stock:20}, jobs:{act(r,n){r.s.stock-=n;r.after(3,'refill')},refill(r){r.s.stock+=2}}}`, '+=2','+=1'],
 threshold:[`const alarm=s=>s.level>5;export default {initial:{level:0},derived:s=>({alarm:alarm(s)}),jobs:{act(r,n){r.s.level+=n;r.out(alarm(r.s))}}}`, '>5','>3'],
 usage:[`export default {initial:{usage:0},jobs:{act(r,n){r.s.usage+=n*2;r.out(r.s.usage)}}}`, '*2','*3'],
 lease:[`export default {initial:{active:0},jobs:{act(r){r.s.active++;r.after(5,'expire')},expire(r){r.s.active--;r.out(r.s.active)}}}`, "after(5,", "after(7,"],
 reminder:[`export default {initial:{pending:0},jobs:{act(r){r.s.pending++;r.after(4,'notify')},notify(r){r.s.pending--;r.out('remind')}}}`, "out('remind')", "out('cancel')"],
 retry:[`export default {initial:{attempts:0},jobs:{act(r){r.s.attempts++;r.after(2,'retry')},retry(r){r.s.attempts++;r.after(2,'last')},last(r){r.s.attempts++}}}`, 'last(r){r.s.attempts++}', 'last(r){r.s.attempts+=2}'],
 dispatch:[`export default {initial:{queued:0,delivered:0},jobs:{act(r,n){r.s.queued+=n;r.after(6,'deliver')},deliver(r){r.s.delivered++;r.out(r.s.delivered)}}}`, 'delivered++','delivered+=2'],
 sample:[`const period=3;export default {initial:{reading:0},start(r){r.after(period,'tick')},jobs:{act(r,n){r.s.reading=n},tick(r){r.out(r.s.reading);r.after(period,'tick')}}}`, 'period=3','period=4'],
 cascade:[`export default {initial:{total:0},jobs:{act(r,n){r.emit('add',n)},add(r,n){r.s.total+=n;r.out(r.s.total)}}}`, '+=n;','+=n+1;'],
 convert:[`const converted=s=>s.units*10;export default {initial:{units:1},derived:s=>({converted:converted(s)}),jobs:{act(r,n){r.s.units=n;r.out(converted(r.s))}}}`, '*10','*11'],
 rollback:[`export default {initial:{value:10,divisor:2},derived:s=>({result:s.value/s.divisor}),jobs:{act(r,n){const d=n;if(d===0){r.status='faulted';return}r.s.value+=2;r.s.divisor=d;r.out(r.s.value/d)}}}`, 'const d=n;', 'const d=n+1;']
};
