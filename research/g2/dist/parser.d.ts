import { type Program } from './kernel.js';
export type SourceLocations = {
    expressions: WeakMap<object, {
        start: number;
        end: number;
    }>;
    durations: WeakMap<object, {
        start: number;
        end: number;
    }>;
};
export declare function parse(source: string, locations?: SourceLocations): Program;
