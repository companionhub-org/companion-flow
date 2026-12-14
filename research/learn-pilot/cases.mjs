export const ask=()=>({kind:'ask'}),g=(id,score=1)=>({kind:'grade',id,score}),c=id=>({kind:'cancel',id});
export const early=[
 [ask(),g(1),ask(),g(2)],
 [ask(),ask(),g(1),ask()],
 [ask(),g(9),g(1,2),g(1)],
 [ask(),g(1,0),ask(),g(2,0)],
 [ask(),c(9),c(1),ask()],
 [ask(),g(1),ask(),g(2),ask(),g(3)],
 [g(0),c(0),ask(),g(1)],
 [ask(),g(1),ask(),g(2),ask(),g(3),ask(),g(4)]
];
export const late=[
 [ask(),g(2),ask(),g(3)],
 [ask(),ask(),g(1),g(2),g(3),g(4),g(5)],
 [g(2,0),c(2),ask(),g(3,0)],
 [c(1),c(2),c(3),c(4),ask()],
 [ask(),g(3,2),g(3),ask(),g(4)],
 [ask(),g(3),ask(),g(4),ask(),g(5),ask(),g(6),ask(),g(7),ask(),g(8)],
 [g(99),g(0,0),c(99),ask()],
 [ask(),g(2,0),g(3,0),g(4,0),g(5,0),ask()]
];
export const cases=early.flatMap(a=>late.map(b=>[...a,...b]));
export const mutants=['duplicate','wrong-id','invalid-score','lost-progress','uncapped','wrong-cancel','missing-output'];
let seed=1208;function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;}
export const generated=Array.from({length:100},()=>Array.from({length:24},()=>{const k=rnd(3);return k===0?ask():k===1?g(rnd(9),rnd(3)):c(rnd(9));}));
