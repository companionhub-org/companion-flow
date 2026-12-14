export default {
 initial:{battery:25,served:0,deficit:0,samples:0,auditCount:0},
 derived:s=>({depleted:s.battery<4}),start(r){r.after(4,'sample')},
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;const used=Math.min(s.battery,n);s.served+=used;s.deficit+=n-used;s.battery-=used},
 charge(r,n){r.s.battery=Math.min(40,r.s.battery+n)},shed(r,n){r.s.deficit=Math.max(0,r.s.deficit-n)},
 sample(r){const s=r.s;s.samples++;if(s.battery<4)s.battery+=3;r.out(s.battery);r.after(4,'sample')}}
};
