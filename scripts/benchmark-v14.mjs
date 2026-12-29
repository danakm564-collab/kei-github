// Offline exact o200k_base counts. Supply gpt-tokenizer@4.1.2 locally, e.g. NODE_PATH.
// No network, no AI calls, no user project data. v1.3 baseline is unchanged packContext().
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {packContext,encodeKCP,decodeKCP} from '../lib/context.mjs';
import {budgetContext,snapshotContext,deltaContext,selectContext} from '../lib/context-engine.mjs';
const require=createRequire(import.meta.url);
let encode;try{({encode}=require('gpt-tokenizer/encoding/o200k_base'))}catch{throw Error('Install the reviewed gpt-tokenizer@4.1.2 separately; bytes do not establish tokens')}
const codec={packContext,encodeKCP};
const count=x=>encode(JSON.stringify(x)).length;
const pct=(a,b)=>Number((100*(1-b/a)).toFixed(1));
const record=(i,long=false)=>({repo:'example/project',task:'EX-'+String(i).padStart(3,'0'),issue:i,status:'review',source:'https://github.com/example/project/issues/'+i,head:'a'.repeat(40),scope:['src/ui'],dependencies:['contract:#1'],gate:'HOLD until evidence verified',approvals:['review only'],tests:['unit: passed; verify exact head'],next:'review',summary:'Implementation ready for review; no merge permission.',...(long?{notes:'Historical implementation details retained at original source. '.repeat(40)}:{})});
const ns=records=>({accountId:1,repoId:2,repo:'example/project',revision:'a'.repeat(40),records});
const rows=[];
function budgetCase(scenario,records){
 const v13=packContext(records),v14=budgetContext({records,unit:'tokens',limit:1000000,allowNoteReferences:true},codec,encode);
 assert.ok(v14.fits);
 if(v14.format==='KCP/1')for(const [i,x] of v14.payload.snapshot.entries()){const {notes,...core}=records[i];assert.deepEqual(decodeKCP(x.record),core);assert.equal(x.detail?.source,notes===undefined?undefined:records[i].source)}
 else assert.deepEqual(v14.payload,records);
 rows.push({scenario,rawTokens:count(records),v13Tokens:count(v13),v14PayloadTokens:count(v14.payload),v14EnvelopeTokens:count(v14),reductionPct:pct(count(v13),count(v14.payload)),envelopeReductionPct:pct(count(v13),count(v14)),format:v14.format,criticalFieldsPreserved:true});
}
function deltaCase(scenario,before,after){
 const previous=snapshotContext(ns(before),codec);
 const delta=deltaContext({previous,current:ns(after),expectedPriorDigest:previous.digest,priorAvailable:true},codec);
 const replay=new Map(before.map(r=>[r.source,r]));for(const r of delta.removed)replay.delete(r.source);for(const r of delta.upserts)replay.set(r.source,r);
 assert.equal(snapshotContext(ns([...replay.values()]),codec).digest,delta.currentDigest);
 const baseline=count(packContext(after));
 rows.push({scenario,rawTokens:count(after),v13Tokens:baseline,v14PayloadTokens:count(delta),v14EnvelopeTokens:count(delta),reductionPct:pct(baseline,count(delta)),envelopeReductionPct:pct(baseline,count(delta)),format:'delta',priorMetadataTokens:count(previous),nextMetadataTokens:count(snapshotContext(ns(after),codec)),criticalFieldsPreserved:true});
}
budgetCase('short-status',[record(1)]);
budgetCase('short-task-batch',Array.from({length:20},(_,i)=>record(i+1)));
budgetCase('long-historical-notes',Array.from({length:30},(_,i)=>record(i+1,true)));
budgetCase('mixed-checkpoints',Array.from({length:12},(_,i)=>record(i+1,i%3===0)));
const previous=Array.from({length:50},(_,i)=>record(i+1,true));
deltaCase('resume-one-change',previous,previous.map((r,i)=>i===3?{...r,status:'blocked',gate:'HOLD: evidence missing'}:r));
deltaCase('resume-add-remove',previous,[...previous.slice(2),record(51),record(52)]);
const manifest={accountId:1,repoId:2,repo:'example/project',revision:'a'.repeat(40),complete:true,scope:['src/ui'],required:['README.md'],documents:[{path:'AGENTS.md',kind:'instruction',blob:'a'.repeat(40),dependencies:[]},{path:'README.md',kind:'reference',blob:'a'.repeat(40),dependencies:[]},{path:'src/ui/view.js',kind:'code',blob:'a'.repeat(40),dependencies:['shared/api.js']},{path:'shared/api.js',kind:'contract',blob:'a'.repeat(40),dependencies:[]},...Array.from({length:40},(_,i)=>({path:`other/${i}.js`,kind:'code',blob:'a'.repeat(40),dependencies:[]}))]};
const selected=selectContext(manifest);assert.equal(selected.selected.length,4);
for(const row of rows)console.log(JSON.stringify(row));
const sorted=rows.map(r=>r.reductionPct).sort((a,b)=>a-b),envelopes=rows.map(r=>r.envelopeReductionPct).sort((a,b)=>a-b);console.log(JSON.stringify({scenarios:rows.length,medianPayloadReductionPct:(sorted[2]+sorted[3])/2,medianEnvelopeReductionPct:(envelopes[2]+envelopes[3])/2,selection:{candidates:manifest.documents.length,selected:selected.selected.length,omitted:selected.omittedCount,baseline:'full-inventory counterfactual, not measured v1.3 routing'},scope:'offline modeled payloads; not total host costs or quality benchmark'}));
