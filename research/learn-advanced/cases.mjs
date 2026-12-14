export const policies=[{threshold:2,timeout:4},{threshold:3,timeout:4},{threshold:2,timeout:6}];
export const submit=(at,track='A')=>({at,track,kind:'submit'}),grade=(at,track,id,score=1)=>({at,track,kind:'grade',id,score}),cancel=(at,track,id)=>({at,track,kind:'cancel',id});
export const early=[
 [submit(1),submit(1,'B'),grade(2,'A',1),grade(3,'B',1),submit(4),submit(5,'B')],
 [submit(1),submit(2),grade(5,'A',1),submit(5),submit(6,'B')],
 [submit(1),submit(1,'B'),cancel(2,'A',1),grade(3,'B',1),submit(3),grade(4,'A',1),grade(4,'A',2)],
 [submit(1),grade(2,'A',1),submit(2),grade(3,'A',2),submit(3),grade(4,'A',3),submit(4),grade(5,'A',4),submit(5),grade(6,'A',5),submit(6),grade(7,'A',6)],
 [submit(1,'B'),grade(2,'B',1),submit(3,'B'),grade(4,'B',2,0),submit(5,'B'),grade(6,'B',3,2),submit(7)],
 [submit(2),submit(2,'B'),cancel(3,'A',9),cancel(4,'A',1),submit(4),grade(5,'A',2),grade(6,'B',1)],
 [submit(7),submit(8,'B'),grade(8,'A',1,2)],
 [grade(1,'A',0),cancel(2,'B',0),submit(5),grade(6,'A',1),submit(7),submit(8,'B')]
];
export const late=[
 [grade(9,'A',1),grade(9,'B',1),submit(10),grade(11,'A',3),submit(11,'B')],
 [submit(9),submit(9,'B'),submit(10),grade(12,'A',2),grade(13,'B',2)],
 [cancel(9,'A',2),submit(9),grade(10,'A',2),grade(10,'B',1),submit(11,'B')],
 [submit(9),grade(10,'A',7),submit(11),grade(12,'A',8),submit(13),grade(14,'A',9),submit(15),grade(16,'A',10)],
 [submit(9,'B'),grade(10,'B',1,0),grade(11,'B',2,2),cancel(12,'B',3),submit(13,'B')],
 [submit(9),submit(9,'B'),cancel(10,'A',1),grade(11,'B',1),grade(12,'A',1),submit(12)],[],
 [submit(18),submit(19,'B'),grade(20,'A',2),grade(20,'B',2)]
];
export const cases=early.flatMap(a=>late.map(b=>({horizon:20,actions:[...a,...b]})));
export const mutants=['slide','stale','bad-score','late','lost-progress','uncapped','wrong-cancel','cross-cancel'];
let seed=20261208;function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;}
export const generated=Array.from({length:40},()=>({horizon:24,actions:Array.from({length:24},(_,i)=>{const t=i+1,track=rnd(2)?'A':'B',k=rnd(3);return k===0?submit(t,track):k===1?grade(t,track,rnd(5),rnd(3)):cancel(t,track,rnd(5));})}));
