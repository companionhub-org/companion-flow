export default {initial:{queued:0,delivered:0},jobs:{act(r,n){r.s.queued+=n;r.after(6,'deliver')},deliver(r){r.s.delivered+=2;r.out(r.s.delivered)}}}
