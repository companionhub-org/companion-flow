export default {initial:{value:10,divisor:2},derived:s=>({result:s.value/s.divisor}),jobs:{act(r,n){const d=n+1;if(d===0){r.status='faulted';return}r.s.value+=2;r.s.divisor=d;r.out(r.s.value/d)}}}
