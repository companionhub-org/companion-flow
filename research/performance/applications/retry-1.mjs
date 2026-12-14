export default {initial:{attempts:0},jobs:{act(r){r.s.attempts++;r.after(2,'retry')},retry(r){r.s.attempts++;r.after(2,'last')},last(r){r.s.attempts+=2}}}
