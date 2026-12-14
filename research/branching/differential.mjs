// Compare against the actual previous version, not only a new-code self-replay.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {readFileSync} from 'node:fs';
import * as live from '../worlds/dist/worlds.js';
import {canonical} from '../g2/dist/kernel.js';
if(!process.argv[2])throw Error('Pass previous project root (companion-flow)');
const old=await import(pathToFileURL(join(resolve(process.argv[2]),'research/worlds/dist/worlds.js')));
const demo=name=>JSON.parse(readFileSync(new URL('../worlds/examples/'+name+'.json',import.meta.url),'utf8'));
let seed=9871;const random=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
const counts={prefixes:{},worlds:{}};const add=(where,key)=>counts[where][key]=(counts[where][key]??0)+1;
let experiments=0,branches=0;
for(let i=0;i<60;i++){
 const s=demo(i%2?'calibration':'reservoir');
 if(i%2){for(const w of s.worlds){const a=w.suffix[0].inputs[0];a.value=random(71)-25;a.ok=!!random(2);}}
 else{for(const w of s.worlds)for(const a of w.suffix[0].inputs)a.args[0]=random(11)-5;}
 s.limits={journal:3+random(24),fuel:150+random(4000),historyChars:600+random(20000)};
 // Both versions may fail to construct for very small budgets. The contract requires identical rejection.
 const run=(api,n)=>{try{return {result:api.runExperiment(s,n)};}catch(e){return {error:{code:e.code,path:e.path,message:e.message}};}};
 const a=run(old,1+random(7)),b=run(live,1+random(7));assert.equal(canonical(a),canonical(b),`case ${i}`);experiments++;
 if(b.result){add('prefixes',b.result.prefix.position.status);for(const w of b.result.worlds){add('worlds',w.trace.position.status);branches++;}
  const doc=live.encodeDocument(s,b.result);assert.equal(doc,old.encodeDocument(s,a.result));assert.equal(old.verifyDocument(JSON.parse(doc),s).status,'verified');}
 else add('prefixes','construction-rejected');
}
console.log(JSON.stringify({experiments,branches,exactMatches:experiments,counts},null,2));
