export default {initial:{stock:20}, jobs:{act(r,n){r.s.stock-=n;r.after(3,'refill')},refill(r){r.s.stock+=2}}}
