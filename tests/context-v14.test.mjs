import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {encodeKCP,decodeKCP,packContext} from '../lib/context.mjs';
import {selectContext,budgetContext,snapshotContext,deltaContext,measurePayload} from '../lib/context-engine.mjs';
const codec={encodeKCP,packContext};
const blob='a'.repeat(40),head='b'.repeat(40);
const doc=(path,kind='code',dependencies=[])=>({path,kind,blob,dependencies});
const task=(i=1,extra={})=>({repo:'example/project',task:'EX-'+String(i).padStart(3,'0'),issue:i,status:'review',source:'https://github.com/example/project/issues/'+i,head,scope:['src/ui'],dependencies:['contract:#12'],gate:'HOLD: verify owner clearance',approvals:['review only'],tests:['required test pending'],next:'verify test',...extra});
const ns=(records,extra={})=>({accountId:1,repoId:2,repo:'example/project',revision:head,records,...extra});
const plan={accountId:1,repoId:2,repo:'example/project',revision:head,complete:true,scope:['src/ui'],required:['README.md'],documents:[doc('AGENTS.md'),doc('src/ui/view.js','code',['shared/api.js']),doc('shared/api.js','code',['shared/schema.js']),doc('shared/schema.js','contract'),doc('README.md','reference'),doc('test/gates.md','gate'),doc('src/uino/unrelated.js'),doc('other/notes.md','notes'),doc('tests/acceptance.md','evidence')]};

