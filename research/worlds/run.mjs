import {readFileSync,statSync} from 'node:fs';
import {runExperiment,summarize,encodeDocument,ExperimentError} from './dist/worlds.js';
try{
  const file=process.argv[2];if(!file)throw new ExperimentError('E_USAGE','argv','node research/worlds/run.mjs experiment.json [--full]');
  if(statSync(file).size>1_000_000)throw new ExperimentError('E_SPEC','file','Input file too large');
  const buf=readFileSync(file);if(buf.length>1_000_000)throw new ExperimentError('E_SPEC','file','Input file too large');
  const spec=JSON.parse(buf.toString('utf8')),r=runExperiment(spec);
  // No trailing newline in the transport document: count exactly what the verifier reads.
  process.stdout.write(process.argv.includes('--full')?encodeDocument(spec,r):JSON.stringify(summarize(r),null,2)+'\n');
  process.exitCode=r.status==='pass'?0:r.status==='fail'?2:3;
}catch(e){console.error(JSON.stringify({status:'error',code:e.code??'E_EXPERIMENT',path:e.path??null,message:e.message}));process.exitCode=1;}
