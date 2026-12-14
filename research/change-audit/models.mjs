// Four authored medium-size synthetic models; independent JS domain implementations.
// Intentional change: count two audit units per act instead of one. Preserve
// declared public behavior, including timed output, across the finite plans.
export const models=[
{id:'inventory',observe:['stock','backlog','shipped','reorders'],source:`signal stock = 30
signal backlog = 0
signal shipped = 0
signal reorders = 0
signal auditCount = 0
derive low = stock < 8
event act(n)
event supply(n)
event cancel(n)
on act(n) {
  auditCount = auditCount + 1
  backlog = backlog + if(stock < n, n, 0)
  shipped = shipped + if(stock < n, 0, n)
  stock = stock - if(stock < n, 0, n)
  reorders = reorders + if(low, 1, 0)
  after 5 ms { stock = stock + 3 print(stock) }
}
on supply(n) { stock = stock + n }
on cancel(n) { backlog = if(backlog < n, 0, backlog - n) }
`,bad:['stock + 3','stock + 4'],js:`export default {
 initial:{stock:30,backlog:0,shipped:0,reorders:0,auditCount:0},
 derived:s=>({low:s.stock<8}),
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;const available=s.stock>=n;
 if(available){s.shipped+=n;s.stock-=n}else{s.backlog+=n}
 if(s.stock<8)s.reorders++;r.after(5,'restock')},
 restock(r){r.s.stock+=3;r.out(r.s.stock)},
 supply(r,n){r.s.stock+=n},cancel(r,n){r.s.backlog=Math.max(0,r.s.backlog-n)}}
};
`,jsBad:['stock+=3','stock+=4'],events:['supply','cancel']},
{id:'service',observe:['waiting','completed','priority','credits'],source:`signal waiting = 0
signal completed = 0
signal priority = 0
signal credits = 10
signal auditCount = 0
derive busy = 4 < waiting
event act(n)
event topup(n)
event promote(n)
on act(n) {
 auditCount = auditCount + 1
 waiting = waiting + 1
 priority = priority + if(5 < n, 1, 0)
 credits = credits - if(0 < credits, 1, 0)
 after 6 ms { waiting = waiting - 1 completed = completed + 1 print(completed) }
}
on topup(n) { credits = credits + n }
on promote(n) { priority = priority + if(busy, n, 0) }
`,bad:['after 6 ms','after 8 ms'],js:`export default {
 initial:{waiting:0,completed:0,priority:0,credits:10,auditCount:0},
 derived:s=>({busy:s.waiting>4}),
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;s.waiting++;if(n>5)s.priority++;if(s.credits>0)s.credits--;r.after(6,'finish')},
 finish(r){r.s.waiting--;r.s.completed++;r.out(r.s.completed)},
 topup(r,n){r.s.credits+=n},promote(r,n){if(r.s.waiting>4)r.s.priority+=n}}
};
`,jsBad:["after(6,'finish')","after(8,'finish')"],events:['topup','promote']},
{id:'energy',observe:['battery','served','deficit','samples'],source:`signal battery = 25
signal served = 0
signal deficit = 0
signal samples = 0
signal auditCount = 0
derive depleted = battery < 4
event act(n)
event charge(n)
event shed(n)
on act(n) {
 auditCount = auditCount + 1
 served = served + if(battery < n, battery, n)
 deficit = deficit + if(battery < n, n - battery, 0)
 battery = if(battery < n, 0, battery - n)
}
on charge(n) { battery = if(40 < battery + n, 40, battery + n) }
on shed(n) { deficit = if(deficit < n, 0, deficit - n) }
every 4 ms { samples = samples + 1 battery = if(depleted, battery + 2, battery) print(battery) }
`,bad:['battery + 2','battery + 3'],js:`export default {
 initial:{battery:25,served:0,deficit:0,samples:0,auditCount:0},
 derived:s=>({depleted:s.battery<4}),start(r){r.after(4,'sample')},
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;const used=Math.min(s.battery,n);s.served+=used;s.deficit+=n-used;s.battery-=used},
 charge(r,n){r.s.battery=Math.min(40,r.s.battery+n)},shed(r,n){r.s.deficit=Math.max(0,r.s.deficit-n)},
 sample(r){const s=r.s;s.samples++;if(s.battery<4)s.battery+=2;r.out(s.battery);r.after(4,'sample')}}
};
`,jsBad:['battery+=2','battery+=3'],events:['charge','shed']},
{id:'learning',observe:['mastery','attempts','passed','reviews'],source:`signal mastery = 10
signal attempts = 0
signal passed = 0
signal reviews = 0
signal auditCount = 0
derive ready = 49 < mastery
event act(n)
event practice(n)
event revise(n)
on act(n) {
 auditCount = auditCount + 1
 attempts = attempts + 1
 passed = passed + if(5 < n, 1, 0)
 mastery = if(100 < mastery + n, 100, mastery + n)
 after 7 ms { reviews = reviews + if(ready, 1, 2) print(reviews) }
}
on practice(n) { mastery = if(100 < mastery + n, 100, mastery + n) }
on revise(n) { mastery = if(mastery < n, 0, mastery - n) }
`,bad:['if(ready, 1, 2)','if(ready, 1, 3)'],js:`export default {
 initial:{mastery:10,attempts:0,passed:0,reviews:0,auditCount:0},
 derived:s=>({ready:s.mastery>49}),
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;s.attempts++;if(n>5)s.passed++;s.mastery=Math.min(100,s.mastery+n);r.after(7,'review')},
 review(r){r.s.reviews+=r.s.mastery>49?1:2;r.out(r.s.reviews)},
 practice(r,n){r.s.mastery=Math.min(100,r.s.mastery+n)},revise(r,n){r.s.mastery=Math.max(0,r.s.mastery-n)}}
};
`,jsBad:['?1:2','?1:3'],events:['practice','revise']}
];
const inj=(at,name,n)=>({kind:'inject',name,args:[n],at});
export function cases(m){return Array.from({length:6},(_,i)=>({id:`case${i}`,plan:[
 {until:4,inputs:[inj(1,'act',6),inj(2,'act',8),inj(3,m.events[0],3),inj(4,'act',7)]},
 {until:8,inputs:[inj(5,'act',3),inj(6,m.events[1],2),inj(7,'act',9),inj(8,'act',4)]},
 {until:12,inputs:[inj(9,'act',i+1),inj(10,m.events[0],i*2),inj(11,'act',10-i)]},
 {until:16,inputs:[inj(13,m.events[1],i),inj(15,'act',i+2)]},
 {until:30,inputs:[]}],expect:{auditCount:18}}));}
