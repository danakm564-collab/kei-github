import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readSync} from 'node:fs';
import {selectContext,budgetContext,snapshotContext,deltaContext} from './context-engine.mjs';

const fail=m=>{throw Error(m)};
const shaRE=/^[a-f0-9]{40}$/;
const repoOK=v=>typeof v==='string'&&/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(v)&&!['.','..'].includes(v.split('/')[1]);
const pathOK=p=>typeof p==='string'&&p.length>0&&p.length<=512&&!/[\\:\x00-\x1f\x7f]/.test(p)&&p.split('/').every(x=>x&&!['.','..','.git','*'].includes(x.toLowerCase()));
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const positive=v=>Number.isSafeInteger(v)&&v>0;
const text=(v,max=32768)=>typeof v==='string'&&v.length>0&&v.length<=max&&!v.includes('\0');
const list=(v,p)=>Array.isArray(v)&&v.length<=1024&&v.every(p);
const canonical=v=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hash=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const keys={repo:'R',task:'T',issue:'I',status:'S',source:'SRC',session:'SID',branch:'B',base:'BS',head:'H',scope:'SC',dependencies:'D',gate:'G',approvals:'A',evidence:'E',tests:'CI',pr:'PR',blockers:'BLK',next:'NEXT',notes:'N',summary:'SUM',role:'ROLE',time:'TS',claim:'CL',integration:'INT',release:'REL'};
const statusCodes={todo:'TODO',active:'ACT',blocked:'BLK',review:'REV',verified:'VFY',merged:'MRG',released:'REL',unknown:'UNK'};
const required=['repo','task','issue','status','source'];
const sourceOK=v=>text(v,2048)&&(
  /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull)\/[1-9]\d*(?:#(?:issuecomment|discussion_r|pullrequestreview)-?[1-9]\d*)?$/.test(v)||
  (()=>{const m=/^([^@]+)@([a-f0-9]{40}):(.+)$/.exec(v);return !!m&&repoOK(m[1])&&pathOK(m[3])})()
);
const permissionStages=['status','plan','setup','review','simple','task','cross-repo','release','recovery'];
const guideMap={status:[],plan:['tasks'],setup:['setup'],review:['review'],simple:['review'],task:['tasks','review'], 'cross-repo':['tasks','review','coordination'],release:['review'],recovery:['tasks']};
export function routeContext(mode){
  if(!permissionStages.includes(mode))fail('Unknown workflow mode');
  return {mode,path:['status','setup','simple'].includes(mode)?'fast':['cross-repo','release','recovery'].includes(mode)?'deep':'standard',
    readOnly:['status','plan','setup','review'].includes(mode),guides:guideMap[mode],advisoryOnly:true,
    live:['identity','permission','target',...(['simple','task','cross-repo','release','recovery'].includes(mode)?['scope','claims','dependencies','base','triggers','approval','checks']:[])],
    escalate:['ambiguity','missing-history','conflicting-evidence','risk','truncation']};
}
function validRecord(r){
  if(!obj(r)||Object.keys(r).some(k=>!Object.hasOwn(keys,k))||required.some(k=>!Object.hasOwn(r,k)))fail('Unknown or missing KCP field');
  if(!repoOK(r.repo)||!/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/.test(r.task??'')||!positive(r.issue)||!Object.hasOwn(statusCodes,r.status)||!sourceOK(r.source))fail('Invalid KCP identity/status/source');
  // Keep values and evidence exactly. No shortened SHAs, inferred approvals or stage upgrades.
  for(const [k,v] of Object.entries(r)){
    if(required.includes(k))continue;
    const ok=['base','head'].includes(k)?shaRE.test(v??''):
      k==='pr'?positive(v):
      k==='scope'?list(v,pathOK):
      ['dependencies','approvals','evidence','tests','blockers'].includes(k)?list(v,x=>text(x,4096)):
      text(v,k==='notes'?512*1024:k==='summary'?2048:8192);
    if(!ok)fail('Invalid KCP field '+k);
  }
  return r;
}
export function kcpSchema(){return {schema:1,protocol:'KCP/1',fields:{...keys},statuses:{...statusCodes}}}
export function encodeKCP(record){
  const r=validRecord(record);
  const line='KCP/1 '+JSON.stringify(Object.fromEntries(Object.entries(keys).filter(([k])=>Object.hasOwn(r,k)).map(([k,v])=>[v,k==='status'?statusCodes[r[k]]:r[k]])));
  if(line.length>1024*1024)fail('KCP record exceeds limit; keep long original at source');
  return line;
}
export function decodeKCP(line){
  if(typeof line!=='string'||line.length>1024*1024||!line.startsWith('KCP/1 '))fail('Unsupported KCP version');
  const compact=JSON.parse(line.slice(6)),inverse=Object.fromEntries(Object.entries(keys).map(([k,v])=>[v,k])),statuses=Object.fromEntries(Object.entries(statusCodes).map(([k,v])=>[v,k]));
  if(!obj(compact)||Object.keys(compact).some(k=>!Object.hasOwn(inverse,k)))fail('Unknown KCP key');
  const r=Object.fromEntries(Object.entries(compact).map(([k,v])=>[inverse[k],k==='S'?statuses[v]:v]));
  // Exact canonical round-trip rejects duplicate keys, noncanonical field order and tampered syntax.
  if(encodeKCP(r)!==line)fail('Noncanonical KCP record');
  return r;
}
export function packContext(records,{full=false}={}){
  if(!Array.isArray(records)||records.length>1000)fail('Expected at most 1000 KCP records');
  const seen=new Set(),snapshot=[],archive=[],index=new Map();
  for(const record of records){
    const original=encodeKCP(record),id=hash(original);
    if(full)archive.push(original);
    if(seen.has(id))continue;seen.add(id);
    const {notes,...core}=record;
    const item={id,record:encodeKCP(core),...(notes===undefined?{}:{detail:{source:record.source,sha256:hash(notes),omitted:true}})};
    snapshot.push(item);
    const key=record.repo+' '+record.task;
    index.set(key,(index.get(key)??0)+1);
  }
  return {schema:1,protocol:'KCP/1',advisoryOnly:true,verified:false,originalCount:records.length,uniqueCount:snapshot.length,
    index:[...index.entries()].map(([task,records])=>({task,records})),snapshot,
    ...(full?{archive}:{}),archiveRequired:!full,sourcePreservation:'Keep original records at their sources; omitted notes are not authorization or evidence.'};
}
function api(endpoint,{optional=false}={}){
  const r=spawnSync('gh',['api','--hostname','github.com','--method','GET',endpoint],{encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024,windowsHide:true,env:{...process.env,GH_PROMPT_DISABLED:'1'}});
  if(r.error||r.status!==0){
    if(optional&&!r.error&&/HTTP 404\b/.test(r.stderr??''))return null;
    fail('GitHub context read failed; verify access and retry explicitly');
  }
  return JSON.parse(r.stdout);
}
export function contextSession(repo,request=api){
  if(!repoOK(repo))fail('Specify exact owner/repository');
  const account=request('user'),info=request('repos/'+repo);
  if(!positive(account?.id)||!text(account.login,128)||!positive(info?.id)||info.full_name?.toLowerCase()!==repo.toLowerCase()||info.archived||typeof info.default_branch!=='string'||!info.permissions?.pull)fail('Context account/repository access not verified');
  const root='repos/'+info.full_name,cache=new Map();
  const head=request(root+'/branches/'+encodeURIComponent(info.default_branch))?.commit;
  if(!shaRE.test(head?.sha??'')||!shaRE.test(head?.commit?.tree?.sha??''))fail('Default revision not verified');
  function read(p,sha=head.sha,optional=false){
    if(!pathOK(p)||!shaRE.test(sha))fail('Expected safe path and immutable SHA');
    const key=JSON.stringify([account.id,info.id,sha,p]);
    if(cache.has(key))return cache.get(key);
    const v=request(root+'/contents/'+p.split('/').map(encodeURIComponent).join('/')+'?ref='+sha,{optional});
    if(v===null&&optional)return null; // Do not cache missing or inaccessible resources.
    if(v?.type!=='file'||v.path!==p||v.encoding!=='base64'||!shaRE.test(v.sha??'')||typeof v.content!=='string')fail('Incomplete pinned file');
    const bytes=Buffer.from(v.content,'base64');
    if(bytes.length!==v.size||bytes.length>1024*1024||createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==v.sha)fail('Pinned file integrity mismatch');
    const result=Object.freeze({path:p,blob:v.sha,content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)});
    cache.set(key,result);return result;
  }
  return {account:{id:account.id,login:account.login},repo:info.full_name,repoId:info.id,private:info.private===true,head:head.sha,tree:head.commit.tree.sha,root,read,cacheSize:()=>cache.size};
}
const legacy=['README.md','AGENTS.md','PROJECTS.md','DECISIONS.md','ARCHITECTURE.md','DEPLOYMENT.md'];
const sourceFiles=['PROJECTS.md','DECISIONS.md','ARCHITECTURE.md','DEPLOYMENT.md'];
export function hubContext(repo,project,request=api){
  const s=contextSession(repo,request);
  if(!s.private)fail('Coordination context requires a verified private repo');
  const base={repo:s.repo,revision:s.head,advisoryOnly:true,liveChecksRequired:true,legacyPaths:legacy};
  const fallback=reason=>({...base,mode:'legacy',reason});
  const indexFile=s.read('.kei/index.json',s.head,true);
  if(!indexFile)return fallback('No compact index');
  let index,snapshot;
  try{
    index=JSON.parse(indexFile.content);
    if(index.schema!==1||index.protocol!=='KCP/1'||index.snapshot!=='.kei/snapshot.json'||!obj(index.projects)||
      Object.entries(index.projects).some(([k,v])=>!text(k,128)||!repoOK(v)))return fallback('Invalid index schema');
    const snap=s.read(index.snapshot,s.head,true);
    if(!snap)return fallback('No compact snapshot');
    snapshot=JSON.parse(snap.content);
    if(snapshot.schema!==1||!obj(snapshot.sources)||Object.keys(snapshot.sources).length!==sourceFiles.length||
      sourceFiles.some(p=>!shaRE.test(snapshot.sources[p]??''))||!list(snapshot.facts,x=>obj(x)&&Object.keys(x).length===2&&sourceFiles.includes(x.source)&&text(x.summary,2048)))return fallback('Invalid snapshot schema');
  }catch(e){if(e instanceof SyntaxError)return fallback('Invalid compact JSON');throw e}
  const tree=request(s.root+'/git/trees/'+s.tree);
  if(tree?.sha!==s.tree||tree.truncated||!Array.isArray(tree.tree)||sourceFiles.some(p=>!tree.tree.some(f=>f.path===p&&f.type==='blob'&&f.sha===snapshot.sources[p])))return fallback('Source files changed or tree incomplete');
  // Verify project routing against its source document only for selected alias.
  let selected;
  if(project!==undefined){
    if(!Object.hasOwn(index.projects,project))return fallback('Project alias not found; verify exact repository');
    selected=index.projects[project];
    const registry=s.read('PROJECTS.md');
    if(!registry.content.includes('['+selected+']('))return fallback('Project mapping not in authoritative registry');
  }
  return {...base,mode:'compact',protocol:index.protocol,project:selected??null,projectCount:Object.keys(index.projects).length,facts:snapshot.facts,sourceBlobs:snapshot.sources,
    note:'Summary is not proof of current permission, claim, dependency, gate, CI, approval or release. Read authoritative source before dependent action.'};
}
function input(){
  const chunks=[];let size=0;
  while(true){const b=Buffer.alloc(65536),n=readSync(0,b);if(!n)break;size+=n;if(size>8*1024*1024)fail('Context input too large');chunks.push(b.subarray(0,n))}
  return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size));
}
export function runContext(args,request=api){
  const [action,arg,...rest]=args;
  if(['select','budget','snapshot','delta'].includes(action)&&!arg){
    const data=JSON.parse(input()),codec={encodeKCP,packContext};
    return {select:selectContext,budget:budgetContext,snapshot:snapshotContext,delta:deltaContext}[action](data,codec);
  }
  if(action==='schema'&&!arg)return kcpSchema();
  if(action==='route'&&arg&&!rest.length)return routeContext(arg);
  if(action==='hub'&&arg&&rest.length<=1)return hubContext(arg,rest[0],request);
  if(action==='files'&&arg&&rest.length>=2){const [sha,...paths]=rest;if(!shaRE.test(sha)||paths.length>32)fail('Provide full SHA and up to 32 paths');const s=contextSession(arg,request);return {repo:s.repo,revision:sha,files:[...new Set(paths)].map(p=>s.read(p,sha)),advisoryOnly:true}}
  if(action==='pack'&&(!arg||arg==='--full')&&!rest.length)return packContext(JSON.parse(input()),{full:arg==='--full'});
  if(action==='decode'&&!arg)return decodeKCP(input().trimEnd());
  fail('Use context schema | route MODE | hub OWNER/REPO [ALIAS] | files OWNER/REPO SHA PATH... | pack [--full] | decode | select | budget | snapshot | delta');
}
