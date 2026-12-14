export default {initial:{active:0},jobs:{act(r){r.s.active++;r.after(5,'expire')},expire(r){r.s.active--;r.out(r.s.active)}}}
