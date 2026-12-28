import {execFileSync} from 'node:child_process';
import {X509Certificate} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const registry = 'https://registry.npmjs.org/';
const source = 'https://github.com/danakm564-collab/kei-github';
const repository = 'git+'+source+'.git';
const publisher = 'danakm', workflow='.github/workflows/publish-npm.yml';
const ref='refs/heads/main', slsa='https://slsa.dev/provenance/v1';
const publish='https://github.com/npm/attestation/tree/main/specs/publish/v0.1';
const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/;
const attestUrl=v=>registry+'-/npm/v1/attestations/kei-github@'+v;
const legacy=v=>{const m=versionPattern.exec(v);return m&&(Number(m[1])<1||m[1]==='1'&&(Number(m[2])<2||m[2]==='2'&&m[3]==='0'&&m[4]==='alpha'&&Number(m[5])<=1))};
const stop=()=>{throw Error('npm identity mismatch. Installation stopped.')};
const provenanceError=()=>{throw Error('Trusted Publishing provenance mismatch. Installation stopped.')};

// Check the registry identity BEFORE accepting any package or audit statement.
// From alpha.2 on, require the staged OIDC publisher and maintainer approval;
// the legacy account is accepted only for releases predating this policy.
export function verifyMetadata(pkg,data) {
  const user=typeof data?._npmUser==='string'?data._npmUser.split(' ')[0]:data?._npmUser?.name;
  if(pkg.name!=='kei-github'||!versionPattern.test(pkg.version)||data?.name!==pkg.name||data.version!==pkg.version||
      data.repository?.url!==repository||pkg.repository?.url!==repository||
      !/^sha512-[A-Za-z0-9+/]{86}==$/.test(data.dist?.integrity??'')||
      data.dist?.tarball!==registry+'kei-github/-/kei-github-'+pkg.version+'.tgz')stop();
  const base={registry,publisher,repository,version:pkg.version,integrity:data.dist.integrity};
  if(legacy(pkg.version)&&user===publisher)return {...base,metadataVerified:true,provenanceVerified:false};
  const u=data._npmUser;
  if(user!=='GitHub Actions'||u?.approver?.name!==publisher||u.trustedPublisher?.id!=='github'||
      data.dist.attestations?.url!==attestUrl(pkg.version)||data.dist.attestations?.provenance?.predicateType!==slsa)stop();
  return {...base,metadataVerified:false,provenanceRequired:true};
}

// Only consume the attestation bundles returned by a SUCCESSFUL npm signature
// audit. No separate fetch of unverified statements; pin the signed subject,
// GitHub workflow certificate identity, source ref, repo IDs and commit.
export function verifyAudit(pkg,metadata,result){
  if(!Array.isArray(result?.invalid)||result.invalid.length||!Array.isArray(result?.missing)||result.missing.length||
      !Array.isArray(result?.verified)||result.verified.length!==1)provenanceError();
  const rec=result.verified[0];
  if(rec.name!==pkg.name||rec.version!==pkg.version||rec.registry!==registry||rec.location!=='node_modules/kei-github'||
      rec.attestations?.url!==attestUrl(pkg.version)||!Array.isArray(rec.attestationBundles)||rec.attestationBundles.length!==2)provenanceError();
  const sha=Buffer.from(metadata.integrity.slice(7),'base64').toString('hex');
  let commit;
  const seen=new Set();
  for(const {predicateType,bundle} of rec.attestationBundles){
    if(seen.has(predicateType)||![slsa,publish].includes(predicateType))provenanceError();
    seen.add(predicateType);
    try{
      const envelope=bundle.dsseEnvelope;
      if(envelope.payloadType!=='application/vnd.in-toto+json'||envelope.signatures.length!==1)provenanceError();
      const statement=JSON.parse(Buffer.from(envelope.payload,'base64').toString('utf8')),p=statement.predicate;
      if(statement.predicateType!==predicateType||statement.subject?.length!==1||
          statement.subject[0].name!=='pkg:npm/kei-github@'+pkg.version||statement.subject[0].digest?.sha512!==sha)provenanceError();
      if(predicateType===publish){
        if(statement._type!=='https://in-toto.io/Statement/v0.1'||!envelope.signatures[0].keyid||
            !bundle.verificationMaterial.publicKey||p.name!==pkg.name||p.version!==pkg.version||p.registry!==registry.slice(0,-1))provenanceError();
        continue;
      }
      const cert=bundle.verificationMaterial.certificate?.rawBytes??bundle.verificationMaterial.x509CertificateChain?.certificates?.[0]?.rawBytes;
      if(envelope.signatures[0].keyid||new X509Certificate(Buffer.from(cert,'base64')).subjectAltName!=='URI:'+source+'/'+workflow+'@'+ref)provenanceError();
      const b=p.buildDefinition,w=b.externalParameters.workflow,g=b.internalParameters.github,d=b.resolvedDependencies;
      if(statement._type!=='https://in-toto.io/Statement/v1'||b.buildType!=='https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1'||
          w.repository!==source||w.path!==workflow||w.ref!==ref||g.event_name!=='workflow_dispatch'||
          g.repository_id!=='1509859772'||g.repository_owner_id!=='264358659'||
          p.runDetails?.builder?.id!=='https://github.com/actions/runner/github-hosted'||d.length!==1||
          d[0].uri!=='git+'+source+'@'+ref||!/^([a-f0-9]{40})$/.test(d[0].digest.gitCommit))provenanceError();
      commit=d[0].digest.gitCommit;
    }catch{provenanceError()}
  }
  if(!commit||seen.size!==2)provenanceError();
  return {...metadata,metadataVerified:true,provenanceVerified:true,sourceCommit:commit};
}

