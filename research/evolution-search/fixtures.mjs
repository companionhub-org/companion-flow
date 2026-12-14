import {policy,source,servicePolicy} from '../evolution/fixtures.mjs';
import {sites} from '../change/ast.mjs';
export function tradeoff(){
 const p=structuredClone(policy);p.spec.baseline=source(1).replace('event go(n)','derive cost=x*x event go(n)');p.spec.observe=['x','cost'];
 const target=sites(p.spec.baseline).find(s=>s.path.at(-1)==='right'&&s.expected.lit===1);
 return [p,{sites:[{target,grammar:{kind:'expression',references:[],literals:[0,1,2,3],operators:[],maxNodes:1},maxAlternatives:8}],maxCandidates:16,objectives:[{id:'cost',direction:'min',aggregate:'sum',metric:{kind:'final',name:'cost'}},{id:'benefit',direction:'max',aggregate:'sum',metric:{kind:'final',name:'x'}}]}];
}
export function latency(){
 const p=structuredClone(servicePolicy);p.spec.baseline=p.spec.baseline.replace('after 1 ms','after 2 ms');
 const target=sites(p.spec.baseline).find(s=>s.kind==='duration');
 return [p,{sites:[{target,grammar:{kind:'duration',min:1,max:4},maxAlternatives:8}],maxCandidates:16,objectives:[{id:'latency',direction:'min',aggregate:'max',metric:{kind:'lastOutputTime'}}]}];
}
