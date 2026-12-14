// Small offline bundle for these four known modules; no general-purpose bundler.
import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const strip=s=>s.replace(/^(?:import |export \{).*\n/gm,'').replace(/^export /gm,'');
const script=`const kernel=(()=>{${strip(read('../dist/kernel.js'))}\nreturn {Kernel,ArchiveAbort,FlowError,canonical};})();\nconst parser=(()=>{${strip(read('../dist/parser.js'))}\nreturn {parse};})();\nconst api=(()=>{const {Kernel,ArchiveAbort,FlowError,canonical}=kernel;${strip(read('../dist/session.js'))}\nreturn {BatchSession,replayBatch};})();\n(()=>{const {parse}=parser;const {BatchSession,replayBatch}=api;${strip(read('app.js'))}\n})();`;
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',`<style>${read('style.css')}</style>`).replace('<script type="module" src="app.js"></script>',`<script>${script.replace(/<\/script/gi,'<\\/script')}</script>`);
writeFileSync(new URL('../Flow-Studio.html',import.meta.url),html);
