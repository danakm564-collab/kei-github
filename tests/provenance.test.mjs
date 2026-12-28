import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {verifyMetadata,verifyRelease,auditPackage} from '../lib/verify.mjs';
const pkg=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url)));
const registry='https://registry.npmjs.org/',repo='https://github.com/danakm564-collab/kei-github',ref='refs/heads/main',workflow='.github/workflows/publish-npm.yml';
const slsa='https://slsa.dev/provenance/v1',publish='https://github.com/npm/attestation/tree/main/specs/publish/v0.1';
const integrity='sha512-'+Buffer.alloc(64,7).toString('base64'),url=registry+'-/npm/v1/attestations/kei-github@'+pkg.version;
const cert=fs.readFileSync(new URL('./fixtures/provenance-cert.b64',import.meta.url),'utf8').trim();
const data={...pkg,_npmUser:{name:'GitHub Actions',approver:{name:'danakm'},trustedPublisher:{id:'github'}},dist:{integrity,tarball:registry+'kei-github/-/kei-github-'+pkg.version+'.tgz',attestations:{url,provenance:{predicateType:slsa}}}};
const commit='a'.repeat(40);
const statement=(kind)=>({_type:'https://in-toto.io/Statement/'+(kind===slsa?'v1':'v0.1'),predicateType:kind,subject:[{name:'pkg:npm/kei-github@'+pkg.version,digest:{sha512:Buffer.alloc(64,7).toString('hex')}}],predicate:kind===slsa?{
  buildDefinition:{buildType:'https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1',externalParameters:{workflow:{repository:repo,ref,path:workflow}},internalParameters:{github:{event_name:'workflow_dispatch',repository_id:'1509859772',repository_owner_id:'264358659'}},resolvedDependencies:[{uri:'git+'+repo+'@'+ref,digest:{gitCommit:commit}}]},
  runDetails:{builder:{id:'https://github.com/actions/runner/github-hosted'}}}:{name:pkg.name,version:pkg.version,registry:registry.slice(0,-1)}});
const bundle=(kind,mutate=()=>{})=>{const s=statement(kind);mutate(s);return {predicateType:kind,bundle:{dsseEnvelope:{payloadType:'application/vnd.in-toto+json',payload:Buffer.from(JSON.stringify(s)).toString('base64'),signatures:[{keyid:kind===slsa?'':'test-key'}]},verificationMaterial:kind===slsa?{certificate:{rawBytes:cert}}:{publicKey:{hint:'test-key'}}}}};
const report=(mutate)=>({invalid:[],missing:[],verified:[{name:pkg.name,version:pkg.version,registry,location:'node_modules/kei-github',attestations:{url},attestationBundles:[bundle(publish),bundle(slsa,mutate)]}]});
test('OIDC metadata alone never authenticates new release; successful audit pins exact subject and workflow',()=>{
  assert.equal(verifyMetadata(pkg,data).metadataVerified,false);
  assert.equal(verifyRelease(pkg,data,()=>report()).sourceCommit,commit);
  for(const u of [{name:'danakm'},{name:'GitHub Actions',approver:{name:'other'},trustedPublisher:{id:'github'}},{name:'GitHub Actions',approver:{name:'danakm'},trustedPublisher:{id:'gitlab'}}]){
    assert.throws(()=>verifyRelease(pkg,{...data,_npmUser:u},()=>assert.fail('unexpected audit')),/identity/);
  }
  assert.throws(()=>verifyRelease(pkg,{...data,dist:{...data.dist,attestations:{url:'https://other.invalid/'}}},()=>assert.fail()),/identity/);
});
test('reject absent audit or mismatched signature, provenance subject, repo, workflow, event, commit or source',()=>{
  const check=r=>assert.throws(()=>verifyRelease(pkg,data,()=>r),/provenance mismatch/);
  for(const r of [{}, {invalid:[],missing:[],verified:[]},{...report(),invalid:[{}]}, {...report(),missing:[{}]}])check(r);
  for(const change of [
    s=>s.subject[0].digest.sha512='a'.repeat(128),s=>s.subject[0].name='pkg:npm/other@'+pkg.version,
    s=>s.predicate.buildDefinition.externalParameters.workflow.repository='https://github.com/other/repo',
    s=>s.predicate.buildDefinition.externalParameters.workflow.path='.github/workflows/other.yml',
    s=>s.predicate.buildDefinition.externalParameters.workflow.ref='refs/heads/evil',
    s=>s.predicate.buildDefinition.internalParameters.github.repository_id='1',
    s=>s.predicate.buildDefinition.internalParameters.github.repository_owner_id='1',
    s=>s.predicate.buildDefinition.internalParameters.github.event_name='pull_request',
    s=>s.predicate.buildDefinition.resolvedDependencies[0].digest.gitCommit='short',
    s=>s.predicate.runDetails.builder.id='untrusted'
  ])check(report(change));
  const bad=report();bad.verified[0].attestationBundles[1].bundle.verificationMaterial.certificate.rawBytes='broken';check(bad);
  const duplicate=report();duplicate.verified[0].attestationBundles[0]=duplicate.verified[0].attestationBundles[1];check(duplicate);
  const wrong=report();wrong.verified[0].attestationBundles[0]=bundle(publish,s=>s.predicate.registry='https://other.example');check(wrong);
  assert.throws(()=>verifyRelease(pkg,data,()=>{throw Error('offline')}),/offline/);
});
test('audit uses a temporary exact manifest only, cleans up, and never downloads or executes candidates',()=>{
  let dir, count=0;
  assert.deepEqual(auditPackage(pkg,(args,opts)=>{
    dir=opts.cwd;count++;
    if(args[0]==='--version')return '11.21.3\n';
    assert.deepEqual(args.slice(0,5),['audit','signatures','--json','--include-attestations','--ignore-scripts']);
    assert.ok(args.includes('--registry='+registry));
    const [user,global]=['userconfig','globalconfig'].map(key=>args.find(a=>a.startsWith('--'+key+'=')).split('=').slice(1).join('='));
    assert.notEqual(user,global);
    for(const file of [user,global])assert.equal(fs.readFileSync(file,'utf8'),'');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'node_modules','kei-github','package.json'))),{name:pkg.name,version:pkg.version});
    assert.deepEqual(fs.readdirSync(path.join(dir,'node_modules','kei-github')),['package.json']);
    return JSON.stringify(report());
  }),report());
  assert.equal(count,2);assert.equal(fs.existsSync(dir),false);
  assert.throws(()=>auditPackage(pkg,()=> '11.21.2'),/Update npm/);
});

