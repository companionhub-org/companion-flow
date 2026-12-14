import { Kernel, ArchiveAbort, FlowError, canonical } from './kernel.js';
export { parse } from './parser.js';
export { canonical } from './kernel.js';
const integer = (x) => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
const keys = (o, ks) => typeof o === 'object' && o !== null && !Array.isArray(o) && Object.keys(o).length === ks.length && ks.every(k => Object.hasOwn(o, k));
function bad() { throw new Error('E_PLAN'); }
function validatePlan(plan) {
    canonical(plan, 1_000_000);
    if (!Array.isArray(plan) || plan.length < 1 || plan.length > 1000)
        bad();
    let frontier = -1;
    for (const s of plan) {
        if (!keys(s, ['until', 'inputs']) || !integer(s.until) || s.until <= frontier || !Array.isArray(s.inputs))
            bad();
        for (const a of s.inputs) {
            if (!a || !integer(a.at) || a.at <= frontier)
                bad();
            if (a.kind === 'inject') {
                if (!keys(a, ['kind', 'name', 'args', 'at']) || typeof a.name !== 'string' || !Array.isArray(a.args))
                    bad();
            }
            else if (a.kind === 'respond') {
                if (!keys(a, ['kind', 'id', 'ok', 'value', 'at']) || !integer(a.id) || typeof a.ok !== 'boolean')
                    bad();
            }
            else
                bad();
        }
        frontier = s.until;
    }
    return structuredClone(plan);
}
// Unexported brand: only an existing trusted session may seed a live fork.
const FORK = Symbol('trusted-live-fork');
/** Fixed-plan, closed barrier execution. Slicing is infrastructure only. */
export class BatchSession {
    #kernel;
    #plan;
    #pos = { stage: 0, input: 0, frontier: null, progress: 0, status: 'paused', diagnostic: null };
    constructor(program, plan, limits = {}, capabilities = {}) {
        this.#plan = validatePlan(plan);
        if (typeof program === 'object' && program !== null && FORK in program) {
            const parent = program[FORK];
            this.#kernel = parent.#kernel.fork();
            this.#pos = { ...parent.#pos, status: 'paused' };
            return;
        }
        this.#kernel = new Kernel(program, limits, capabilities);
        if (this.#kernel.lifecycle() === 'faulted') {
            this.#pos.status = 'faulted';
            this.#pos.diagnostic = this.#kernel.lastDiagnostic() ?? 'E_FAULT';
        }
    }
    /** Extend only a successfully closed plan. No replay, no budget reset.
     * Admitted future work and accepted responses remain in the live kernel.
     * A persisted trace still requires replayBatch before it can seed a fork.
     */
    forkAtBarrier(suffix) {
        const p = this.#pos;
        if (p.status !== 'complete' || p.stage !== this.#plan.length || p.input !== 0 || p.frontier !== this.#plan.at(-1)?.until)
            throw new Error('E_CUT');
        if (!Array.isArray(suffix) || suffix.length === 0)
            throw new Error('E_SUFFIX');
        canonical(suffix, 1_000_000);
        return new BatchSession({ [FORK]: this }, [...this.#plan, ...suffix]);
    }
    position() { return structuredClone(this.#pos); }
    recordCount() { return this.#kernel.recordCount(); }
    state() { return this.#kernel.state(); }
    trace() { return { ...this.#kernel.trace(), plan: structuredClone(this.#plan), position: this.position() }; }
    advance(maxUnits = 1) {
        if (!integer(maxUnits) || maxUnits < 1 || maxUnits > 10000)
            throw new Error('E_SLICE');
        for (let i = 0; i < maxUnits && this.#pos.status === 'paused'; i++)
            this.#unit();
        return this.position();
    }
    /** Bounded advancement that never crosses a closed stage. Same units and
     * resource charging as advance(); avoids allocating a position per unit. */
    advanceToBarrier(maxUnits = 10000) {
        if (!integer(maxUnits) || maxUnits < 1 || maxUnits > 10000)
            throw new Error('E_SLICE');
        const stage = this.#pos.stage;
        for (let i = 0; i < maxUnits && this.#pos.status === 'paused' && this.#pos.stage === stage; i++)
            this.#unit();
        return this.position();
    }
    #unit() {
        const p = this.#pos, s = this.#plan[p.stage];
        p.progress++;
        try {
            if (p.input < s.inputs.length) {
                this.#kernel.admitOne(s.inputs[p.input]);
                p.input++;
                return;
            }
            const next = this.#kernel.nextTime();
            if (next !== null && next <= s.until) {
                this.#kernel.dispatchOne();
                if (this.#kernel.lifecycle() === 'faulted') {
                    p.status = 'faulted';
                    p.diagnostic = this.#kernel.lastDiagnostic() ?? 'E_FAULT';
                }
                return;
            }
            p.frontier = s.until;
            p.stage++;
            p.input = 0;
            if (p.stage === this.#plan.length)
                p.status = 'complete';
        }
        catch (e) {
            if (e instanceof ArchiveAbort) {
                p.status = 'infrastructure-abort';
                p.diagnostic = e.message;
            }
            else if (e instanceof FlowError) {
                p.status = 'rejected';
                p.diagnostic = e.code;
            }
            else
                throw e;
        }
    }
}
/** Exact consistency of a fixed-plan prefix; no claim about provenance or crash recovery. */
export function replayBatch(trace) {
    try {
        const expected = canonical(trace);
        if (trace.version !== 'tstm-batch-1-preview' || !integer(trace.position?.progress) || trace.position.progress > trace.records.length + trace.plan.length + 1)
            throw new Error('E_REPLAY');
        const s = new BatchSession(trace.program, trace.plan, trace.limits, trace.capabilities);
        let left = trace.position.progress;
        while (left > 0 && s.position().status === 'paused') {
            const n = Math.min(left, 10000);
            s.advance(n);
            left -= n;
        }
        if (canonical(s.trace()) !== expected)
            throw new Error('E_REPLAY');
        return s;
    }
    catch {
        throw new Error('E_REPLAY');
    }
}
