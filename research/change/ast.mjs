// Structural single-site edits of the textual subset, not general IR surgery.
import {parse,canonical} from '../g2/dist/session.js';
const own=Object.hasOwn;
const eq=(a,b)=>canonical(a)===canonical(b);
export class EditError extends Error {}
const need=(v,code)=>{if(!v)throw new EditError(code);};
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
function validateExpression(e,depth=0){
 need(depth<=64&&e!==null&&typeof e==='object'&&!Array.isArray(e),'E_EXPRESSION');
 if(keys(e,['lit'])){const v=e.lit;need(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&v>=0,'E_LITERAL');}
 else if(keys(e,['ref']))need(typeof e.ref==='string'&&/^[A-Za-z_][A-Za-z_0-9]{0,127}$/.test(e.ref),'E_REFERENCE');
 else if(keys(e,['if','then','else'])){for(const k of ['if','then','else'])validateExpression(e[k],depth+1);}
 else{need(keys(e,['op','left','right'])&&['+','-','*','/','==','<','&&','||'].includes(e.op),'E_EXPRESSION');validateExpression(e.left,depth+1);validateExpression(e.right,depth+1);}
}
// Decimal spelling without exponential notation (not supported by the parser).
function scalar(v){
 if(typeof v!=='number')return JSON.stringify(v);
 need(Number.isFinite(v),'E_PRINT_NUMBER');
 const s=String(v);if(!s.includes('e'))return s;
 const [mant,e]=s.split('e'), sign=mant.startsWith('-')?'-':'', [a,b='']=mant.replace('-','').split('.'),d=a+b,pos=a.length+Number(e);
 return sign+(pos<=0?'0.'+'0'.repeat(-pos)+d:pos>=d.length?d+'0'.repeat(pos-d.length):d.slice(0,pos)+'.'+d.slice(pos));
}
export function expr(e){if(own(e,'lit'))return scalar(e.lit);if(own(e,'ref'))return e.ref;if(own(e,'if'))return `if(${expr(e.if)}, ${expr(e.then)}, ${expr(e.else)})`;need(own(e,'op'),'E_PRINT_EXPR');return `(${expr(e.left)} ${e.op} ${expr(e.right)})`;}
function body(b){return b.map(st=>own(st,'set')?`${st.set} = ${expr(st.value)};`:own(st,'print')?`print(${expr(st.print)});`:own(st,'emit')?`emit ${st.emit}(${st.args.map(expr).join(', ')});`:own(st,'request')?`request ${st.request}(${expr(st.payload)}) then ${st.reply};`:`${st.repeat?'every':'after'} ${st.after} ms { ${body(st.body)} };`).join(' ');}
export function printProgram(p){const text=[...Object.entries(p.signals).map(([n,v])=>`signal ${n} = ${scalar(v)}`),...p.derives.map(d=>`derive ${d.name} = ${expr(d.expr)}`),...Object.entries(p.events).map(([n,a])=>`event ${n}(${a.join(', ')})`),...p.handlers.map(h=>`on ${h.event}(${p.events[h.event].join(', ')}) { ${body(h.body)} }`),body(p.bootstrap??[])].filter(Boolean).join('\n')+'\n';need(text.length<=100000,'E_SOURCE_SIZE');let parsed;try{parsed=parse(text);}catch(e){if(e?.constructor!==Error)throw e;throw new EditError('E_PRINT_PARSE: '+e.message);}need(eq(parsed,p),'E_PRINT_ROUNDTRIP');return text;}
export function sites(source){const p=parse(source),out=[];
 function e(v,path){out.push({kind:'expression',path,expected:v});if(own(v,'op')){e(v.left,[...path,'left']);e(v.right,[...path,'right']);}else if(own(v,'if'))for(const k of ['if','then','else'])e(v[k],[...path,k]);}
 function b(stmts,path){stmts.forEach((s,i)=>{const at=[...path,i];for(const k of ['value','print','payload'])if(own(s,k))e(s[k],[...at,k]);if(own(s,'args'))s.args.forEach((v,j)=>e(v,[...at,'args',j]));if(own(s,'after')){out.push({kind:'duration',path:[...at,'after'],expected:s.after});b(s.body,[...at,'body']);}});}
 p.derives.forEach((d,i)=>e(d.expr,['derives',i,'expr']));p.handlers.forEach((h,i)=>b(h.body,['handlers',i,'body']));b(p.bootstrap,['bootstrap']);return out;
}
export function apply(source,target,replacement){canonical(target,100000);canonical(replacement,100000);const hit=sites(source).find(s=>eq(s,target));need(hit,'E_STALE_OR_INVALID_SITE');if(hit.kind==='duration')need(Number.isSafeInteger(replacement)&&replacement>=0,'E_DURATION');else validateExpression(replacement);const p=parse(source);let parent=p;for(const k of hit.path.slice(0,-1))parent=parent[k];parent[hit.path.at(-1)]=structuredClone(replacement);return printProgram(p);}
