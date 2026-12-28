import {createRequire} from 'node:module';
import {packContext} from '../lib/context.mjs';
const require=createRequire(import.meta.url);
let encode;
try{({encode}=require('gpt-tokenizer/encoding/o200k_base'))}catch{}
const measure=s=>({bytes:Buffer.byteLength(s),tokens:encode?encode(s).length:null});
for(const count of [10,50,100]){
  const records=Array.from({length:count},(_,i)=>({
    repo:'example/project',task:'EX-'+String(i+1).padStart(3,'0'),issue:i+1,status:'review',
    source:'https://github.com/example/project/issues/'+(i+1),
    base:'a'.repeat(40),head:'b'.repeat(40),scope:['src/ui'],tests:['unit: passed'],dependencies:['contract:#1'],approvals:['review only'],evidence:['see source'],next:'review',
    notes:'Historic implementation notes retained at source. '.repeat(50),
    summary:'Implementation ready for review; no merge or release approval.'
  }));
  const baseline=JSON.stringify(records),packed=JSON.stringify(packContext(records));
  console.log(JSON.stringify({scenario:'long-note-checkpoints',count,baseline:measure(baseline),packed:measure(packed),
    byteReductionPct:Number((100*(1-Buffer.byteLength(packed)/Buffer.byteLength(baseline))).toFixed(1)),tokenizer:encode?'o200k_base':'unavailable'}));
}
