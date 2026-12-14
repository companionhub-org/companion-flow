import { BatchSession, type BatchTrace, type Stage } from '../../g2/dist/session.js';
import type { Value, Limits, Capabilities } from '../../g2/dist/kernel.js';
export declare const VERSION = "flow-worlds-1-preview";
export declare const RESULT_VERSION = "flow-worlds-result-2-preview";
export declare const DOCUMENT_VERSION = "flow-worlds-document-2-preview";
export declare const MAX_EVIDENCE_BYTES = 40000000;
export declare class ExperimentError extends Error {
    readonly code: string;
    readonly path: string;
    constructor(code: string, path: string, message: string);
}
export type WorldSpec = {
    name: string;
    suffix: Stage[];
};
export type Check = {
    id: string;
    world: string;
    scope: 'final' | 'commits';
    field: 'memory' | 'derived';
    name: string;
    op: 'eq' | 'gte' | 'lte';
    value: Value;
};
export type ExperimentSpec = {
    version: typeof VERSION;
    source: string;
    prefix: Stage[];
    worlds: WorldSpec[];
    checks: Check[];
    limits?: Partial<Limits>;
    capabilities?: Capabilities;
};
export type CheckResult = {
    id: string;
    world: string;
    status: 'pass' | 'fail' | 'inconclusive';
    reason: string;
    observed: number;
    counterexample: null | {
        record: number | null;
        value: Value;
    };
};
export type WorldResult = {
    name: string;
    trace: BatchTrace;
    checks: CheckResult[];
};
export type ExperimentResult = {
    version: typeof RESULT_VERSION;
    prefix: BatchTrace;
    worlds: WorldResult[];
    status: 'pass' | 'fail' | 'inconclusive';
};
export declare function finish(s: BatchSession, slice?: number): BatchTrace;
/** A cut is a successfully completed, closed prefix plan; never a timestamp or UI cursor. */
export declare function forkAtBarrier(prefix: BatchTrace, suffix: Stage[]): BatchSession;
/** Finite experiments, not symbolic execution or a proof over all possible inputs. */
export declare function runExperiment(input: unknown, slice?: number): ExperimentResult;
/** Exact record comparison is intentionally separate from finite observed contracts. */
export declare function compareWorlds(a: WorldResult, b: WorldResult): {
    a: string;
    b: string;
    commonRecords: number;
    firstDifferentRecord: number | null;
    memory: {
        name: string;
        a: {
            missing: boolean;
            value?: undefined;
        } | {
            value: Value;
            missing?: undefined;
        };
        b: {
            missing: boolean;
            value?: undefined;
        } | {
            value: Value;
            missing?: undefined;
        };
    }[];
    derived: {
        name: string;
        a: {
            missing: boolean;
            value?: undefined;
        } | {
            value: Value;
            missing?: undefined;
        };
        b: {
            missing: boolean;
            value?: undefined;
        } | {
            value: Value;
            missing?: undefined;
        };
    }[];
    status: import("../../g2/dist/session.js").Status[];
    diagnostic: (string | null)[];
    fuel: number[];
    queueEqual: boolean;
    pendingEqual: boolean;
    outputsEqual: boolean;
    actionsEqual: boolean;
    finalStateEqual: boolean;
};
/** Re-run an experiment from an independently supplied spec and compare all evidence.
 * Compare traces individually to retain the G2 trace-envelope depth bound. */
