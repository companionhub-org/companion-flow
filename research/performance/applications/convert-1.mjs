const converted=s=>s.units*11;export default {initial:{units:1},derived:s=>({converted:converted(s)}),jobs:{act(r,n){r.s.units=n;r.out(converted(r.s))}}}
