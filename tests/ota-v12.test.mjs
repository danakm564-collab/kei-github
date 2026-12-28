import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {compareVersions,ota,unpackSkill,setOtaPolicy,readOtaPolicy,download,verifyBundle} from '../lib/ota.mjs';
import {operate} from '../lib/install.mjs';
const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url)));
const source=path.resolve('skills/kei-github');
const digest=b=>'sha512-'+createHash('sha512').update(b).digest('base64');
function tar(entries){
  return gzipSync(Buffer.concat([...entries.flatMap(([name,body,type='0'])=>{
    const data=Buffer.from(body),h=Buffer.alloc(512);
    const oct=(offset,len,n)=>h.write(n.toString(8).padStart(len-1,'0')+'\0',offset,len,'ascii');
    h.write(name,0,100,'ascii');oct(100,8,0o644);oct(108,8,0);oct(116,8,0);oct(124,12,data.length);oct(136,12,0);h.fill(32,148,156);
    h.write(type,156);h.write('ustar\0',257);h.write('00',263);
    h.write([...h].reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148,8,'ascii');
    return [h,data,Buffer.alloc((512-data.length%512)%512)];
  }),Buffer.alloc(1024)]));
}
const release=(version,extra=[])=>{
  const candidate={...pkg,version};
  const files=[['package/package.json',JSON.stringify(candidate)],['package/skills/kei-github/SKILL.md','---\nname: kei-github\ndescription: "Fixture"\n---\n# Kei GitHub · '+version+'\n'],['package/skills/kei-github/agents/openai.yaml','interface: {}'],['package/skills/kei-github/assets/icon.svg','<svg/>'],...extra];
  const bytes=tar(files),metadata={...candidate,_npmUser:{name:'danakm'},dist:{integrity:digest(bytes),tarball:'https://registry.npmjs.org/kei-github/-/kei-github-'+version+'.tgz'}};
  return {bytes,metadata,candidate};
};
function fixture(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'kei-ota-test-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  operate({home,action:'install',source,version:'1.1.0-alpha.8'});
  const state=()=>operate({home,action:'doctor'}).installed;
  const call=(action,channel,fetchBytes)=>ota({home,action,channel,pkg,fetchBytes});
  return {home,state,call};
}
const mock=(data,calls=[])=>async url=>{calls.push(url);return url.endsWith('.tgz')?data.bytes:Buffer.from(JSON.stringify(data.metadata))};
test('OTA channel ordering and strict version syntax',()=>{
  assert.equal(compareVersions('1.2.0-alpha.10','1.2.0-alpha.9'),1);
  assert.equal(compareVersions('1.2.0','1.2.0-rc.1'),1);
  assert.equal(compareVersions('1.2.0-beta.1','1.2.0-alpha.99'),1);
  assert.throws(()=>compareVersions('1.2.0-unknown.1','1.2.0'));
});
test('off by default; enable alpha; automatic start verifies package, reads back, and preserves rollback',async t=>{
  const {home,state,call}=fixture(t),data=release('1.2.0-alpha.1'),calls=[];
  assert.equal((await call('start',undefined,()=>assert.fail('network'))).automatic,false);
  assert.equal((await call('status')).policy.enabled,false);
  await call('enable','alpha');
  const checked=await call('check',undefined,mock(data,calls));assert.equal(checked.newer,true);assert.equal(calls.length,1);
  const r=await call('start',undefined,mock(data,calls));assert.equal(r.updated,true);assert.equal(r.bundleVerified,true);assert.equal(r.hostActivation,'unverified');assert.equal(r.hubSync.status,'pending-host-action');assert.equal(r.hubSync.previous,'1.1.0-alpha.8');
  assert.equal(state().version,'1.2.0-alpha.1');assert.equal(calls.length,3);
  const unchanged=await call('start',undefined,mock(data,calls));assert.equal(unchanged.updated,false);assert.equal(unchanged.hubSync,undefined);assert.equal(calls.length,4);
  setOtaPolicy(home,false);
  assert.equal(operate({home,action:'rollback'}).version,'1.1.0-alpha.8');
  assert.equal(readOtaPolicy(home).enabled,false);
});
test('reject wrong channel, publisher, integrity and unsafe archive without replacing install',async t=>{
  const {state,call}=fixture(t),data=release('1.2.0-alpha.1'),before=state();
  await assert.rejects(()=>call('refresh','stable',mock(data)),/channel/);
  const wrongPublisher={...data,metadata:{...data.metadata,_npmUser:{name:'other'}}};
  await assert.rejects(()=>call('refresh','alpha',mock(wrongPublisher)),/identity/);
  await assert.rejects(()=>call('refresh','alpha',mock({...data,bytes:Buffer.from('tampered')})),/integrity/);
  const unsafe=release('1.2.0-alpha.1',[['package/skills/kei-github/../evil','bad']]);
  await assert.rejects(()=>call('refresh','alpha',mock(unsafe)),/Unsafe/);
  const symlink=release('1.2.0-alpha.1',[['package/skills/kei-github/link','','2']]);
  await assert.rejects(()=>call('refresh','alpha',mock(symlink)),/Unsafe/);
  const dup=release('1.2.0-alpha.1',[['package/skills/kei-github/skill.md','duplicate']]);
  await assert.rejects(()=>call('refresh','alpha',mock(dup)),/duplicate/);
  assert.deepEqual(state(),before);
});
test('untrusted or unavailable release never downgrades or hides failure',async t=>{
  const {state,call}=fixture(t),before=state();
  assert.equal((await call('refresh','alpha',mock(release('1.0.0')))).updated,false);
  await assert.rejects(()=>call('refresh','alpha',async()=>{throw Error('offline')}),/offline/);
  assert.deepEqual(state(),before);
});
test('auto consent revoked while downloading prevents installation',async t=>{
  const {home,state,call}=fixture(t),r=release('1.2.0-alpha.1');
  await call('enable','alpha');
  await assert.rejects(()=>call('start',undefined,async url=>{
    if(url.endsWith('.tgz')){setOtaPolicy(home,false);return r.bytes}return Buffer.from(JSON.stringify(r.metadata))
  }),/policy changed/);
  assert.equal(state().version,'1.1.0-alpha.8');
});
test('OTA rejects changed installed bundle during download',async t=>{
  const {home,state,call}=fixture(t),r=release('1.2.0-alpha.1');
  await assert.rejects(()=>call('refresh','alpha',async url=>{
    if(url.endsWith('.tgz')){operate({home,action:'update',source,version:'1.1.0-alpha.9'});return r.bytes}return Buffer.from(JSON.stringify(r.metadata))
  }),/Installation changed/);
  assert.equal(state().version,'1.1.0-alpha.9');
});
test('download rejects untrusted origin and oversized response',async()=>{
  await assert.rejects(()=>download('https://example.invalid/pkg',8,()=>assert.fail('request')),/origin/);
  await assert.rejects(()=>download('https://registry.npmjs.org/kei-github/latest',8,async url=>({
    ok:true,url,redirected:false,headers:new Headers({'content-length':'9'}),body:new ReadableStream()
  })),/limit/);
});
test('valid package contents and integrity must both match',()=>{
  const r=release('1.2.0-alpha.1');
  assert.equal(unpackSkill(r.bytes,r.candidate,r.metadata.dist.integrity).size,3);
  assert.throws(()=>unpackSkill(r.bytes,{...r.candidate,version:'1.2.0-alpha.2'},r.metadata.dist.integrity),/manifest/);
});
test('OIDC update fails closed when audit unavailable; no tar or mutation',async t=>{
  const {home,state}=fixture(t),r=release('1.2.0-alpha.2'),before=state(),calls=[];
  r.metadata._npmUser={name:'GitHub Actions',approver:{name:'danakm'},trustedPublisher:{id:'github'}};
  r.metadata.dist.attestations={url:'https://registry.npmjs.org/-/npm/v1/attestations/kei-github@1.2.0-alpha.2',provenance:{predicateType:'https://slsa.dev/provenance/v1'}};
  await assert.rejects(()=>ota({home,action:'refresh',channel:'alpha',pkg,fetchBytes:mock(r,calls),audit:()=>{throw Error('audit offline')}}),/offline/);
  assert.deepEqual(state(),before);assert.equal(calls.length,1);
});

test('registry verification checks bytes and exact local skill, not just metadata',async t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'kei-bundle-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const r=release('1.2.0-alpha.1'),verified={integrity:r.metadata.dist.integrity};
  for(const [name,data] of unpackSkill(r.bytes,r.candidate,verified.integrity)){
    const target=path.join(home,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data);
  }
  const check=()=>verifyBundle(r.candidate,verified,home,async()=>r.bytes);
  assert.equal((await check()).localBundleMatched,true);
  fs.writeFileSync(path.join(home,'extra.md'),'extra');
  await assert.rejects(check,/does not match/);
  fs.rmSync(path.join(home,'extra.md'));fs.appendFileSync(path.join(home,'SKILL.md'),'tamper');
  await assert.rejects(check,/does not match/);
  await assert.rejects(()=>verifyBundle(r.candidate,verified,undefined,async()=>Buffer.from('tamper')),/integrity/);
});
