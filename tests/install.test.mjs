import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { operate } from '../lib/install.mjs';
const source= new URL('../skills/kei-github',import.meta.url);
function fixture(t) {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'kei-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const home=path.join(root,'home');fs.mkdirSync(home);
 const v1=path.join(root,'v1'),v2=path.join(root,'v2');
 fs.cpSync(source,v1,{recursive:true});fs.cpSync(source,v2,{recursive:true});
 fs.appendFileSync(path.join(v2,'SKILL.md'),'\nVersion two fixture.\n');
 const command=(action,version='1.0.0',src=v1)=>operate({home,action,version,source:src});
 const target=path.join(home,'.agents/skills/kei-github');
 return {command,target,home,v2};
}
test('clean install, identical update, new version, rollback and uninstall',t=>{
 const {command,target,v2}=fixture(t);
 assert.equal(command('doctor').installed,null);
 assert.equal(command('install').version,'1.0.0');
 assert.equal(command('update').unchanged,true);
 assert.equal(command('update','1.1.0',v2).version,'1.1.0');
 assert.equal(command('doctor').rollback.version,'1.0.0');
 assert.equal(command('rollback').version,'1.0.0');
 assert.equal(command('rollback').version,'1.1.0');
 assert.equal(command('uninstall').uninstalled,'1.1.0');assert.equal(fs.existsSync(target),false);
});
test('unmanaged skill is not overwritten',t=>{
 const {command,target}=fixture(t);
 fs.mkdirSync(target,{recursive:true});fs.writeFileSync(path.join(target,'SKILL.md'),'custom');
 assert.throws(()=>command('install'));
 assert.throws(()=>command('update'));
 assert.equal(fs.readFileSync(path.join(target,'SKILL.md'),'utf8'),'custom');
});
test('modified installed skill is not overwritten or uninstalled',t=>{
 const {command,target,v2}=fixture(t);command('install');
 fs.appendFileSync(path.join(target,'SKILL.md'),'local edit');
 assert.throws(()=>command('update','1.1.0',v2),/modified/);
 assert.throws(()=>command('uninstall'),/modified/);
});
test('same version with altered contents rejected',t=>{
 const {command,v2}=fixture(t);command('install');
 assert.throws(()=>command('update','1.0.0',v2),/different contents/);
});
test('invalid source leaves working installation unchanged',t=>{
 const {command,v2}=fixture(t);command('install');
 fs.writeFileSync(path.join(v2,'SKILL.md'),'bad');
 assert.throws(()=>command('update','1.1.0',v2));
 assert.equal(command('doctor').installed.version,'1.0.0');
});
test('symlink destination is rejected',t=>{
 const {command,home,v2}=fixture(t);
 fs.mkdirSync(path.join(home,'.agents'));
 try { fs.symlinkSync(v2,path.join(home,'.agents/skills'),'junction'); } catch(e){ if(e.code==='EPERM') return t.skip('symlink unavailable'); throw e; }
 assert.throws(()=>command('install'),/Unsafe directory/);
});
test('installer lock prevents concurrent changes',t=>{
 const {command,home}=fixture(t);command('install');
 fs.mkdirSync(path.join(home,'.agents/kei-github-manager/lock'));
 assert.throws(()=>command('update'),/active/);
});
test('repeat installation checks local edits and preserves files',t=>{
 const {command,target}=fixture(t);
 command('install');
 assert.equal(command('install').unchanged,true);
 fs.appendFileSync(path.join(target,'SKILL.md'),'local edits');
 assert.throws(()=>command('install'),/modified/);
});
