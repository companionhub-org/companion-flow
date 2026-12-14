import {tradeoff} from '../evolution-search/fixtures.mjs';
import {sites} from '../change/ast.mjs';
export {tradeoff,latency} from '../evolution-search/fixtures.mjs';
export function sequence(){const [policy,request]=tradeoff();request.objectives=request.objectives.filter(o=>o.id==='benefit');request.sites[0].grammar.literals=[1,2];return {policy,request};}
export function nextRequest(source,request){const q=structuredClone(request);q.sites[0].target=sites(source).find(s=>s.path.at(-1)==='right'&&s.expected.lit===2);q.sites[0].grammar.literals=[2,3];return q;}
