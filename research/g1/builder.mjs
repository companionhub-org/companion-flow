export const lit = (lit) => ({ lit });
export const ref = (ref) => ({ ref });
export const op = (op, left, right) => ({ op, left, right });
export const set = (set, value) => ({ set, value });
export const print = (print) => ({ print });
export const emit = (emit, ...args) => ({ emit, args });
export const after = (after, ...body) => ({ after, body });
export const every = (after, ...body) => ({ after, repeat: true, body });
export const request = (request, payload, reply) => ({ request, payload, reply });
export class Model {
    p = { signals: Object.create(null), derives: [], events: Object.create(null), handlers: [], bootstrap: [] };
    names = new Set();
    declare(name) {
        if (this.names.has(name))
            throw new Error(`Duplicate declaration: ${name}`);
        this.names.add(name);
    }
    signal(name, value) { this.declare(name); this.p.signals[name] = value; return this; }
    derive(name, expr) { this.declare(name); this.p.derives.push({ name, expr }); return this; }
    event(name, ...params) { this.declare(name); this.p.events[name] = params; return this; }
    on(event, ...body) { this.p.handlers.push({ event, body }); return this; }
    start(...body) { this.p.bootstrap.push(...body); return this; }
    build() { return structuredClone(this.p); }
}
