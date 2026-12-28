import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connection,verifyMetadata} from '../lib/verify.mjs';
import {readFileSync} from 'node:fs';
const pkg={...JSON.parse(readFileSync(new URL('../package.json',import.meta.url))),version:'1.2.0-alpha.1'};
const entry={...pkg,_npmUser:'danakm <test@example.invalid>',dist:{
  integrity:'sha512-'+'a'.repeat(86)+'==',
  tarball:'https://registry.npmjs.org/kei-github/-/kei-github-'+pkg.version+'.tgz'}};
test('require publisher, origin, version and integrity',()=>{
  assert.equal(verifyMetadata(pkg,entry).metadataVerified,true);
  for(const change of [{_npmUser:'other'},{repository:{}},{version:'0.0.0'},{dist:{}},{name:'other'}])
    assert.throws(()=>verifyMetadata(pkg,{...entry,...change}),/mismatch/);
});
test('local GitHub identity never authenticates ChatGPT',()=>{
  assert.equal(connection(()=>'test-user').githubCLI,'verified');
  assert.equal(connection(()=>'test-user').chatgpt,'unverified');
  assert.equal(connection(()=>{throw Error('offline')}).githubCLI,'unverified');
});
