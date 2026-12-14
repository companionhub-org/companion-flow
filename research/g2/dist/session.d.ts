import { type Program, type Limits, type Capabilities, type Value, type Trace } from './kernel.js';
export { parse } from './parser.js';
export type { SourceLocations } from './parser.js';
export { canonical } from './kernel.js';
export type Input = {
    kind: 'inject';
    name: string;
    args: Value[];
    at: number;
} | {
    kind: 'respond';
    id: number;
    ok: boolean;
    value: Value;
    at: number;
};
export type Stage = {
    until: number;
    inputs: Input[];
};
export type Status = 'paused' | 'complete' | 'faulted' | 'rejected' | 'infrastructure-abort';
export type Position = {
    stage: number;
    input: number;
    frontier: number | null;
    progress: number;
    status: Status;
    diagnostic: string | null;
};
export type BatchTrace = Trace & {
    plan: Stage[];
    position: Position;
};
declare const FORK: unique symbol;
type ForkSeed = {
    [FORK]: BatchSession;
};
/** Fixed-plan, closed barrier execution. Slicing is infrastructure only. */
export declare class BatchSession {
    #private;
    constructor(program: Program, plan: Stage[], limits?: Partial<Limits>, capabilities?: Capabilities);
    constructor(program: ForkSeed, plan: Stage[]);
    /** Extend only a successfully closed plan. No replay, no budget reset.
     * Admitted future work and accepted responses remain in the live kernel.
     * A persisted trace still requires replayBatch before it can seed a fork.
     */
    forkAtBarrier(suffix: Stage[]): BatchSession;
    position(): Position;
    recordCount(): number;
    state(): {
        memory: Record<string, Value>;
        derived: Record<string, Value>;
        queue: ({
            key: [number, number, number];
            kind: "event";
            name: string;
            args: Value[];
        } | {
            key: [number, number, number];
            kind: "timer";
            body: import("./kernel.js").Stmt[];
            period?: number;
        } | {
            key: [number, number, number];
            kind: "result";
            id: number;
            ok: boolean;
            value: Value;
        })[];
        pending?: import("./kernel.js").EffectRequest[];
    } & {
        time: [number, number];
        next: number;
        fuel: number;
        lifecycle: "ready" | "faulted";
    };
    trace(): BatchTrace;
    advance(maxUnits?: number): Position;
    /** Bounded advancement that never crosses a closed stage. Same units and
     * resource charging as advance(); avoids allocating a position per unit. */
    advanceToBarrier(maxUnits?: number): Position;
}
/** Exact consistency of a fixed-plan prefix; no claim about provenance or crash recovery. */
export declare function replayBatch(trace: BatchTrace): BatchSession;
