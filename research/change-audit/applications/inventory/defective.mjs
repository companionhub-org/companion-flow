export default {
 initial:{stock:30,backlog:0,shipped:0,reorders:0,auditCount:0},
 derived:s=>({low:s.stock<8}),
 jobs:{act(r,n){const s=r.s;s.auditCount+=2;const available=s.stock>=n;
 if(available){s.shipped+=n;s.stock-=n}else{s.backlog+=n}
 if(s.stock<8)s.reorders++;r.after(5,'restock')},
 restock(r){r.s.stock+=4;r.out(r.s.stock)},
 supply(r,n){r.s.stock+=n},cancel(r,n){r.s.backlog=Math.max(0,r.s.backlog-n)}}
};
