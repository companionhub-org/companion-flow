// The UI adapter delegates all semantic checks to existing modules.
import {join} from 'node:path';
import {readdirSync} from 'node:fs';
import {BatchSession,parse} from '../g2/dist/session.js';
import {sites} from '../change/ast.mjs';
import {EvidenceEvolutionStore} from '../evolution-evidence/ledger.mjs';
import {plan,verify} from '../evolution-search/search.mjs';
import {validatePolicy} from '../evolution/evolution.mjs';
import {analyze,encode,verify as verifyFuture,witness} from '../future/future.mjs';
import {CheckpointStore} from '../checkpoint/checkpoint.mjs';
const need=(v,m)=>{if(!v)throw Error(m);};
const pin=h=>{need(typeof h==='string'&&/^[a-f0-9]{64}$/.test(h),'E_STUDIO4_HEAD');return h;};
function advance(s,n){if(n==='all'){while(s.position().status==='paused')s.advance(10000);}else{need(Number.isSafeInteger(n)&&n>=0&&n<=10000,'E_STUDIO4_UNITS');if(n)s.advance(n);}return s;}
const view=(id,s)=>({id,position:s.position(),state:s.state()});
export function execute(root,policy,op,a){
 const p=validatePolicy(policy),ledger=()=>new EvidenceEvolutionStore(join(root,'ledger'),p),worlds=()=>new CheckpointStore(join(root,'worlds'));
 switch(op){
 case 'policy':return p;
 case 'inspect':return ledger().inspect(a.head===null?undefined:pin(a.head));
 case 'init':return ledger().initialize();
 case 'sites':{const h=ledger().inspect(pin(a.head));need(h.records.length,'E_STUDIO4_EMPTY');return sites(h.records.at(-1).source);}
 case 'plan':return plan(ledger(),p,pin(a.head),a.request);
 case 'verify':return verify(ledger(),p,pin(a.head),a.request,a.document);
 case 'commit':return ledger().commit(pin(a.head),a.request,a.document,a.id);
 case 'future-run':return JSON.parse(encode(a.spec,a.request,analyze(a.spec,a.request)));
 case 'future-verify':return verifyFuture(a.document,a.spec,a.request);
 case 'future-witness':return witness(a.spec,a.request,a.index,a.probe);
 case 'world-list':{worlds();return readdirSync(join(root,'worlds')).filter(n=>/^[a-f0-9]{64}\.checkpoint\.json$/.test(n)).sort().map(n=>n.slice(0,64));}
 case 'world-create':{const q=a.spec;need(q&&typeof q.source==='string'&&Object.keys(q).every(k=>['source','plan','limits','capabilities'].includes(k)),'E_STUDIO4_SPEC');const s=advance(new BatchSession(parse(q.source),q.plan,q.limits,q.capabilities),a.units);return view(worlds().save(s),s);}
 case 'world-inspect':return view(a.id,worlds().load(a.id));
 case 'world-resume':{const w=worlds(),s=w.load(a.id);need(s.position().status==='paused','E_STUDIO4_NOT_PAUSED');advance(s,a.units);return view(w.save(s),s);}
 case 'world-fork':{const w=worlds(),s=advance(w.load(a.id).forkAtBarrier(a.suffix),a.units);return view(w.save(s),s);}
 case 'world-export':return {text:worlds().export(a.id).toString('utf8')};
 case 'world-import':{need(typeof a.text==='string','E_STUDIO4_IMPORT');const expected=a.id===null||a.id===undefined?undefined:a.id;need(expected===undefined||typeof expected==='string'&&/^[a-f0-9]{64}$/.test(expected),'E_CHECKPOINT_ID');const w=worlds(),id=w.import(Buffer.from(a.text,'utf8'),expected);return view(id,w.load(id));}
 default:throw Error('E_STUDIO4_OPERATION');
 }
}