// npm.cmd is a batch wrapper on Windows: invoke npm-cli.js with Node, not a shell.
export function npmInvocation(env=process.env,platform=process.platform,node=process.execPath,exists=fs.existsSync){
  if(env.npm_execpath&&/\.(?:c?js|mjs)$/i.test(env.npm_execpath))return {command:node,prefix:[env.npm_execpath]};
  if(platform!=='win32')return {command:'npm',prefix:[]};
  const folders=[path.win32.dirname(node),...(env.Path??env.PATH??'').split(';').filter(Boolean)];
  const cli=folders.map(p=>path.win32.join(p,'node_modules','npm','bin','npm-cli.js')).find(exists);
  if(!cli)throw Error('npm CLI not found. Install a supported Node.js and npm.');
  return {command:node,prefix:[cli]};
}
export function npmCall(args,options={}){
  const invocation=npmInvocation();
  return execFileSync(invocation.command,[...invocation.prefix,...args],
    {encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','ignore'],...options});
}

// npm audit signs/verifies registry metadata, not installed file contents.
// A temporary manifest-only dependency lets npm audit the exact version with
// no package downloads, scripts, dependency resolution or executable payloads.
export function auditPackage(pkg,run=npmCall){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kei-provenance-'));
  try{
    const userConfig=path.join(dir,'user.npmrc'),globalConfig=path.join(dir,'global.npmrc');
    for(const config of [userConfig,globalConfig])fs.writeFileSync(config,'',{mode:0o600});
    const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^npm_config_/i.test(k)));
    const opts={cwd:dir,env};
    const v=run(['--version'],opts).trim().split('.').map(Number);
    if(v.length!==3||v.some(n=>!Number.isSafeInteger(n))||v[0]<11||v[0]===11&&(v[1]<21||v[1]===21&&v[2]<3))throw Error('Update npm to >=11.21.3 for verified OTA.');
    fs.writeFileSync(path.join(dir,'package.json'),JSON.stringify({name:'kei-audit',version:'0.0.0',private:true,dependencies:{'kei-github':pkg.version}}));
    const dependency=path.join(dir,'node_modules','kei-github');
    fs.mkdirSync(dependency,{recursive:true});
    fs.writeFileSync(path.join(dependency,'package.json'),JSON.stringify({name:pkg.name,version:pkg.version}));
    return JSON.parse(run(['audit','signatures','--json','--include-attestations','--ignore-scripts','--registry='+registry,
      '--userconfig='+userConfig,'--globalconfig='+globalConfig,'--strict-ssl=true','--prefer-online','--fetch-retries=0','--no-progress'],opts));
  }catch(e){if(e.message==='Update npm to >=11.21.3 for verified OTA.')throw e;throw Error('Cannot verify npm signatures and provenance; installation stopped. Check npm/network.')}
  finally{fs.rmSync(dir,{recursive:true,force:true})}
}
export function verifyRelease(pkg,data,audit=auditPackage){
  const metadata=verifyMetadata(pkg,data);
  return metadata.provenanceRequired?verifyAudit(pkg,metadata,audit(pkg)):metadata;
}
export function verifyRegistry(pkg) {
  if(pkg.name!=='kei-github'||!versionPattern.test(pkg.version)||pkg.repository?.url!==repository)stop();
  const args=['view','kei-github@'+pkg.version,'--json','--registry='+registry,'--prefer-online','--fetch-retries=0','--strict-ssl=true'];
  let data;
  try{data=JSON.parse(npmCall(args));}
  catch{throw Error('Cannot verify npm registry metadata. Check network and npm access.')}
  return verifyRelease(pkg,data);
}
export function connection(run=execFileSync) {
  const status={chatgpt:'unverified', githubCLI:'unverified',
    next:'ChatGPT: cek koneksi GitHub melalui profil. Jika belum terhubung, gunakan Hubungkan di halaman GitHub, lalu verifikasi ulang.',
    github:'https://chatgpt.com/plugins/plugin_connector_1p_1a69035c238881919c4190932b2df699'};
  try {
    const login=run('gh',['api','--hostname','github.com','--method','GET','user','--jq','.login'],
      {timeout:10000,stdio:['ignore','pipe','ignore'],encoding:'utf8',env:{...process.env,GH_PROMPT_DISABLED:'1'}}).trim();
    if (/^[a-zA-Z0-9-]+$/.test(login)) Object.assign(status,{githubCLI:'verified',login});
  } catch(e) { if(e.code==='ENOENT') status.githubCLI='unavailable'; }
  return status;
}
