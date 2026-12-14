import {sites} from '../change/ast.mjs';
export function double(n=3){
 const s={version:'flow-exploration-2-preview',baseline:'signal x=0 signal y=0 signal z=0 derive goal=x+x+x event set(v) on set(v){x=v y=v*4 z=v*5}',prefix:[{until:0,inputs:[]}],suffix:[{until:4,inputs:[]}],axes:[{name:'work',stage:0,choices:Array.from({length:n},(_,i)=>({label:`v${i}`,inputs:i?[{kind:'inject',name:'set',args:[i],at:1}]:[]}))}],observe:['y','z','goal'],requirements:['y','z'].map(name=>({id:name==='y'?'tripleY':'tripleZ',scope:'final',predicate:{op:'eq',left:{ref:name},right:{ref:'goal'}}})),maxScenarios:n,maxWitnesses:1};
 const targets=sites(s.baseline).filter(t=>t.path.length===5&&t.path[0]==='handlers'&&[1,2].includes(t.path[3]));
 const q={requirement:'tripleY',sites:targets.map(target=>({target,grammar:{kind:'expression',references:['v'],literals:[],operators:['+'],maxNodes:5},maxAlternatives:3})),maxCandidates:64,preserve:[]};return [s,q];
}
export function mixed(){
 const s={version:'flow-exploration-2-preview',baseline:'signal x=0 signal y=0 event go(v) on go(v){x=v y=v*2 print("request") after 4 ms {print("response")}}',prefix:[{until:0,inputs:[]}],suffix:[{until:8,inputs:[]}],axes:[{name:'work',stage:0,choices:[{label:'idle',inputs:[]},{label:'work',inputs:[{kind:'inject',name:'go',args:[3],at:1}]}]}],observe:['x','y'],requirements:[{id:'value',scope:'final',predicate:{op:'eq',left:{ref:'x'},right:{ref:'y'}}},{id:'deadline',scope:'response',from:0,through:4,within:3,trigger:'request',response:'response'}],maxScenarios:2,maxWitnesses:1};
 const all=sites(s.baseline),q={requirement:'value',sites:[{target:all.find(t=>t.path.length===5&&t.path[3]===1),grammar:{kind:'expression',references:['v'],literals:[],operators:[],maxNodes:1},maxAlternatives:1},{target:all.find(t=>t.kind==='duration'),grammar:{kind:'duration',min:3,max:3},maxAlternatives:1}],maxCandidates:8,preserve:[]};return [s,q];
}
