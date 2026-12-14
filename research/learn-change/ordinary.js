export function run(c, inputs, until) {
    const state = { pendingA: 0, pendingB: 0, doneA: 0, doneB: 0 };
    const outputs = [], samples = [];
    const queue = inputs.map((i, seq) => ({ name: i.name, at: i.at, seq }));
    let next = queue.length;
    while (queue.length) {
        queue.sort((a, b) => a.at - b.at || a.seq - b.seq);
        const e = queue[0];
        if (e.at > until)
            break;
        queue.shift();
        const k = e.name.endsWith('A') ? 'A' : 'B';
        const p = k === 'A' ? 'pendingA' : 'pendingB', d = k === 'A' ? 'doneA' : 'doneB';
        let value;
        if (e.name === 'submit' + k) {
            state[p]++;
            value = 'request' + k;
            queue.push({ name: 'finish' + k, at: e.at + (k === 'A' ? c.a : c.b), seq: next++ });
        }
        else if (e.name === 'finish' + k) {
            state[p]--;
            state[d]++;
            value = 'done' + k;
        }
        else if (e.name === 'audit' + k) {
            value = state[(k === 'A' ? c.wrongAuditA : c.wrongAuditB) ? (k === 'A' ? 'doneB' : 'doneA') : d];
        }
        else
            throw Error('unknown action');
        outputs.push({ at: e.at, value });
        samples.push({ ...state });
    }
    return { state, outputs, samples, queued: queue.length };
}