test('select preserves mandatory context, explicit paths and transitive dependencies; no prefix collision',()=>{
 const r=selectContext(plan);assert.deepEqual(r.selected.map(x=>x.path),['AGENTS.md','README.md','shared/api.js','shared/schema.js','src/ui/view.js','test/gates.md','tests/acceptance.md']);assert.equal(r.omittedCount,2);assert.equal(r.liveChecksRequired,true);assert.equal(r.revision,head);assert.equal(r.repoId,2);
});
test('selection fails closed on incomplete, missing, duplicate, malformed and conflicting scope declarations',()=>{
 for(const v of [{...plan,complete:false},{...plan,revision:'main'},{...plan,repoId:0},{...plan,scope:['missing']},{...plan,required:['missing']},{...plan,documents:[...plan.documents,plan.documents[0]]},{...plan,documents:[...plan.documents,doc('new.js','code',['gone.js'])]},{...plan,documents:[doc('../secret')]},{...plan,documents:[doc('x','unknown')]}])assert.throws(()=>selectContext(v));
 const cycle={accountId:1,repoId:2,repo:'example/project',revision:head,complete:true,scope:['a'],required:[],documents:[doc('a','code',['b']),doc('b','code',['a'])]};assert.equal(selectContext(cycle).selected.length,2);
});
test('budget prefers short raw records, preserves all mandatory fields, measures exact payload',()=>{
 const records=[task()];const r=budgetContext({records,unit:'bytes',limit:100000,allowNoteReferences:false},codec);assert.equal(r.format,'json');assert.equal(r.size,measurePayload(records,'bytes'));assert.deepEqual(r.payload,records);assert.equal(r.fits,true);
});
test('budget uses KCP only for explicit summarized note references, retains source, hash and critical fields',()=>{
 const record=task(1,{summary:'Review pending',notes:'Historical note; original retained. '.repeat(300)});
 const r=budgetContext({records:[record],unit:'bytes',limit:100000,allowNoteReferences:true},codec);assert.equal(r.format,'KCP/1');const {notes,...core}=record;assert.deepEqual(decodeKCP(r.payload.snapshot[0].record),core);assert.equal(r.payload.snapshot[0].detail.source,record.source);assert.match(r.payload.snapshot[0].detail.sha256,/^[a-f0-9]{64}$/);
 for(const [rec,allow] of [[record,false],[task(1,{notes:record.notes}),true]])assert.equal(budgetContext({records:[rec],unit:'bytes',limit:100000,allowNoteReferences:allow},codec).format,'json');
});
test('budget never silently truncates; explicit unit and invalid data fail; injected tokenizer measures actual serialized form',()=>{
 const config={records:[task()],unit:'bytes',limit:1,allowNoteReferences:true};const r=budgetContext(config,codec);assert.equal(r.fits,false);assert.equal(r.overBy,r.size-1);assert.equal('payload' in r,false);
 assert.throws(()=>budgetContext({...config,unit:'estimate'},codec));assert.throws(()=>budgetContext({...config,records:[{...task(),gate:12}]},codec));assert.throws(()=>budgetContext({...config,limit:-1},codec));
 const utf8=x=>Array.from(x);const t=budgetContext({...config,unit:'tokens',limit:100000},codec,utf8);assert.equal(t.size,utf8(JSON.stringify(t.payload)).length);
});
test('snapshot is metadata-only, deterministic, deduplicates exact records and rejects ambiguous identities',()=>{
 const a=task(1,{notes:'long text'}),b=task(2);const first=snapshotContext(ns([a,b]),codec),second=snapshotContext(ns([b,a,a]),codec);assert.deepEqual(first,second);assert.equal(first.entries.length,2);assert.ok(!JSON.stringify(first).includes('long text'));assert.throws(()=>snapshotContext(ns([a,{...a,status:'blocked'}]),codec));assert.throws(()=>snapshotContext(ns([{...a,repo:'other/project'}]),codec));
});
test('incremental delta identifies changes, new records and removals, even when git revision is unchanged',()=>{
 const a=task(1),b=task(2),c=task(3);const previous=snapshotContext(ns([a,b,c]),codec),updated={...b,status:'blocked',gate:'HOLD'};const added=task(4);const current=ns([a,updated,added]);
 const delta=deltaContext({previous,current,expectedPriorDigest:previous.digest,priorAvailable:true},codec);
 assert.equal(delta.unchanged,1);assert.equal(delta.upserts.length,2);assert.deepEqual(delta.upserts.find(r=>r.issue===2),updated);assert.equal(delta.removed[0].source,c.source);assert.equal(delta.currentDigest,snapshotContext(current,codec).digest);assert.equal(delta.liveChecksRequired,true);
});
test('delta rejects cross-account/repo, stale digest, tampered index, missing retained context',()=>{
 const previous=snapshotContext(ns([task()]),codec),valid={previous,current:ns([task()]),expectedPriorDigest:previous.digest,priorAvailable:true};
 for(const v of [{...valid,priorAvailable:false},{...valid,expectedPriorDigest:'f'.repeat(64)},{...valid,current:ns([task()],{accountId:3})},{...valid,current:ns([task()],{repoId:9})},{...valid,previous:{...previous,entries:[{...previous.entries[0],fingerprint:'f'.repeat(64)}]}}])assert.throws(()=>deltaContext(v,codec));
 assert.equal(deltaContext(valid,codec).unchanged,1);
});
test('CLI context select/budget/snapshot/delta are offline, JSON-based and reject extra arguments',()=>{
 const run=(name,input,...args)=>spawnSync(process.execPath,['bin/kei-github.mjs','context',name,...args],{input:JSON.stringify(input),encoding:'utf8'});
 const select=run('select',plan);assert.equal(select.status,0,select.stderr);assert.equal(JSON.parse(select.stdout).omittedCount,2);
 const b=run('budget',{records:[task()],unit:'bytes',limit:100000,allowNoteReferences:false});assert.equal(b.status,0,b.stderr);assert.equal(JSON.parse(b.stdout).format,'json');
 const snap=run('snapshot',ns([task()]));assert.equal(snap.status,0,snap.stderr);const previous=JSON.parse(snap.stdout);
 const delta=run('delta',{previous,current:ns([task()]),expectedPriorDigest:previous.digest,priorAvailable:true});assert.equal(delta.status,0,delta.stderr);assert.equal(JSON.parse(delta.stdout).unchanged,1);
 assert.notEqual(run('budget',{},'extra').status,0);
});
