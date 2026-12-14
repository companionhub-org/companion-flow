// Auditable, fixed dependency graph. Browser adapters only; originals unchanged.
import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
function module(p,bindings,returns){const source=read(p).replace(/^(?:import |export \{).*\n/gm,'').replace(/^export /gm,'');if(/^(?:import|export)\b/m.test(source))throw Error('Unbundled module: '+p);return `(()=>{${bindings}\n${source}\nreturn {${returns}};})()`;}
// Restricted replacement for node:util in these modules' JSON-data comparisons.
// Does not claim equivalence for arbitrary JS objects. Data created by these
// modules / parsed JSON only, including arrays and null-prototype dictionaries.
const adapter=`function isDeepStrictEqual(a,b){
 if(Object.is(a,b))return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return false;
 if(Object.getPrototypeOf(a)!==Object.getPrototypeOf(b)||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a)&&a.length!==b.length)return false;
 const ka=Object.keys(a),kb=Object.keys(b);
 return ka.length===kb.length&&ka.every(k=>Object.hasOwn(b,k)&&isDeepStrictEqual(a[k],b[k]));
}
const Buffer={byteLength:(s,encoding)=>{if(encoding!=='utf8')throw Error('E_ENCODING');return new TextEncoder().encode(s).length;}};`;
const code=[adapter,
 `const kernel=${module('../g2/dist/kernel.js','','Kernel,ArchiveAbort,FlowError,canonical')};`,
 `const parser=${module('../g2/dist/parser.js','','parse')};`,
 `const session=${module('../g2/dist/session.js','const {Kernel,ArchiveAbort,FlowError,canonical}=kernel;const {parse}=parser;','BatchSession,replayBatch,canonical,parse')};`,
 `const prefix=${module('../exploration/prefix-cache.mjs','','indexPrefixes,PrefixCache')};`,
 `const temporal=${module('../temporal/monitor.mjs','','temporalCheck')};`,
 `const exploration=${module('../exploration/engine.mjs','const {BatchSession,parse,canonical}=session;const {indexPrefixes,PrefixCache}=prefix;const {temporalCheck}=temporal;','validateSpec,explore,exploreShared,reproduceScenario,encode,verifyDocument,MAX_BYTES')};`,
 `const minimization=${module('../minimization/minimize.mjs','const {validateSpec,reproduceScenario,MAX_BYTES}=exploration;const {canonical}=session;','VERSION,minimize,encode,verifyDocument')};`,
 `const repairing=${module('../repair/repair.mjs','const {validateSpec,explore,MAX_BYTES}=exploration;const {canonical,parse}=session;const {FlowError,ArchiveAbort}=kernel;','VERSION,repair,encode,verifyDocument')};`,`const ast=${module('../change/ast.mjs','const {parse,canonical}=session;','sites,apply,EditError,printProgram')};`,
 `const changeModule=${module('../change/change.mjs','const {validateSpec,reproduceScenario,MAX_BYTES}=exploration;const {canonical}=session;const {FlowError,ArchiveAbort}=kernel;const equal=isDeepStrictEqual;const {sites,apply,EditError}=ast;','VERSION,change,encode,verify,passing,known,snapshot,assessScenario')};`,
 `const synthesis=${module('../synthesis/synthesis.mjs','const {canonical,parse}=session;const {sites}=ast;const {change}=changeModule;const {validateSpec,MAX_BYTES}=exploration;const equal=isDeepStrictEqual;','VERSION,prepare,synthesize,encode,verify')};`,
 `const guided=${module('../guided-synthesis/guided.mjs','const {prepare,synthesize}=synthesis;const {apply,EditError}=ast;const {passing,known,snapshot,assessScenario}=changeModule;const {reproduceScenario,MAX_BYTES}=exploration;const {canonical}=session;const {FlowError,ArchiveAbort}=kernel;const equal=isDeepStrictEqual;','VERSION,guided,encode,verify')};`,
 `const multi=${module('../multi-synthesis/multi.mjs','const {prepare:prepareSingle}=synthesis;const {apply,sites,EditError}=ast;const {passing,known,snapshot,assessScenario}=changeModule;const {validateSpec,reproduceScenario,MAX_BYTES}=exploration;const {canonical,parse}=session;const {FlowError,ArchiveAbort}=kernel;const equal=isDeepStrictEqual;','VERSION,prepare,applySet,synthesize,reference,encode,verify,witness')};`,
 `const optimization=${module('../optimization/optimize.mjs','const {prepare:prepareMulti,applySet}=multi;const {EditError}=ast;const {passing,known,assessScenario}=changeModule;const {reproduceScenario,MAX_BYTES}=exploration;const {canonical}=session;const {FlowError,ArchiveAbort}=kernel;const equal=isDeepStrictEqual;','VERSION,prepare,optimize,reference,encode,verify,inspect')};`,read('worker.js')].join('\n');
const j=p=>JSON.parse(read(p));
const demos={resource:{spec:j('../repair/examples/resource.spec.json'),repair:j('../repair/examples/resource.request.json'),min:{index:3,target:'baseline',requirement:'nonnegative',maxExecutions:64}},service:{spec:j('../repair/examples/service.spec.json'),repair:j('../repair/examples/service.request.json'),min:{index:2,target:'baseline',requirement:'timely',maxExecutions:64}},lift:{spec:j('../temporal/examples/lift-compare.json'),min:{index:1,target:'regression',requirement:j('../temporal/examples/lift-compare.json').requirements[0].id,maxExecutions:32}},reservoir:{spec:j('../exploration/examples/reservoir-compare.json')},companion:{spec:j('../exploration/examples/companion-compare.json')},regression:{spec:j('../minimization/examples/regression.spec.json'),min:j('../minimization/examples/regression.request.json')}};
for(const [name,mode,dir,base] of [ ['structural','change','change','resource'],['synth','synthesis','synthesis','nested'],['guided','guided','guided-synthesis','scaled-32'],['multi','multi','multi-synthesis','mixed'],['tradeoff','optimize','optimization','tradeoff'],['latency','optimize','optimization','latency'],['limited','optimize','optimization','budget'],['conflict','optimize','optimization','preservation'] ]) demos[name]={spec:j(`../${dir}/examples/${base}.spec.json`),advanced:{mode,request:j(`../${dir}/examples/${base}.request.json`)}};
const jsLiteral=o=>JSON.stringify(o).replace(/</g,'\\u003c');
const script=`const WORKER_SOURCE=${jsLiteral(code)};const DEMOS=${jsLiteral(demos)};\n${read('app.js')}`;
const html=read('index.html').replace('/* STYLE */',()=>read('style.css')).replace('/* APP */',()=>script);
writeFileSync(new URL('Companion-Flow-Studio-3.html',import.meta.url),html);
