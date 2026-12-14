const period=4;export default {initial:{reading:0},start(r){r.after(period,'tick')},jobs:{act(r,n){r.s.reading=n},tick(r){r.out(r.s.reading);r.after(period,'tick')}}}
