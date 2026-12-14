import {readFileSync} from 'node:fs';
import {inspect} from './inspect.mjs';
const [path,index]=process.argv.slice(2);
if(!path||index===undefined){console.error('Usage: node view.mjs TRACE.json RECORD_INDEX');process.exit(1);}
console.log(JSON.stringify(inspect(JSON.parse(readFileSync(path,'utf8')),Number(index)),null,2));
