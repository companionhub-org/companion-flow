// Bounded syntactic synthesis over the existing single-site change evaluator.
// No eval, no generated host code, no equivalence pruning.
import {canonical,parse} from '../g2/dist/session.js';
import {sites} from '../change/ast.mjs';
import {change} from '../change/change.mjs';
import {validateSpec,MAX_BYTES} from '../exploration/engine.mjs';
import {isDeepStrictEqual as equal} from 'node:util';
export const VERSION='flow-synthesis-1-preview';
const own=Object.hasOwn;
const need=(v,code)=>{if(!v)throw Error(code);};
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
const eq=(a,b)=>canonical(a)===canonical(b);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const ops=['+','-','*','/','==','<','&&','||'];
const literal=v=>v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=256||typeof v==='number'&&Number.isFinite(v)&&v>=0;
function uniqueArray(a,max,valid){return Array.isArray(a)&&a.length<=max&&a.every(valid)&&new Set(a.map(x=>canonical(x))).size===a.length;}
// Timer bodies never capture handler parameters in the textual profile.
function scope(p,target){const names=new Set([...Object.keys(p.signals),...p.derives.map(d=>d.name)]);const path=target.path;
 if(path[0]==='handlers'&&path.slice(3).filter(x=>x==='body').length===0){for(const n of p.events[p.handlers[path[1]].event])names.add(n);}
 return names;
}
function expressionSpace(g,p,target){
 need(keys(g,['kind','references','literals','operators','maxNodes']),'E_GRAMMAR_FIELDS');
 const names=scope(p,target);
 need(uniqueArray(g.references,8,x=>typeof x==='string'&&names.has(x)),'E_GRAMMAR_REFERENCES');
 need(uniqueArray(g.literals,8,literal),'E_GRAMMAR_LITERALS');
 need(uniqueArray(g.operators,8,x=>ops.includes(x)),'E_GRAMMAR_OPERATORS');
 need(int(g.maxNodes,1,7)&&g.maxNodes%2===1,'E_GRAMMAR_NODES');
 const leaves=[...g.references.map(ref=>({ref})),...g.literals.map(lit=>({lit}))];need(leaves.length>0,'E_GRAMMAR_LEAVES');
 const count=[0,leaves.length];for(let n=3;n<=g.maxNodes;n+=2){count[n]=0;for(let l=1;l<n-1;l+=2)count[n]+=g.operators.length*count[l]*count[n-1-l];}
 function sizeIfMember(e){if(leaves.some(x=>eq(x,e)))return 1;if(!own(e,'op')||!g.operators.includes(e.op))return 0;const l=sizeIfMember(e.left),r=sizeIfMember(e.right);return l&&r?1+l+r:0;}
 const originalSize=sizeIfMember(target.expected),originalInGrammar=originalSize>0&&originalSize<=g.maxNodes;
 const total=count.reduce((a,b)=>a+b,0)-Number(originalInGrammar);
 function* exact(n){if(n===1){yield* leaves;return;}for(const op of g.operators)for(let l=1;l<n-1;l+=2)for(const left of exact(l))for(const right of exact(n-1-l))yield {op,left,right};}
 function* enumerate(){for(let n=1;n<=g.maxNodes;n+=2)for(const e of exact(n))if(!eq(e,target.expected))yield e;}
 return {total,originalInGrammar,enumerate};
}
function durationSpace(g,p,target){
 need(keys(g,['kind','min','max'])&&int(g.min,0,Number.MAX_SAFE_INTEGER)&&int(g.max,g.min,Number.MAX_SAFE_INTEGER)&&g.max-g.min<1000000,'E_DURATION_GRAMMAR');
 // A zero period is not a legal textual recurring timer.
 let st=p;for(const k of target.path.slice(0,-1))st=st[k];
 const min=Math.max(g.min,st.repeat?1:0),max=g.max,old=target.expected;
 const originalInGrammar=old>=min&&old<=max;
 const total=Math.max(0,max-min+1)-Number(originalInGrammar);
 function* enumerate(){let l=Math.min(max,old-1),r=old<min?min:old===Number.MAX_SAFE_INTEGER?null:old+1;
  while(l>=min||(r!==null&&r<=max)){
   if(l>=min&&(r===null||r>max||old-l<=r-old))yield l--;
   else {yield r;r=r===max?null:r+1;}
  }
 }
 return {total,originalInGrammar,enumerate};
}
export function prepare(input,request){
 const {spec,total}=validateSpec(input);need(!own(spec,'candidate')&&total<=spec.maxScenarios&&total<=32,'E_SYNTH_DOMAIN');
 canonical(request,100000);const q=structuredClone(request);
 need(keys(q,['requirement','target','grammar','maxCandidates','preserve'])&&int(q.maxCandidates,1,8),'E_SYNTH_REQUEST');
 need(spec.requirements.some(r=>r.id===q.requirement),'E_REQUIREMENT');
 need(uniqueArray(q.preserve,10,x=>keys(x,['scope','channel'])&&['all','passing'].includes(x.scope)&&['final','barriers','outputs','outputValues','requests'].includes(x.channel)),'E_PRESERVE');
 const p=parse(spec.baseline),target=sites(spec.baseline).find(s=>eq(s,q.target));need(target,'E_STALE_OR_INVALID_SITE');
 need(q.grammar?.kind===target.kind,'E_GRAMMAR_KIND');
 const space=target.kind==='expression'?expressionSpace(q.grammar,p,target):durationSpace(q.grammar,p,target);
 need(space.total>0,'E_EMPTY_GRAMMAR');
 const alternatives=[];
 for(const replacement of space.enumerate()){alternatives.push({id:`candidate_${alternatives.length+1}`,replacement:structuredClone(replacement)});if(alternatives.length===q.maxCandidates)break;}
 need(alternatives.length===Math.min(space.total,q.maxCandidates),'E_GENERATOR_COUNT');
 const changeRequest={requirement:q.requirement,target:q.target,alternatives,maxCandidates:q.maxCandidates,preserve:q.preserve};
 return {spec,request:q,changeRequest,grammarSize:space.total,originalExcluded:space.originalInGrammar};
}
export function synthesize(input,request){const p=prepare(input,request),r=change(p.spec,p.changeRequest),attempted=r.trials.length,untried=p.grammarSize-attempted;
 let termination=r.summary.termination;
 if(['no-acceptable-candidate-in-list','search-not-established','budget-exhausted'].includes(termination))termination=untried>0?'budget-exhausted':r.trials.some(x=>x.outcome==='not-established')?'search-not-established':'no-acceptable-candidate-in-grammar';
 return {version:VERSION,summary:{termination,grammarSize:p.grammarSize,originalExcluded:p.originalExcluded,generated:p.changeRequest.alternatives.length,attempted,untried,domainSize:r.summary.domainSize,searchComplete:untried===0,unresolved:r.trials.filter(x=>x.outcome==='not-established').length,selected:r.summary.selected,globalCorrectnessEstablished:false},generated:p.changeRequest.alternatives,evaluation:r};
}
export function encode(input,request,result){const p=prepare(input,request);const text=JSON.stringify({version:VERSION,spec:p.spec,request:p.request,result});need(Buffer.byteLength(text,'utf8')<=MAX_BYTES,'E_EVIDENCE_SIZE');return text;}
export function verify(doc,s,q){need(s!==undefined&&q!==undefined,'E_EXPECTED_SPEC_AND_REQUEST');const p=prepare(s,q);need(keys(doc,['version','spec','request','result'])&&doc.version===VERSION&&eq(doc.spec,p.spec)&&eq(doc.request,p.request),'E_SYNTH_BINDING');const result=synthesize(p.spec,p.request);need(equal(doc,JSON.parse(encode(p.spec,p.request,result))),'E_SYNTH_EVIDENCE');return {status:'verified',scope:'bound-finite-synthesis-consistency',summary:result.summary};}
