/** G2 experimental fork of Alpha 3. Legacy scalar evaluator and cost schedule retained. */
export type Value = number | boolean | string | null;
export type Expr = {
    lit: Value;
} | {
    ref: string;
} | {
    op: '+' | '-' | '*' | '/' | '==' | '<' | '&&' | '||';
    left: Expr;
    right: Expr;
} | {
    if: Expr;
    then: Expr;
    else: Expr;
};
export type Stmt = {
    set: string;
    value: Expr;
} | {
    print: Expr;
} | {
    emit: string;
    args: Expr[];
} | {
    after: number;
    body: Stmt[];
    repeat?: boolean;
} | {
    request: string;
    payload: Expr;
    reply: string;
};
export interface Program {
    signals: Record<string, Value>;
    derives: {
        name: string;
        expr: Expr;
    }[];
    events: Record<string, string[]>;
    handlers: {
        event: string;
        body: Stmt[];
    }[];
    bootstrap?: Stmt[];
}
export interface Limits {
    fuel: number;
    perTransaction: number;
    queue: number;
    microstep: number;
    string: number;
    journal: number;
    outputs: number;
    recordChars: number;
    historyChars: number;
    programChars: number;
    stateChars: number;
    pendingEffects: number;
    outputChars: number;
}
export type CapabilityType = 'scalar' | 'number' | 'string' | 'boolean' | 'null';
export type Capabilities = Record<string, CapabilityType>;
export type EffectRequest = {
    id: number;
    capability: string;
    payload: Value;
    reply: string;
    status: 'pending' | 'responded';
};
type Tag = [number, number];
type Key = [number, number, number];
type Item = {
    key: Key;
    kind: 'event';
    name: string;
    args: Value[];
} | {
    key: Key;
    kind: 'timer';
    body: Stmt[];
    period?: number;
} | {
    key: Key;
    kind: 'result';
    id: number;
    ok: boolean;
    value: Value;
};
type Data = {
    memory: Record<string, Value>;
    derived: Record<string, Value>;
    queue: Item[];
    pending?: EffectRequest[];
};
type State = Data & {
    time: Tag;
    next: number;
    fuel: number;
    lifecycle: 'ready' | 'faulted';
};
type Action = {
    kind: 'inject';
    name: string;
    args: Value[];
    at: number;
} | {
    kind: 'step';
} | {
    kind: 'runUntil';
    horizon: number;
} | {
    kind: 'respond';
    id: number;
    ok: boolean;
    value: Value;
    at: number;
};
type RecordEntry = {
    kind: string;
    status: string;
    code?: string;
    item?: Item;
    action?: Action;
    outputs?: Value[];
    requests?: EffectRequest[];
    state?: State;
};
export interface Trace {
    version: string;
    program: Program;
    limits: Limits;
    capabilities: Capabilities;
    records: RecordEntry[];
    actions: Action[];
    finalState: State;
}
export declare class FlowError extends Error {
    readonly code: string;
    constructor(code: string);
}
export declare function canonical(v: unknown, maxChars?: number, maxNodes?: number): string;
export declare class ArchiveAbort extends Error {
    constructor();
}
export declare class Kernel {
    private readonly p;
    private readonly limits;
    private readonly order;
    private readonly exprs;
    private readonly consumers;
    private s;
    private records;
    private actions;
    private historySize;
    private actionSize;
    private readonly capabilities;
    private readonly resultEvents;
    constructor(program: Program, limits?: Partial<Limits>, capabilities?: Capabilities);
    private value;
    private checkEvent;
    private actionCost;
    private appendAction;
    private charge;
    private record;
    private fault;
    private transaction;
    private ready;
    inject(name: string, args: Value[], at: number): void;
    private admit;
    pendingEffects(): EffectRequest[];
    respond(id: number, ok: boolean, value: Value, at: number): void;
    private dispatch;
    /** Called only at a quiescent boundary by BatchSession. No driver charge. */
    dispatchOne(): void;
    admitOne(a: Extract<Action, {
        kind: 'inject' | 'respond';
    }>): void;
    private atomic;
    /** Trusted in-process branch at a quiescent boundary. No external restore.
     * Static configuration/analysis and previously cloned journal entries are
     * read-only inside Kernel. Array containers and all live state are independent.
     * Copy both byte counters: recomputation or reset would change admission/fault.
     */
    fork(): Kernel;
    recordCount(): number;
    lastDiagnostic(): string | null;
    nextTime(): number | null;
    lifecycle(): "ready" | "faulted";
    state(): State;
    trace(): Trace;
}
export {};
