import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connection,verifyMetadata,npmInvocation} from '../lib/verify.mjs';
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

test('npm invocation uses Node rather than executing a Windows batch file or shell',()=>{
  const node='C:\\Program Files\\nodejs\\node.exe';
  const cli='C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
  assert.deepEqual(npmInvocation({},'win32',node,p=>p===cli),{command:node,prefix:[cli]});
  assert.throws(()=>npmInvocation({},'win32',node,()=>false),/npm CLI not found/);
  assert.deepEqual(npmInvocation({npm_execpath:cli},'win32',node),{command:node,prefix:[cli]});
  assert.deepEqual(npmInvocation({},'linux','/usr/bin/node'),{command:'npm',prefix:[]});
});
