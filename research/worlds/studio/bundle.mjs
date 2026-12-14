import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const strip=s=>s.replace(/^(?:import |export \{).*\n/gm,'').replace(/^export /gm,'');
const demos={reservoir:JSON.parse(read('../examples/reservoir.json')),calibration:JSON.parse(read('../examples/calibration.json'))};
const script=`const kernel=(()=>{${strip(read('../../g2/dist/kernel.js'))}\nreturn {Kernel,ArchiveAbort,FlowError,canonical};})();\nconst parser=(()=>{${strip(read('../../g2/dist/parser.js'))}\nreturn {parse};})();\nconst api=(()=>{const {Kernel,ArchiveAbort,FlowError,canonical}=kernel;${strip(read('../../g2/dist/session.js'))}\nreturn {BatchSession,replayBatch};})();\nconst worlds=(()=>{const {canonical}=kernel,{parse}=parser,{BatchSession,replayBatch}=api;${strip(read('../dist/worlds.js'))}\nreturn {runExperiment,compareWorlds,coverage,encodeDocument,verifyDocument};})();\n(()=>{const {runExperiment,compareWorlds,coverage,encodeDocument,verifyDocument}=worlds;const demos=${JSON.stringify(demos)};${strip(read('app.js'))}\n})();`;
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',`<style>${read('style.css')}</style>`).replace('<script type="module" src="app.js"></script>',()=>`<script>${script.replace(/<\/script/gi,'<\\/script')}</script>`);
writeFileSync(new URL('../Flow-Worlds.html',import.meta.url),html);