export declare function verifyExperiment(spec: unknown, evidence: unknown): true;
/** Plan completion is not termination or discharge of future obligations. */
export declare function coverage(t: BatchTrace): {
    requestedHorizon: number;
    closedFrontier: number | null;
    planComplete: boolean;
    queued: number;
    awaitingResponse: number;
    awaitingDelivery: number;
    quiescentAtHorizon: boolean;
    status: import("../../g2/dist/session.js").Status;
    diagnostic: string | null;
};
/** Presentation only; computed from the result, never an independent field of the envelope. */
export declare function summarize(r: ExperimentResult): {
    version: "flow-worlds-result-2-preview";
    status: "fail" | "pass" | "inconclusive";
    scope: string;
    prefix: {
        requestedHorizon: number;
        closedFrontier: number | null;
        planComplete: boolean;
        queued: number;
        awaitingResponse: number;
        awaitingDelivery: number;
        quiescentAtHorizon: boolean;
        status: import("../../g2/dist/session.js").Status;
        diagnostic: string | null;
    };
    commonPrefixRecords: number;
    worlds: {
        name: string;
        coverage: {
            requestedHorizon: number;
            closedFrontier: number | null;
            planComplete: boolean;
            queued: number;
            awaitingResponse: number;
            awaitingDelivery: number;
            quiescentAtHorizon: boolean;
            status: import("../../g2/dist/session.js").Status;
            diagnostic: string | null;
        };
        state: {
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
                body: import("../../g2/dist/kernel.js").Stmt[];
                period?: number;
            } | {
                key: [number, number, number];
                kind: "result";
                id: number;
                ok: boolean;
                value: Value;
            })[];
            pending?: import("../../g2/dist/kernel.js").EffectRequest[];
        } & {
            time: [number, number];
            next: number;
            fuel: number;
            lifecycle: "ready" | "faulted";
        };
        checks: CheckResult[];
    }[];
    comparisons: {
        a: string;
        b: string;
        commonRecords: number;
        firstDifferentRecord: number | null;
        memory: {
            name: string;
            a: {
                missing: boolean;
                value?: undefined;
            } | {
                value: Value;
                missing?: undefined;
            };
            b: {
                missing: boolean;
                value?: undefined;
            } | {
                value: Value;
                missing?: undefined;
            };
        }[];
        derived: {
            name: string;
            a: {
                missing: boolean;
                value?: undefined;
            } | {
                value: Value;
                missing?: undefined;
            };
            b: {
                missing: boolean;
                value?: undefined;
            } | {
                value: Value;
                missing?: undefined;
            };
        }[];
        status: import("../../g2/dist/session.js").Status[];
        diagnostic: (string | null)[];
        fuel: number[];
        queueEqual: boolean;
        pendingEqual: boolean;
        outputsEqual: boolean;
        actionsEqual: boolean;
        finalStateEqual: boolean;
    }[];
};
export type EvidenceDocument = {
    version: typeof DOCUMENT_VERSION;
    spec: ExperimentSpec;
    evidence: ExperimentResult;
};
/** Both CLI and browser use the same compact UTF-8 transport contract. */
export declare function encodeDocument(spec: unknown, evidence: ExperimentResult, maxBytes?: number): string;
/** Reject unverified fields, including legacy summaries. An external spec pins the entire input. */
export declare function verifyDocument(document: unknown, expectedSpec?: unknown): {
    status: "verified";
    scope: "experiment-consistency";
    independentSpec: boolean;
    summary: {
        version: "flow-worlds-result-2-preview";
        status: "fail" | "pass" | "inconclusive";
        scope: string;
        prefix: {
            requestedHorizon: number;
            closedFrontier: number | null;
            planComplete: boolean;
            queued: number;
            awaitingResponse: number;
            awaitingDelivery: number;
            quiescentAtHorizon: boolean;
            status: import("../../g2/dist/session.js").Status;
            diagnostic: string | null;
        };
        commonPrefixRecords: number;
        worlds: {
            name: string;
            coverage: {
                requestedHorizon: number;
                closedFrontier: number | null;
                planComplete: boolean;
                queued: number;
                awaitingResponse: number;
                awaitingDelivery: number;
                quiescentAtHorizon: boolean;
                status: import("../../g2/dist/session.js").Status;
                diagnostic: string | null;
            };
            state: {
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
                    body: import("../../g2/dist/kernel.js").Stmt[];
                    period?: number;
                } | {
                    key: [number, number, number];
                    kind: "result";
                    id: number;
                    ok: boolean;
                    value: Value;
                })[];
                pending?: import("../../g2/dist/kernel.js").EffectRequest[];
            } & {
                time: [number, number];
                next: number;
                fuel: number;
                lifecycle: "ready" | "faulted";
            };
            checks: CheckResult[];
        }[];
        comparisons: {
            a: string;
            b: string;
            commonRecords: number;
            firstDifferentRecord: number | null;
            memory: {
                name: string;
                a: {
                    missing: boolean;
                    value?: undefined;
                } | {
                    value: Value;
                    missing?: undefined;
                };
                b: {
                    missing: boolean;
                    value?: undefined;
                } | {
                    value: Value;
                    missing?: undefined;
                };
            }[];
            derived: {
                name: string;
                a: {
                    missing: boolean;
                    value?: undefined;
                } | {
                    value: Value;
                    missing?: undefined;
                };
                b: {
                    missing: boolean;
                    value?: undefined;
                } | {
                    value: Value;
                    missing?: undefined;
                };
            }[];
            status: import("../../g2/dist/session.js").Status[];
            diagnostic: (string | null)[];
            fuel: number[];
            queueEqual: boolean;
            pendingEqual: boolean;
            outputsEqual: boolean;
            actionsEqual: boolean;
            finalStateEqual: boolean;
        }[];
    };
};
