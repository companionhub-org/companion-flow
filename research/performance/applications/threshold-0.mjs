const alarm=s=>s.level>5;export default {initial:{level:0},derived:s=>({alarm:alarm(s)}),jobs:{act(r,n){r.s.level+=n;r.out(alarm(r.s))}}}
