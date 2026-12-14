import fs from 'node:fs';import {cases} from './fixtures.mjs';import {guided,encode,verify} from './guided.mjs';
const write=(name,k,data)=>fs.writeFileSync(new URL(`examples/${name}.${k}`,import.meta.url),data);
const json=(name,k,value)=>write(name,k+'.json',JSON.stringify(value,null,2)+'\n');
for(const [name,s,q] of cases()){
 const result=guided(s,q),text=encode(s,q,result),verified=verify(JSON.parse(text),s,q);
 json(name,'spec',s);json(name,'request',q);write(name,'evidence.json',text);json(name,'verified',verified);
 if(result.selected)write(name,'synthesized.flow',result.selected.source);
 console.log(JSON.stringify({name,...result.summary,referenceTermination:verified.referenceTermination,evaluations:result.trials.map(x=>x.evaluated.length)}));
}
