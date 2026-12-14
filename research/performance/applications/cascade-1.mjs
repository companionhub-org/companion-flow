export default {initial:{total:0},jobs:{act(r,n){r.emit('add',n)},add(r,n){r.s.total+=n+1;r.out(r.s.total)}}}
