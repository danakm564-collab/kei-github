import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {versionCheckpoint} from '../lib/update-notice.mjs';
import {operate} from '../lib/install.mjs';
import {readOtaPolicy} from '../lib/ota.mjs';
const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url)));
const source=path.resolve('skills/kei-github'),cli=path.resolve('bin/kei-github.mjs');

function fixture(t) {
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'kei-update-flow-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const env={...process.env,HOME:home,USERPROFILE:home,npm_command:'',GH_CONFIG_DIR:path.join(home,'gh')};
  delete env.GH_TOKEN; delete env.GITHUB_TOKEN; delete env.GH_ENTERPRISE_TOKEN;
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{env,encoding:'utf8',timeout:30000});
  const ok=(...args)=>{
    const r=run(...args);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);
  };
  return {home,run,ok};
}
test('initial install stays opt-out; invalid flag refuses before installing; one explicit flag enables OTA',t=>{
  const {home,run,ok}=fixture(t);
  assert.notEqual(run('install','--auto-update=other').status,0);
  assert.equal(operate({home,action:'doctor'}).installed,null);
  assert.notEqual(run('install','--auto-update=stable','unexpected').status,0);
  assert.equal(operate({home,action:'doctor'}).installed,null);
  assert.equal(ok('install').version,pkg.version);
  assert.equal(readOtaPolicy(home).enabled,false);
  assert.equal(ok('install','--auto-update=stable').otaPolicy.enabled,true);
  assert.deepEqual(readOtaPolicy(home),{enabled:true,channel:'stable'});
  assert.equal(ok('update').hubSync,undefined);
  assert.deepEqual(readOtaPolicy(home),{enabled:true,channel:'stable'});
});
test('version change requests optional hub sync, rollback disables OTA; no duplicate receipt on unchanged version',t=>{
  const {home,ok}=fixture(t);
  operate({home,action:'install',source,version:'1.1.0-alpha.8'});
  const update=ok('update','--auto-update=alpha');
  assert.deepEqual(update.hubSync,versionCheckpoint('1.1.0-alpha.8',pkg.version).hubSync);
  assert.equal(update.hubSync.status,'pending-host-action');
  assert.equal(readOtaPolicy(home).channel,'alpha');
  assert.equal(ok('update').hubSync,undefined);
  assert.deepEqual(ok('rollback').hubSync,versionCheckpoint(pkg.version,'1.1.0-alpha.8').hubSync);
  assert.equal(readOtaPolicy(home).enabled,false);
});
test('receipt distinguishes actual changes from initial install or version not confirmed',()=>{
  for(const [a,b] of [[null,'2'],['1','1'],['1',undefined],['','2']]) assert.deepEqual(versionCheckpoint(a,b),{});
});
