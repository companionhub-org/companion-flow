const decimal = /^\d+(?:\.\d+)?$/;
const reserved = new Set('signal derive event on print emit after every request then true false null ms seconds minutes'.split(' '));
const precedence = {
    '||': 1,
    '&&': 2,
    '==': 3,
    '<': 4,
    '+': 5,
    '-': 5,
    '*': 6,
    '/': 6,
};
const units = new Map([
    ['ms', 1n],
    ['seconds', 1000n],
    ['minutes', 60000n],
]);
// Exact decimal conversion. Trailing fractional zeroes and leading whole
// zeroes are immaterial. No supported multiplier divides 10^k into an
// integer for a reduced fraction with k > 5. Bound before creating BigInts.
function durationMilliseconds(raw, unit) {
    const factor = units.get(unit);
    if (!decimal.test(raw) || factor === undefined)
        return undefined;
    const [whole, fraction = ''] = raw.split('.');
    const integer = whole.replace(/^0+/, '') || '0';
    // Scan the suffix once; an unanchored /0+$/ retries long zero runs.
    let end = fraction.length;
    while (end > 0 && fraction.charCodeAt(end - 1) === 48)
        end--;
    const frac = fraction.slice(0, end);
    if (integer.length > 16 || frac.length > 5)
        return undefined;
    const scale = 10n ** BigInt(frac.length);
    const scaled = (BigInt(integer) * scale + BigInt(frac || '0')) * factor;
    if (scaled % scale !== 0n)
        return undefined;
    const ms = scaled / scale;
    return ms > BigInt(Number.MAX_SAFE_INTEGER) ? undefined : Number(ms);
}
export function parse(source, locations) {
    if (source.length > 100000)
        throw new Error('Source too large');
    const tokens = [];
    const re = /\s+|\/\/[^\r\n\u2028\u2029]*|"(?:[^"\\\n]|\\.)*"|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z_0-9]*|==|&&|\|\||[=+*/<(){},;\-]/y;
    for (let offset = 0; offset < source.length;) {
        re.lastIndex = offset;
        const m = re.exec(source);
        if (!m)
            throw new Error(`Unexpected character at offset ${offset}`);
        if (!/^\s|^\/\//.test(m[0]))
            tokens.push({ v: m[0], pos: offset });
        offset = re.lastIndex;
    }
    let i = 0;
    const peek = () => tokens[i]?.v ?? '';
    const position = () => tokens[i]?.pos ?? source.length;
    const end = () => (i > 0 ? tokens[i - 1].pos + tokens[i - 1].v.length : 0);
    const mark = (e, start) => {
        locations?.expressions.set(e, { start, end: end() });
        return e;
    };
    const error = (message, pos = position()) => {
        throw new Error(`${message} at offset ${pos}`);
    };
    const take = () => {
        if (!peek())
            error('Unexpected end');
        return tokens[i++].v;
    };
    const eat = (v) => (peek() === v ? (i++, true) : false);
    const expect = (v) => {
        if (!eat(v))
            error(`Expected ${v}`);
    };
    const id = () => {
        const pos = position(), v = take();
        if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(v) || reserved.has(v))
            error('Expected identifier', pos);
        return v;
    };
    const list = (f) => {
        expect('(');
        const values = [];
        if (!eat(')')) {
            do {
                values.push(f());
            } while (eat(','));
            expect(')');
        }
        return values;
    };
    const number = () => {
        const pos = position(), v = Number(take());
        if (!Number.isFinite(v))
            error('Invalid number', pos);
        return v;
    };
    const string = () => {
        const pos = position(), v = take();
        try {
            return JSON.parse(v);
        }
        catch {
            return error('Invalid string literal', pos);
        }
    };
    const literal = () => {
        if (eat('-')) {
            if (!decimal.test(peek()))
                return error('Expected numeric literal after minus');
            const value = -number();
            return value === 0 ? 0 : value;
        }
        const v = peek();
        if (decimal.test(v))
            return number();
        if (v.startsWith('"'))
            return string();
        if (['true', 'false', 'null'].includes(v)) {
            take();
            return JSON.parse(v);
        }
        return error('Signal initializer must be a scalar literal');
    };
    // Bound actual AST depth, including iterative left-associative chains.
    // The kernel admits expression depth <=64 (root at depth 0).
    const heights = new WeakMap();
    const height = (e) => heights.get(e) ?? 0;
    const binary = (op, left, right) => {
        const h = 1 + Math.max(height(left), height(right));
        if (h > 64)
            error('Expression too deep');
        const e = { op, left, right };
        heights.set(e, h);
        return e;
    };
    function expr(min = 1, depth = 0) {
        if (depth > 128)
            error('Expression too deep');
        let e;
        const start = position(), v = peek();
        if (eat('(')) {
            e = expr(1, depth + 1);
            expect(')');
        }
        else if (v === 'if' && tokens[i + 1]?.v === '(') {
            take();
            expect('(');
            const condition = expr(1, depth + 1);
            expect(',');
            const yes = expr(1, depth + 1);
            expect(',');
            const no = expr(1, depth + 1);
            expect(')');
            const h = 1 + Math.max(height(condition), height(yes), height(no));
            if (h > 64)
                error('Expression too deep');
            e = { if: condition, then: yes, else: no };
            heights.set(e, h);
        }
        else if (eat('-'))
            e = binary('-', { lit: 0 }, expr(7, depth + 1));
        else if (decimal.test(v) || v.startsWith('"') || ['true', 'false', 'null'].includes(v))
            e = { lit: literal() };
        else
            e = { ref: id() };
        mark(e, start);
        while (Object.hasOwn(precedence, peek()) && precedence[peek()] >= min) {
            const op = take();
            e = mark(binary(op, e, expr(precedence[op] + 1, depth + 1)), start);
        }
        return e;
    }
    function block(depth) {
        if (depth > 32)
            error('Block too deep');
        expect('{');
        const body = [];
        while (!eat('}')) {
            if (!eat(';'))
                body.push(stmt(depth));
        }
        return body;
    }
    function stmt(depth = 0) {
        if (eat('print')) {
            expect('(');
            const print = expr();
            expect(')');
            return { print };
        }
        if (eat('request')) {
            const request = id();
            expect('(');
            const payload = expr();
            expect(')');
            expect('then');
            return { request, payload, reply: id() };
        }
        if (eat('emit'))
            return { emit: id(), args: list(() => expr()) };
        if (peek() === 'after' || peek() === 'every') {
            const repeat = take() === 'every';
            const pos = position(), raw = take();
            if (!decimal.test(raw))
                error('Expected duration', pos);
            const after = durationMilliseconds(raw, take());
            if (after === undefined || (repeat && after === 0))
                return error('Invalid duration', pos);
            const finish = end();
            const statement = {
                after,
                body: block(depth + 1),
                ...(repeat ? { repeat: true } : {}),
            };
            locations?.durations.set(statement, { start: pos, end: finish });
            return statement;
        }
        const set = id();
        expect('=');
        return { set, value: expr() };
    }
    const p = {
        signals: Object.create(null),
        derives: [],
        events: Object.create(null),
        handlers: [],
        bootstrap: [],
    };
    const names = new Set();
    const handlers = [];
    const declare = () => {
        const pos = position(), name = id();
        if (names.has(name))
            error('Duplicate declaration', pos);
        names.add(name);
        return name;
    };
    while (peek()) {
        if (eat(';'))
            continue;
        if (eat('signal')) {
            const name = declare();
            expect('=');
            p.signals[name] = literal();
            if (Object.hasOwn(precedence, peek()))
                error('Signal initializer must be a scalar literal');
        }
        else if (eat('derive')) {
            const name = declare();
            expect('=');
            p.derives.push({ name, expr: expr() });
        }
        else if (eat('event')) {
            const name = declare();
            p.events[name] = list(id);
        }
        else if (eat('on'))
            handlers.push({ event: id(), params: list(id), body: block(0) });
        else
            p.bootstrap.push(stmt());
    }
    for (const h of handlers) {
        if (JSON.stringify(p.events[h.event]) !== JSON.stringify(h.params))
            error(`Handler parameters must match event ${h.event}`);
        p.handlers.push({ event: h.event, body: h.body });
    }
    return p;
}
