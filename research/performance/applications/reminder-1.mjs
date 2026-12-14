export default {initial:{pending:0},jobs:{act(r){r.s.pending++;r.after(4,'notify')},notify(r){r.s.pending--;r.out('cancel')}}}
