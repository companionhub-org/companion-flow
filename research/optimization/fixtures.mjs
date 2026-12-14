import {double,mixed} from '../multi-synthesis/fixtures.mjs';
import {sites} from '../change/ast.mjs';
export const objective=(id,direction,aggregate,name)=>({id,direction,aggregate,metric:{kind:'final',name}});
export function tradeoff(n=4){
 const [s,search]=double(n);
 s.baseline=s.baseline.replace('derive goal=x+x+x','derive goal=x derive cost=y*y');
 s.observe=['y','z','goal','cost'];s.requirements=[{id:'minimum',scope:'final',predicate:{op:'gte',left:{ref:'y'},right:{ref:'goal'}}},{id:'exact',scope:'final',predicate:{op:'eq',left:{ref:'z'},right:{ref:'goal'}}}];
 search.requirement='exact';search.sites[1].grammar={kind:'expression',references:['v'],literals:[],operators:[],maxNodes:1};search.sites[1].maxAlternatives=1;
 return [s,{search,objectives:[objective('cost','min','sum','cost'),objective('benefit','max','sum','y')]}];
}
export function latency(){
 const [s,search]=mixed();s.axes[0].choices[0]={label:'early',inputs:[{kind:'inject',name:'go',args:[1],at:0+1}]};s.axes[0].choices[1].inputs[0].at=2;s.requirements[1].through=4;
 search.sites[1].grammar={kind:'duration',min:1,max:3};search.sites[1].maxAlternatives=3;
 // Current target path unchanged, recompute to bind if fixture changes.
 search.sites[0].target=sites(s.baseline).find(t=>t.path.length===5&&t.path[3]===1);
 return [s,{search,objectives:[{id:'lastOutput','direction':'min',aggregate:'max',metric:{kind:'lastOutputTime'}}]}];
}
