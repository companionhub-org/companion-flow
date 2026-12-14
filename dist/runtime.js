const defaults = {
    fuel: 100000,
    perTransaction: 10000,
    queue: 1000,
    microstep: 1000,
    string: 4096,
    journal: 1000,
    outputs: 1000,
    recordChars: 500000,
    historyChars: 8_000_000,
    programChars: 500_000,
    stateChars: 500_000,
    pendingEffects: 128,
    outputChars: 100_000,
};
export class FlowError extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
function fail(code) {
    throw new FlowError(code);
}
function checked(n, code = 'E_TIME') {
    if (!Number.isSafeInteger(n) || n < 0)
        fail(code);
    return n === 0 ? 0 : n;
}
const own = (o, k) => Object.hasOwn(o, k);
const cmp = (a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2];
const clone = (v) => structuredClone(v);
function dict(o = {}) {
    return Object.assign(Object.create(null), o);
}
// Closed JSON data model. Bound traversal before cloning or evaluation.
// An admitted record has at most COMPONENT_DEPTH levels. A trace adds
// exactly two levels (root + records/actions array). Keep component limits
// unchanged; size already bounds node count because every node emits >=1 char.
const COMPONENT_DEPTH = 128;
const TRACE_DEPTH = COMPONENT_DEPTH + 2;
export function canonical(v, maxChars = 64_000_000, maxNodes = maxChars) {
    return encodeCanonical(v, maxChars, maxNodes, TRACE_DEPTH);
}
function componentCanonical(v, maxChars = 64_000_000) {
    return encodeCanonical(v, maxChars, maxChars, COMPONENT_DEPTH);
}
function encodeCanonical(v, maxChars, maxNodes, maxDepth) {
    const parts = [];
    let size = 0, nodes = 0;
    const active = new Set();
    const put = (s) => {
        size += s.length;
        if (size > maxChars)
            fail('E_LIMIT');
        parts.push(s);
    };
    const walk = (v, depth) => {
        if (depth > maxDepth || ++nodes > maxNodes)
            fail('E_LIMIT');
        if (v === null || typeof v === 'boolean' || typeof v === 'string') {
            if (typeof v === 'string' && v.length > maxChars - size)
                fail('E_LIMIT');
            put(JSON.stringify(v));
            return;
        }
        if (typeof v === 'number' && Number.isFinite(v)) {
            put(JSON.stringify(v === 0 ? 0 : v));
            return;
        }
        if (typeof v !== 'object' || v === null || active.has(v))
            fail('E_TYPE');
        active.add(v);
        const keys = Reflect.ownKeys(v);
        const prop = (key) => {
            const d = Object.getOwnPropertyDescriptor(v, key);
            if (!d || !d.enumerable || !('value' in d))
                fail('E_TYPE');
            return d.value;
        };
        if (Array.isArray(v)) {
            if (Object.getPrototypeOf(v) !== Array.prototype || keys.length !== v.length + 1)
                fail('E_TYPE');
            if (v.length > 2_000_000)
                fail('E_LIMIT');
            put('[');
            for (let i = 0; i < v.length; i++) {
                if (i)
                    put(',');
                walk(prop(String(i)), depth + 1);
            }
            put(']');
        }
        else {
            if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null)
                fail('E_TYPE');
            if (keys.some((k) => typeof k !== 'string'))
                fail('E_TYPE');
            put('{');
            let i = 0;
            for (const k of keys.sort()) {
                if (i++)
                    put(',');
                put(JSON.stringify(k) + ':');
                walk(prop(k), depth + 1);
            }
            put('}');
        }
        active.delete(v);
    };
    walk(v, 0);
    return parts.join('');
}
const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
function fields(x, required, optional = []) {
    if (!isObject(x) ||
        required.some((k) => !own(x, k)) ||
        Object.keys(x).some((k) => !required.includes(k) && !optional.includes(k)))
        fail('E_DECL');
    return x;
}
function array(x) {
    if (!Array.isArray(x))
        fail('E_DECL');
    return x;
}
const reserved = new Set('signal derive event on print emit after every request then true false null ms seconds minutes'.split(' '));
function identifier(x) {
    if (typeof x !== 'string' ||
        x.length > 128 ||
        !/^[A-Za-z_][A-Za-z_0-9]*$/.test(x) ||
        reserved.has(x))
        fail('E_DECL');
    return x;
}
function validateProgram(p, limits) {
    const root = fields(p, ['signals', 'derives', 'events', 'handlers'], ['bootstrap']);
    const names = new Set();
    const name = (n) => {
        const s = identifier(n);
        if (names.has(s))
            fail('E_DECL');
        names.add(s);
    };
    const scalar = (v) => {
        if (v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))
            return;
        if (typeof v === 'string') {
            if (v.length > limits.string)
                fail('E_LIMIT');
            return;
        }
        fail('E_DECL');
    };
    const expr = (v, depth = 0) => {
        if (depth > 64)
            fail('E_LIMIT');
        if (!isObject(v))
            fail('E_DECL');
        if (own(v, 'lit')) {
            fields(v, ['lit']);
            scalar(v.lit);
        }
        else if (own(v, 'ref')) {
            fields(v, ['ref']);
            identifier(v.ref);
        }
        else if (own(v, 'op')) {
            fields(v, ['op', 'left', 'right']);
            if (typeof v.op !== 'string' || !['+', '-', '*', '/', '==', '<', '&&', '||'].includes(v.op))
                fail('E_DECL');
            expr(v.left, depth + 1);
            expr(v.right, depth + 1);
        }
        else {
            fields(v, ['if', 'then', 'else']);
            expr(v.if, depth + 1);
            expr(v.then, depth + 1);
            expr(v.else, depth + 1);
        }
    };
    const body = (v, depth = 0) => {
        if (depth > 32)
            fail('E_LIMIT');
        for (const st of array(v)) {
            if (!isObject(st))
                fail('E_DECL');
            if (own(st, 'set')) {
                fields(st, ['set', 'value']);
                identifier(st.set);
                expr(st.value);
            }
            else if (own(st, 'print')) {
                fields(st, ['print']);
                expr(st.print);
            }
            else if (own(st, 'emit')) {
                fields(st, ['emit', 'args']);
                identifier(st.emit);
                array(st.args).forEach((e) => expr(e));
            }
            else if (own(st, 'request')) {
                fields(st, ['request', 'payload', 'reply']);
                identifier(st.request);
                expr(st.payload);
                identifier(st.reply);
            }
            else {
                fields(st, ['after', 'body'], ['repeat']);
                if (typeof st.after !== 'number' ||
                    !Number.isSafeInteger(st.after) ||
                    (own(st, 'repeat') && typeof st.repeat !== 'boolean'))
                    fail('E_DECL');
                body(st.body, depth + 1);
            }
        }
    };
    if (!isObject(root.signals) || !isObject(root.events))
        fail('E_DECL');
    for (const [n, v] of Object.entries(root.signals)) {
        name(n);
        scalar(v);
    }
    const derives = array(root.derives);
    if (derives.length > 256)
        fail('E_LIMIT');
    for (const d of derives) {
        const x = fields(d, ['name', 'expr']);
        name(x.name);
        expr(x.expr);
    }
    for (const [n, v] of Object.entries(root.events)) {
        name(n);
        const params = array(v).map(identifier);
        if (new Set(params).size !== params.length)
            fail('E_DECL');
    }
    for (const h of array(root.handlers)) {
        const x = fields(h, ['event', 'body']);
        identifier(x.event);
        body(x.body);
    }
    if (own(root, 'bootstrap'))
        body(root.bootstrap);
}
function refs(e) {
    if ('lit' in e)
        return [];
    if ('ref' in e)
        return [e.ref];
    if ('op' in e)
        return [...refs(e.left), ...refs(e.right)];
    return [...refs(e.if), ...refs(e.then), ...refs(e.else)];
}
export class Runtime {
    p;
    limits;
    order = [];
    exprs = new Map();
    consumers = new Map();
    s;
    records = [];
    actions = [];
    historySize = 0;
    actionSize = 0;
    capabilities;
    resultEvents = new Set();
    constructor(program, limits = {}, capabilities = {}) {
        componentCanonical(limits, 4096);
        if (!isObject(limits) || Object.keys(limits).some((k) => !own(defaults, k)))
            fail('E_LIMIT');
        this.limits = { ...defaults, ...limits };
        for (const n of Object.values(this.limits)) {
            if (!Number.isSafeInteger(n) || n < 1)
                fail('E_LIMIT');
        }
        if (this.limits.recordChars < 64 ||
            this.limits.historyChars < 64 ||
            this.limits.historyChars > 16_000_000 ||
            this.limits.programChars > 1_000_000 ||
            this.limits.stateChars > 1_000_000 ||
            this.limits.recordChars > 1_000_000 ||
            this.limits.queue > 10_000 ||
            this.limits.outputs > 10_000 ||
            this.limits.string > 65_536 ||
            this.limits.journal > 100_000 ||
            this.limits.pendingEffects > 10_000 ||
            this.limits.outputChars > 1_000_000)
            fail('E_LIMIT');
        componentCanonical(capabilities, 16_384);
        if (!isObject(capabilities))
            fail('E_DECL');
        for (const [name, kind] of Object.entries(capabilities)) {
            identifier(name);
            if (!['scalar', 'number', 'string', 'boolean', 'null'].includes(kind))
                fail('E_DECL');
        }
        this.capabilities = dict(clone(capabilities));
        componentCanonical(program, this.limits.programChars);
        validateProgram(program, this.limits);
        this.p = clone(program);
        const memory = dict();
        for (const [name, v] of Object.entries(this.p.signals))
            memory[name] = this.value(v);
        for (const d of this.p.derives) {
            if (own(memory, d.name) || this.exprs.has(d.name))
                fail('E_DECL');
            this.exprs.set(d.name, d.expr);
        }
        for (const [name, e] of this.exprs)
            for (const r of new Set(refs(e))) {
                if (!own(memory, r) && !this.exprs.has(r))
                    fail('E_DECL');
                this.consumers.set(r, [...(this.consumers.get(r) ?? []), name]);
            }
        const pending = [...this.exprs.keys()];
        while (pending.length) {
            const i = pending.findIndex((n) => refs(this.exprs.get(n)).every((r) => !this.exprs.has(r) || this.order.includes(r)));
            if (i < 0)
                fail('E_CYCLE');
            this.order.push(pending.splice(i, 1)[0]);
        }
        for (const params of Object.values(this.p.events))
            if (new Set(params).size !== params.length)
                fail('E_DECL');
        for (const h of this.p.handlers)
            if (!own(this.p.events, h.event))
                fail('E_DECL');
        const collect = (body) => {
            for (const st of body) {
                if ('request' in st) {
                    if (!own(this.p.events, st.reply) || this.p.events[st.reply].length !== 3)
                        fail('E_DECL');
                    this.resultEvents.add(st.reply);
                }
                else if ('after' in st)
                    collect(st.body);
            }
        };
        for (const h of this.p.handlers)
            collect(h.body);
        collect(this.p.bootstrap ?? []);
        const validate = (body, locals) => {
            const expr = (e) => {
                for (const r of refs(e))
                    if (!own(memory, r) && !this.exprs.has(r) && !locals.includes(r))
                        fail('E_DECL');
            };
            for (const st of body) {
                if ('set' in st) {
                    if (!own(memory, st.set))
                        fail('E_DECL');
                    expr(st.value);
                }
                else if ('print' in st)
                    expr(st.print);
                else if ('emit' in st) {
                    if (this.resultEvents.has(st.emit) ||
                        !own(this.p.events, st.emit) ||
                        this.p.events[st.emit].length !== st.args.length)
                        fail('E_DECL');
                    st.args.forEach(expr);
                }
                else if ('request' in st)
                    expr(st.payload);
                else if ('after' in st)
                    validate(st.body, []);
                else
                    fail('E_DECL');
            }
        };
        for (const h of this.p.handlers)
            validate(h.body, this.p.events[h.event]);
        validate(this.p.bootstrap ?? [], []);
        this.s = {
            memory,
            derived: dict(),
            queue: [],
            time: [0, 0],
            next: 0,
            fuel: this.limits.fuel,
            lifecycle: 'ready',
        };
        // Initialize derived state before bootstrap. Failed initialization throws; no ready instance.
        this.transaction(undefined, [], true);
        if (this.s.lifecycle === 'faulted')
            fail(this.records.at(-1)?.code ?? 'E_DECL');
        this.transaction(undefined, this.p.bootstrap ?? []);
    }
    value(v) {
        if (typeof v === 'number') {
            if (!Number.isFinite(v))
                fail('E_NUMERIC');
            return v === 0 ? 0 : v;
        }
        if (typeof v === 'string') {
            if (v.length > this.limits.string)
                fail('E_LIMIT');
            return v;
        }
        if (v === null || typeof v === 'boolean')
            return v;
        return fail('E_TYPE');
    }
    checkEvent(name, args, code = 'E_DECL') {
        if (!own(this.p.events, name))
            fail(code);
        if (this.p.events[name].length !== args.length)
            fail(code === 'E_INPUT' ? code : 'E_ARITY');
    }
    actionCost(a) {
        const n = componentCanonical(a, this.limits.historyChars).length;
        if (this.actions.length >= this.limits.journal + 1 ||
            this.actionSize + n > this.limits.historyChars)
            fail('E_LIMIT');
        return n;
    }
    appendAction(a, n) {
        this.actions.push(a);
        this.actionSize += n;
    }
    charge(n = 1) {
        if (this.s.fuel < n) {
            this.s.fuel = 0;
            fail('E_LIMIT');
        }
        this.s.fuel -= n;
    }
    record(r) {
        if (this.records.length >= this.limits.journal)
            fail('E_LIMIT');
        const n = componentCanonical(r, this.limits.recordChars).length;
        if (this.historySize + n > this.limits.historyChars)
            fail('E_LIMIT');
        this.records.push(clone(r));
        this.historySize += n;
    }
    // One bounded diagnostic slot outside normal record capacity. State remains inspectable.
    fault(code, item) {
        this.s.lifecycle = 'faulted';
        const full = {
            kind: 'fault',
            status: 'fault',
            code,
            ...(item ? { item: clone(item) } : {}),
            state: clone(this.s),
        };
        try {
            this.record(full);
        }
        catch (e) {
            if (!(e instanceof FlowError))
                throw e;
            this.records.push({ kind: 'fault', status: 'fault', code });
        }
    }
    transaction(item, bootstrap, initializing = false, result) {
        let data;
        const requests = [];
        // Count staged encoded characters before retaining new data. Separate
        // section caps are conservative; the final combined state is checked too.
        let queueChars = 0, pendingChars = 0, valueChars = 0, outputChars = 0;
        const dirty = new Set(initializing ? this.order : []);
        const outputs = [];
        let localFuel = this.limits.perTransaction;
        const charge = (n = 1) => {
            this.charge(n);
            localFuel -= n;
            if (localFuel < 0)
                fail('E_LIMIT');
        };
        const size = (v) => {
            const n = componentCanonical(v, this.limits.stateChars).length;
            charge(Math.ceil(n / 256));
            return n;
        };
        const reserve = (n, cap = this.limits.stateChars) => {
            if (n > cap)
                fail('E_LIMIT');
            return n;
        };
        const write = (store, name, v) => {
            const before = own(store, name) ? size(store[name]) : 0;
            valueChars = reserve(valueChars - before + size(v));
            store[name] = v;
        };
        const invalidate = (name) => {
            const stack = [name], seen = new Set();
            while (stack.length) {
                charge();
                const n = stack.pop();
                if (seen.has(n))
                    continue;
                seen.add(n);
                for (const d of this.consumers.get(n) ?? []) {
                    charge();
                    dirty.add(d);
                    stack.push(d);
                }
            }
        };
        const read = (name, locals) => {
            if (own(locals, name))
                return locals[name];
            if (own(data.memory, name))
                return data.memory[name];
            if (this.exprs.has(name)) {
                if (dirty.has(name)) {
                    charge();
                    write(data.derived, name, evalExpr(this.exprs.get(name), dict()));
                    dirty.delete(name);
                }
                return data.derived[name];
            }
            return fail('E_DECL');
        };
        const num = (x) => (typeof x === 'number' ? x : fail('E_TYPE'));
        const bool = (x) => (typeof x === 'boolean' ? x : fail('E_TYPE'));
        let evalDepth = 0;
        const evalExpr = (e, locals) => {
            if (++evalDepth > 192)
                fail('E_LIMIT');
            try {
                charge();
                if ('lit' in e)
                    return this.value(e.lit);
                if ('ref' in e)
                    return read(e.ref, locals);
                if ('if' in e)
                    return evalExpr(bool(evalExpr(e.if, locals)) ? e.then : e.else, locals);
                const a = evalExpr(e.left, locals);
                if (e.op === '&&')
                    return bool(a) && bool(evalExpr(e.right, locals));
                if (e.op === '||')
                    return bool(a) || bool(evalExpr(e.right, locals));
                const b = evalExpr(e.right, locals);
                switch (e.op) {
                    case '==':
                        return a === b;
                    case '<':
                        return num(a) < num(b);
                    case '+':
                        return this.value(num(a) + num(b));
                    case '-':
                        return this.value(num(a) - num(b));
                    case '*':
                        return this.value(num(a) * num(b));
                    case '/':
                        if (num(b) === 0)
                            fail('E_DIV_ZERO');
                        return this.value(num(a) / num(b));
                    default:
                        return fail('E_DECL');
                }
            }
            finally {
                evalDepth--;
            }
        };
        const enqueue = (q, t, mu) => {
            charge();
            checked(t);
            checked(mu);
            if (mu > this.limits.microstep || data.queue.length >= this.limits.queue)
                fail('E_LIMIT');
            const seq = this.s.next;
            const nextItem = { ...q, key: [t, mu, seq] };
            queueChars = reserve(queueChars + size(nextItem) + 1);
            this.s.next = checked(seq + 1);
            data.queue.push(nextItem);
        };
        const exec = (body, locals) => {
            for (const st of body) {
                charge();
                if ('set' in st) {
                    if (!own(data.memory, st.set))
                        fail('E_DECL');
                    write(data.memory, st.set, evalExpr(st.value, locals));
                    invalidate(st.set);
                }
                else if ('print' in st) {
                    if (outputs.length >= this.limits.outputs)
                        fail('E_LIMIT');
                    const v = evalExpr(st.print, locals);
                    outputChars = reserve(outputChars + size(v) + (outputs.length ? 1 : 0), this.limits.outputChars);
                    outputs.push(v);
                }
                else if ('emit' in st) {
                    const args = st.args.map((e) => evalExpr(e, locals));
                    this.checkEvent(st.emit, args);
                    enqueue({ kind: 'event', name: st.emit, args }, this.s.time[0], this.s.time[1] + 1);
                }
                else if ('request' in st) {
                    if (!own(this.capabilities, st.request))
                        fail('E_CAPABILITY');
                    const payload = evalExpr(st.payload, locals), type = payload === null ? 'null' : typeof payload;
                    if (this.capabilities[st.request] !== 'scalar' && this.capabilities[st.request] !== type)
                        fail('E_TYPE');
                    if ((data.pending?.length ?? 0) >= this.limits.pendingEffects)
                        fail('E_LIMIT');
                    const req = {
                        id: this.s.next,
                        capability: st.request,
                        payload,
                        reply: st.reply,
                        status: 'pending',
                    };
                    pendingChars = reserve(pendingChars + size(req) + 1);
                    this.s.next = checked(this.s.next + 1);
                    (data.pending ??= []).push(req);
                    requests.push(req);
                }
                else if ('after' in st) {
                    const delay = checked(st.after);
                    if (st.repeat && delay === 0)
                        fail('E_TIME');
                    enqueue({ kind: 'timer', body: st.body, ...(st.repeat ? { period: delay } : {}) }, this.s.time[0] + delay, delay === 0 ? this.s.time[1] + 1 : 0);
                }
                else
                    fail('E_DECL');
            }
        };
        try {
            charge();
            // Charge for copied state slots and queued items as well as language operations.
            charge(Object.keys(this.s.memory).length +
                Object.keys(this.s.derived).length +
                this.s.queue.length +
                (this.s.pending?.length ?? 0));
            charge(Math.ceil(componentCanonical(this.s).length / 256));
            data = {
                memory: dict(this.s.memory),
                derived: dict(this.s.derived),
                queue: clone(this.s.queue),
                ...(this.s.pending ? { pending: clone(this.s.pending) } : {}),
            };
            queueChars = data.queue.reduce((n, q) => n + componentCanonical(q).length + 1, 0);
            pendingChars = (data.pending ?? []).reduce((n, q) => n + componentCanonical(q).length + 1, 0);
            valueChars = [...Object.values(data.memory), ...Object.values(data.derived)].reduce((n, v) => n + componentCanonical(v).length, 0);
            if (item?.kind === 'event' || item?.kind === 'result') {
                const name = item.kind === 'event' ? item.name : result.reply;
                const args = item.kind === 'event' ? item.args : [item.id, item.ok, item.value];
                const locals = dict();
                this.p.events[name].forEach((n, i) => (locals[n] = args[i]));
                for (const h of this.p.handlers) {
                    charge();
                    if (h.event === name)
                        exec(h.body, locals);
                }
            }
            else if (item?.kind === 'timer') {
                exec(item.body, dict());
                if (item.period !== undefined)
                    enqueue({ kind: 'timer', body: item.body, period: item.period }, this.s.time[0] + item.period, 0);
            }
            else
                exec(bootstrap, dict());
            for (const d of this.order) {
                charge();
                read(d, dict());
            }
            charge(data.queue.length);
            data.queue.sort(cmp);
            const candidate = { ...this.s, ...data };
            charge(Math.ceil(componentCanonical(candidate, this.limits.stateChars).length / 256));
            candidate.fuel = this.s.fuel;
            this.record({
                kind: initializing ? 'initialize' : item ? 'transition' : 'bootstrap',
                status: 'commit',
                ...(item ? { item } : {}),
                outputs,
                ...(requests.length ? { requests } : {}),
                state: candidate,
            });
            this.s = candidate;
        }
        catch (e) {
            if (!(e instanceof FlowError))
                throw e;
            this.fault(e.code, item);
        }
    }
    ready() {
        if (this.s.lifecycle !== 'ready')
            fail('E_INPUT');
    }
    inject(name, args, at) {
        this.ready();
        if (typeof name !== 'string' ||
            this.resultEvents.has(name) ||
            !Array.isArray(args) ||
            Object.getPrototypeOf(args) !== Array.prototype ||
            Reflect.ownKeys(args).length !== args.length + 1)
            fail('E_INPUT');
        this.checkEvent(name, args, 'E_INPUT');
        const vals = [];
        for (let i = 0; i < args.length; i++) {
            const d = Object.getOwnPropertyDescriptor(args, String(i));
            if (!d || !d.enumerable || !('value' in d))
                fail('E_INPUT');
            vals.push(this.value(d.value));
        }
        componentCanonical(vals, this.limits.stateChars);
        at = checked(at);
        if (at < this.s.time[0])
            fail('E_INPUT');
        const mu = at === this.s.time[0] ? this.s.time[1] + 1 : 0;
        if (mu > this.limits.microstep || this.s.queue.length >= this.limits.queue)
            fail('E_LIMIT');
        const next = checked(this.s.next + 1);
        const item = { kind: 'event', name, args: vals, key: [at, mu, this.s.next] };
        const a = { kind: 'inject', name, args: vals, at };
        const candidate = { ...this.s, next, queue: [...this.s.queue, item].sort(cmp) };
        // Boundary rejection leaves state, journal and action list unchanged.
        this.admit(candidate, a);
    }
    admit(candidate, a) {
        const cost = 1 +
            candidate.queue.length +
            (candidate.pending?.length ?? 0) +
            Math.ceil(componentCanonical(candidate, this.limits.stateChars).length / 256);
        if (cost > this.s.fuel)
            fail('E_LIMIT');
        candidate.fuel = this.s.fuel - cost;
        const n = this.actionCost(a);
        this.record({ kind: 'boundary', status: 'accepted', action: a, state: candidate });
        this.s = candidate;
        this.appendAction(a, n);
    }
    pendingEffects() {
        return clone((this.s.pending ?? []).filter((r) => r.status === 'pending'));
    }
    respond(id, ok, value, at) {
        this.ready();
        if (!Number.isSafeInteger(id) || id < 0 || typeof ok !== 'boolean')
            fail('E_INPUT');
        const pending = this.s.pending ?? [];
        const index = pending.findIndex((r) => r.id === id && r.status === 'pending');
        if (index < 0)
            fail('E_INPUT');
        id = checked(id, 'E_INPUT');
        const v = this.value(value);
        at = checked(at);
        if (at < this.s.time[0])
            fail('E_INPUT');
        const mu = at === this.s.time[0] ? this.s.time[1] + 1 : 0;
        if (mu > this.limits.microstep || this.s.queue.length >= this.limits.queue)
            fail('E_LIMIT');
        const next = checked(this.s.next + 1);
        const item = { kind: 'result', id, ok, value: v, key: [at, mu, this.s.next] };
        const candidate = {
            ...this.s,
            next,
            pending: pending.map((r, i) => (i === index ? { ...r, status: 'responded' } : r)),
            queue: [...this.s.queue, item].sort(cmp),
        };
        this.admit(candidate, { kind: 'respond', id, ok, value: v, at });
    }
    dispatch() {
        if (this.s.lifecycle !== 'ready' || !this.s.queue.length)
            return;
        const item = this.s.queue.shift();
        this.s.time = [item.key[0], item.key[1]];
        let result;
        if (item.kind === 'result') {
            const index = this.s.pending.findIndex((r) => r.id === item.id && r.status === 'responded');
            if (index < 0)
                fail('E_INPUT');
            result = this.s.pending.splice(index, 1)[0];
        }
        this.transaction(item, [], false, result);
    }
    step() {
        this.ready();
        if (!this.s.queue.length)
            return;
        const a = { kind: 'step' };
        this.appendAction(a, this.actionCost(a));
        this.dispatch();
    }
    runUntil(horizon) {
        this.ready();
        horizon = checked(horizon);
        if (horizon < this.s.time[0])
            fail('E_TIME');
        if (horizon === this.s.time[0] && (!this.s.queue.length || this.s.queue[0].key[0] > horizon))
            return;
        const a = { kind: 'runUntil', horizon };
        this.appendAction(a, this.actionCost(a));
        while (this.s.lifecycle === 'ready' && this.s.queue.length && this.s.queue[0].key[0] <= horizon)
            this.dispatch();
        if (this.s.lifecycle === 'ready' && horizon > this.s.time[0]) {
            const candidate = { ...this.s, time: [horizon, 0] };
            try {
                this.charge(1 + Math.ceil(componentCanonical(candidate, this.limits.stateChars).length / 256));
                candidate.fuel = this.s.fuel;
                this.record({ kind: 'advance', status: 'commit', state: candidate });
                this.s = candidate;
            }
            catch (e) {
                if (!(e instanceof FlowError))
                    throw e;
                this.fault(e.code);
            }
        }
    }
    state() {
        return clone(this.s);
    }
    trace() {
        return clone({
            version: 'tstm-poc-4',
            program: this.p,
            limits: this.limits,
            capabilities: this.capabilities,
            records: this.records,
            actions: this.actions,
            finalState: this.s,
        });
    }
}
export function replay(program, trace, expectedCapabilities) {
    try {
        canonical(trace);
        fields(trace, [
            'version',
            'program',
            'limits',
            'capabilities',
            'records',
            'actions',
            'finalState',
        ]);
        if (trace.version !== 'tstm-poc-4' ||
            canonical(program) !== canonical(trace.program) ||
            !Array.isArray(trace.actions) ||
            !Array.isArray(trace.records))
            fail('E_REPLAY');
        if (expectedCapabilities !== undefined &&
            canonical(expectedCapabilities) !== canonical(trace.capabilities))
            fail('E_REPLAY');
        const r = new Runtime(program, trace.limits, trace.capabilities);
        for (const a of trace.actions) {
            if (a.kind === 'inject') {
                fields(a, ['kind', 'name', 'args', 'at']);
                r.inject(a.name, a.args, a.at);
            }
            else if (a.kind === 'respond') {
                fields(a, ['kind', 'id', 'ok', 'value', 'at']);
                r.respond(a.id, a.ok, a.value, a.at);
            }
            else if (a.kind === 'step') {
                fields(a, ['kind']);
                r.step();
            }
            else if (a.kind === 'runUntil') {
                fields(a, ['kind', 'horizon']);
                r.runUntil(a.horizon);
            }
            else
                fail('E_REPLAY');
        }
        if (canonical(r.trace()) !== canonical(trace))
            fail('E_REPLAY');
        return r;
    }
    catch {
        fail('E_REPLAY');
    }
}
