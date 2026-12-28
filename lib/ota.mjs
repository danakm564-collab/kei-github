import fs from 'node:fs';
import path from 'node:path';
import {tmpdir,homedir} from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {operate} from './install.mjs';
import {verifyRelease} from './verify.mjs';
import {versionCheckpoint} from './update-notice.mjs';

const registry='https://registry.npmjs.org/', tags={stable:'latest',beta:'beta',alpha:'alpha'};
const policyName='ota-policy.json', maxPackage=8*1024*1024, maxExpanded=32*1024*1024;
const fail=m=>{throw Error(m)};
const parseVersion=v=>{
  const m=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/.exec(v??'');
  if(!m||[m[1],m[2],m[3],m[5]??'0'].some(s=>!Number.isSafeInteger(Number(s)))) fail('Unsupported release version');
  return [Number(m[1]),Number(m[2]),Number(m[3]),{alpha:0,beta:1,rc:2}[m[4]]??3,Number(m[5]??0)];
};
export function compareVersions(a,b){
  const x=parseVersion(a),y=parseVersion(b);
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]>y[i]?1:-1;
  return 0;
}
function channelOK(channel){if(!Object.hasOwn(tags,channel))fail('Use stable, beta or alpha');return channel}
function accepts(channel,version){
  const rank=parseVersion(version)[3];
  return rank>=({stable:3,beta:1,alpha:0}[channelOK(channel)]);
}
const stateDir=home=>path.resolve(home,'.agents','kei-github-manager');
const stat=p=>{try{return fs.lstatSync(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
function policyPath(home){for(const p of [path.resolve(home,'.agents'),stateDir(home)]){
  const s=stat(p);if(s&&(!s.isDirectory()||s.isSymbolicLink()))fail('Unsafe OTA state directory');
}return path.join(stateDir(home),policyName)}
export function readOtaPolicy(home=homedir()){
  const file=policyPath(home),s=stat(file);
  if(!s)return {enabled:false,channel:'stable'};
  if(!s.isFile()||s.isSymbolicLink()||s.size>1024)fail('Unsafe OTA policy');
  const d=JSON.parse(fs.readFileSync(file,'utf8'));
  if(d?.schema!==1||typeof d.enabled!=='boolean'||Object.keys(d).length!==3)fail('Invalid OTA policy');
  return {enabled:d.enabled,channel:channelOK(d.channel)};
}
export function setOtaPolicy(home,enabled,channel){
  if(!operate({home,action:'doctor'}).installed)fail('Managed standalone installation required; use host-managed sync for plugins');
  const file=policyPath(home),temp=file+'.'+randomUUID(),lock=path.join(stateDir(home),'lock');
  try{fs.mkdirSync(lock)}catch(e){if(e.code==='EEXIST')fail('Installer or policy update active; inspect before retrying');throw e}
  try{
    const installed=operate({home,action:'doctor'}).installed;
    if(!installed)fail('Managed standalone installation no longer present');
    const old=readOtaPolicy(home),next={schema:1,enabled,channel:channelOK(channel??old.channel)};
    fs.writeFileSync(temp,JSON.stringify(next)+'\n',{mode:0o600,flag:'wx'});
    fs.renameSync(temp,file);
    return {scope:'local-user',...next,installed:installed.version};
  }finally{fs.rmSync(temp,{force:true});fs.rmdirSync(lock)}
}
export async function download(url,limit,fetcher=fetch){
  if(!url.startsWith(registry))fail('Unexpected registry origin');
  const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:'*/*'}});
  if(!response.ok||response.redirected||response.url!==url||!response.body)fail('Registry response not verified');
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))fail('Registry response exceeds limit');
  const chunks=[];let size=0;
  const reader=response.body.getReader();
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
    if(size>limit){await reader.cancel();fail('Registry response exceeds limit')}chunks.push(Buffer.from(value));}}
  finally{reader.releaseLock()}
  return Buffer.concat(chunks,size);
}
const utf8=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const field=b=>utf8(b.subarray(0,b.indexOf(0)>=0?b.indexOf(0):b.length));
const octal=b=>{const s=field(b).trim();if(!/^[0-7]+$/.test(s))fail('Invalid tar number');const n=parseInt(s,8);if(!Number.isSafeInteger(n))fail('Invalid tar size');return n};
const safePath=p=>p.length<=512&&p.startsWith('package/')&&p.split('/').every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&!['.','..'].includes(x)&&!x.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x));
// Only regular files and directories, no PAX, links, special files or external tar invocation.
export function unpackSkill(bytes,pkg,integrity){
  if(bytes.length>maxPackage||'sha512-'+createHash('sha512').update(bytes).digest('base64')!==integrity)fail('Package integrity mismatch');
  const raw=gunzipSync(bytes,{maxOutputLength:maxExpanded}),files=new Map(),seen=new Set();
  let offset=0,ended=false,manifest=null;
  while(offset+512<=raw.length){
    const h=raw.subarray(offset,offset+512);offset+=512;
    if(h.every(n=>n===0)){
      if(raw.length-offset<512||!raw.subarray(offset).every(n=>n===0))fail('Invalid tar terminator');
      ended=true;break;
    }
    if(!field(h.subarray(257,263)).startsWith('ustar'))fail('Unsupported tar format');
    const checksum=[...h].reduce((sum,n,i)=>sum+(i>=148&&i<156?32:n),0);
    if(checksum!==octal(h.subarray(148,156)))fail('Tar header checksum mismatch');
    const type=h[156],prefix=field(h.subarray(345,500)),name=field(h.subarray(0,100));
    const p=(prefix?prefix+'/':'')+name.replace(/\/$/,'');
    const size=octal(h.subarray(124,136)),end=offset+Math.ceil(size/512)*512;
    if(!safePath(p)||seen.has(p.toLowerCase())||end>raw.length||![0,48,53].includes(type)||type===53&&size)fail('Unsafe or duplicate package entry');
    seen.add(p.toLowerCase());if(seen.size>2048)fail('Too many package entries');
    const data=raw.subarray(offset,offset+size);offset=end;
    if(type===53)continue;
    if(p==='package/package.json'){manifest=JSON.parse(utf8(data));continue}
    const root='package/skills/kei-github/';
    if(!p.startsWith(root))continue;
    const rel=p.slice(root.length);
    if(rel==='.kei-install.json'||size>1024*1024)fail('Invalid skill bundle entry');
    files.set(rel,Buffer.from(data));
  }
  if(!ended||manifest?.name!==pkg.name||manifest?.version!==pkg.version||manifest?.repository?.url!==pkg.repository.url)fail('Packaged manifest mismatch');
  const skill=utf8(files.get('SKILL.md')??Buffer.alloc(0));
  if(!/^---\r?\nname: kei-github\r?\n/.test(skill)||!skill.split(/\r?\n/).includes('# Kei GitHub · '+pkg.version))fail('Skill version mismatch');
  for(const name of ['agents/openai.yaml','assets/icon.svg',...Array.from(skill.matchAll(/\]\((references\/[^\s)]+)\)/g),m=>m[1])])if(!files.has(name))fail('Incomplete skill bundle');
  if(!files.size)fail('Missing skill bundle');
  return files;
}
// The registry's verified SHA-512 binds the compressed artifact. For an
// executable installed through npm, also ensure its bundled skill is exactly
// the skill in that artifact (including no extra files or symlinks).
export async function verifyBundle(pkg,verified,source,fetchBytes=download){
  const tar=await fetchBytes(registry+'kei-github/-/kei-github-'+pkg.version+'.tgz',maxPackage);
  const files=unpackSkill(tar,pkg,verified.integrity);
  if(source){
    const visit=(dir,prefix='')=>{
      const st=fs.lstatSync(dir);
      if(!st.isDirectory()||st.isSymbolicLink())fail('Unsafe local skill bundle');
      for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
        const name=prefix+entry.name,file=path.join(dir,entry.name);
        if(entry.isDirectory())visit(file,name+'/');
        else if(!entry.isFile()||entry.isSymbolicLink()||!files.has(name)||!fs.readFileSync(file).equals(files.get(name)))fail('Local skill does not match verified npm artifact');
        else files.delete(name);
      }
    };
    visit(source);
    if(files.size)fail('Incomplete local skill bundle');
  }
  return {...verified,bundleVerified:true,localBundleMatched:source?true:null};
}
export async function ota({home=homedir(),action,channel,pkg,fetchBytes=download,audit}){
  const current=operate({home,action:'doctor'}).installed,policy=readOtaPolicy(home);
  if(action==='status')return {scope:'local-user',installed:current?.version??null,policy,hostActivation:'unverified',chatgpt:'host-managed',automaticTrigger:'kei-github start'};
  if(action==='enable'||action==='disable')return setOtaPolicy(home,action==='enable',channel);
  if(!['check','refresh','start'].includes(action))fail('Use ota status|enable CHANNEL|disable|check [CHANNEL]|refresh [CHANNEL]');
  if(action==='start'&&!policy.enabled)return {automatic:false,installed:current?.version??null};
  if(!current)fail('Managed standalone skill not installed');
  const selected=channelOK(channel??policy.channel);
  const raw=await fetchBytes(registry+'kei-github/'+tags[selected],1024*1024);
  const data=JSON.parse(utf8(raw));
  if(!accepts(selected,data.version))fail('Registry release does not match selected channel');
  const candidate={...pkg,version:data.version};
  const verified=verifyRelease(candidate,data,audit);
  const comparison=compareVersions(candidate.version,current.version);
  const info={channel:selected,installed:current.version,available:candidate.version,newer:comparison>0,metadataVerified:true,provenanceVerified:verified.provenanceVerified,sourceCommit:verified.sourceCommit??null,hostActivation:'unverified'};
  if(!info.newer||action==='check')return {...info,updated:false};
  const tar=await fetchBytes(data.dist.tarball,maxPackage);
  const files=unpackSkill(tar,candidate,verified.integrity);
  const temp=fs.mkdtempSync(path.join(tmpdir(),'kei-ota-'));
  try{
    for(const [name,data] of files){const file=path.join(temp,name);fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});fs.writeFileSync(file,data,{flag:'wx',mode:0o600})}
    const result=operate({home,action:'update',source:temp,version:candidate.version,expected:{version:current.version,digest:current.digest},guard:()=>{if(action==='start'){const live=readOtaPolicy(home);if(!live.enabled||live.channel!==policy.channel)fail('OTA policy changed; stop automatic update')}}});
    const readback=operate({home,action:'doctor'}).installed;
    if(readback?.version!==candidate.version||readback.digest!==result.digest)fail('Installed version not confirmed; inspect doctor');
    return {...info,previous:current.version,installed:readback.version,digest:readback.digest,updated:true,bundleVerified:true,...versionCheckpoint(current.version,readback.version)};
  }finally{fs.rmSync(temp,{recursive:true,force:true})}
}
