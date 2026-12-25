import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,renameSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {delta} from '../lib/delta.mjs';

test('delta includes both rename paths, ignores uncommitted edits and fails closed',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'kei-'));
 t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd,encoding:'utf8'}).trim();
 const commit=()=>{git('add','.');git('commit','-qm','fixture');return git('rev-parse','HEAD')};
 git('init','-q');
 writeFileSync(join(cwd,'one'),'content');
 const a=commit();
 renameSync(join(cwd,'one'),join(cwd,'two words'));
 const b=commit();
 writeFileSync(join(cwd,'untracked'),'x');
 assert.deepEqual(delta(a,b,cwd).paths,['one','two words']);
 assert.deepEqual(delta(a,a,cwd).paths,[]);
 assert.throws(()=>delta(a,'HEAD',cwd));
 assert.throws(()=>delta(a,'0'.repeat(40),cwd));
 const run=(...flags)=>execFileSync(process.execPath,[join(process.cwd(),'bin/kei-github.mjs'),...flags,'delta',a,b],{cwd,encoding:'utf8'});
 const compact=run(),pretty=run('--pretty');
 assert.deepEqual(JSON.parse(compact),JSON.parse(pretty));
 assert.ok(compact.length<pretty.length);
});
test('lean routing preserves mandatory safeguards and separate guides',()=>{
 const read=f=>readFileSync('skills/kei-github/'+f,'utf8');
 const core=read('SKILL.md');
 assert.ok(core.length<5200);
 for(const s of ['conditional ownership','every required check','specific current approval','read full affected sources','stop at missing authorization']) assert.ok(core.toLowerCase().includes(s.toLowerCase()),s);
 for(const [name,marker] of Object.entries({setup:'Hubungkan',tasks:'409/422',review:'head/base',coordination:'Handoff'})){
  const path='references/'+name+'.md';
  assert.ok(core.includes(path)&&read(path).includes(marker),name);
 }
});
