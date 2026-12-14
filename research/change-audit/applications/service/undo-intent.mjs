export default {
 initial:{waiting:0,completed:0,priority:0,credits:10,auditCount:0},
 derived:s=>({busy:s.waiting>4}),
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;s.waiting++;if(n>5)s.priority++;if(s.credits>0)s.credits--;r.after(8,'finish')},
 finish(r){r.s.waiting--;r.s.completed++;r.out(r.s.completed)},
 topup(r,n){r.s.credits+=n},promote(r,n){if(r.s.waiting>4)r.s.priority+=n}}
};