test('alpha.1 installed skill migrates to stable candidate from actual packed source, preserves opt-in, and rolls back',async t=>{
  const {ota,readOtaPolicy}=await import('../lib/ota.mjs'),{operate}=await import('../lib/install.mjs');
  const {createHash}=await import('node:crypto'),{tmpdir}=await import('node:os');
  const dir=fs.mkdtempSync(path.join(tmpdir(),'kei-alpha2-migration-')),home=path.join(dir,'home');
  fs.mkdirSync(home);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const source=path.resolve('skills/kei-github'),old=path.join(dir,'old');
  fs.cpSync(source,old,{recursive:true});
  const s=path.join(old,'SKILL.md');fs.writeFileSync(s,fs.readFileSync(s,'utf8').replace(pkg.version,'1.2.0-alpha.1'));
  operate({home,action:'install',source:old,version:'1.2.0-alpha.1'});
  await ota({home,pkg,action:'enable',channel:'alpha'});
  const {npmCall}=await import('../lib/verify.mjs');
  const result=JSON.parse(npmCall(['pack','--ignore-scripts','--json','--pack-destination',dir]));
  const tar=fs.readFileSync(path.join(dir,result[0].filename)),hash=createHash('sha512').update(tar).digest();
  const candidate={...data,dist:{...data.dist,integrity:'sha512-'+hash.toString('base64')}};
  const audit=()=>{const r=report(s=>s.subject[0].digest.sha512=hash.toString('hex'));r.verified[0].attestationBundles[0]=bundle(publish,s=>s.subject[0].digest.sha512=hash.toString('hex'));return r};
  const fetchBytes=async url=>url.endsWith('.tgz')?tar:Buffer.from(JSON.stringify(candidate));
  const updated=await ota({home,pkg,action:'start',fetchBytes,audit});
  assert.equal(updated.previous,'1.2.0-alpha.1');assert.equal(updated.installed,pkg.version);assert.equal(updated.provenanceVerified,true);
  assert.equal(updated.bundleVerified,true);assert.equal(updated.sourceCommit,commit);
  assert.equal(readOtaPolicy(home).enabled,true);assert.equal(readOtaPolicy(home).channel,'alpha');
  assert.equal(operate({home,action:'rollback'}).version,'1.2.0-alpha.1');
});
