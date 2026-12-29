import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

// Pure advisory helpers. Inputs are caller declarations, never authorization or live evidence.
const fail=message=>{throw Error(message)};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const digestOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const id=v=>Number.isSafeInteger(v)&&v>0;
const repoOK=v=>typeof v==='string'&&/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(v)&&!['.','..'].includes(v.split('/')[1]);
const pathOK=v=>typeof v==='string'&&v.length<=512&&!/[\\:\x00-\x1f\x7f]/.test(v)&&v.split('/').every(p=>p&&!['.','..','.git','*'].includes(p.toLowerCase()));
const array=(v,check,max=1024)=>Array.isArray(v)&&v.length<=max&&v.every(check);
const shape=(v,fields)=>object(v)&&Object.keys(v).every(k=>fields.includes(k));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const within=(p,s)=>p===s||p.startsWith(s+'/');
const mandatory=new Set(['instruction','contract','gate','task','evidence']);
const kinds=new Set([...mandatory,'code','reference','notes']);

export function selectContext(input){
  if(!shape(input,['accountId','repoId','repo','revision','complete','scope','required','documents'])||input.complete!==true||!array(input.scope,pathOK)||!array(input.required,pathOK)||!array(input.documents,x=>shape(x,['path','blob','kind','dependencies'])&&pathOK(x.path)&&sha(x.blob)&&kinds.has(x.kind)&&array(x.dependencies,pathOK)))fail('Complete pinned context manifest, scope and required paths are needed');
  const ns=namespace(input);
  const byPath=new Map();
  for(const d of input.documents){if(byPath.has(d.path))fail('Duplicate context path');byPath.set(d.path,d)}
  for(const s of input.scope)if(!input.documents.some(d=>within(d.path,s)))fail('Scope not represented in complete manifest');
  for(const d of byPath.values())for(const p of d.dependencies)if(!byPath.has(p))fail('Missing manifest dependency');
  for(const p of input.required)if(!byPath.has(p))fail('Missing required context path');
  const chosen=new Map(), queue=[];
  const add=(p,reason)=>{if(!chosen.has(p)){chosen.set(p,reason);queue.push(p)}};
  for(const d of byPath.values())if(mandatory.has(d.kind)||/(^|\/)AGENTS\.md$/i.test(d.path))add(d.path,'mandatory');
  for(const p of input.required)add(p,'required');
  for(const d of byPath.values())if(input.scope.some(s=>within(d.path,s)))add(d.path,'scope');
  for(let i=0;i<queue.length;i++)for(const p of byPath.get(queue[i]).dependencies)add(p,'dependency');
  return {schema:1,advisoryOnly:true,liveChecksRequired:true,...ns,selected:[...chosen].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([path,reason])=>({path,blob:byPath.get(path).blob,reason})),omittedCount:byPath.size-chosen.size};
}

function localEncode(){
  try{return createRequire(import.meta.url)('gpt-tokenizer/encoding/o200k_base').encode}
  catch{fail('Exact token counting unavailable; provide local gpt-tokenizer or explicitly use bytes (not tokens)')}
}
export function measurePayload(payload,unit,encode){
  const serialized=JSON.stringify(payload);
  if(unit==='bytes')return Buffer.byteLength(serialized);
  if(unit==='tokens')return (encode??localEncode())(serialized).length;
  fail('Use unit tokens or bytes');
}
function validateRecords(records,codec){
  if(!array(records,object,1000))fail('Expected at most 1000 context records');
  for(const record of records)codec.encodeKCP(record);
}
export function budgetContext(input,codec,encode){
  if(!shape(input,['records','limit','unit','allowNoteReferences'])||!Number.isSafeInteger(input.limit)||input.limit<0||!['tokens','bytes'].includes(input.unit)||typeof input.allowNoteReferences!=='boolean')fail('Explicit limit, unit, records and note-reference policy required');
  validateRecords(input.records,codec);
  const count=p=>measurePayload(p,input.unit,encode);
  const raw=input.records,rawSize=count(raw);
  // Never discard an unsummarized note. References are opt-in and originals must remain accessible.
  const safeToPack=input.records.every(r=>r.notes===undefined||(input.allowNoteReferences&&typeof r.summary==='string'&&r.summary.length>0));
  const packed=safeToPack?codec.packContext(raw):null;
  const packedSize=packed===null?null:count(packed);
  const usePacked=packedSize!==null&&packedSize<rawSize;
  const size=usePacked?packedSize:rawSize;
  return {schema:1,advisoryOnly:true,liveChecksRequired:true,unit:input.unit,encoding:input.unit==='tokens'?'o200k_base':null,limit:input.limit,size,rawSize,packedSize,format:usePacked?'KCP/1':'json',fits:size<=input.limit,overBy:Math.max(0,size-input.limit),...(size<=input.limit?{payload:usePacked?packed:raw}:{})};
}

function identity(record){return hash([record.repo,record.task,record.issue,record.source])}
function namespace(input){
  if(!id(input.accountId)||!id(input.repoId)||!repoOK(input.repo)||!sha(input.revision))fail('Valid account/repository IDs, qualified repository and immutable revision required');
  return {accountId:input.accountId,repoId:input.repoId,repo:input.repo,revision:input.revision};
}
function canonicalIndex(input,codec){
  if(!shape(input,['accountId','repoId','repo','revision','records']))fail('Invalid snapshot input');
  const ns=namespace(input);validateRecords(input.records,codec);
  const indexed=new Map();
  for(const r of input.records){
    if(r.repo!==ns.repo)fail('Cross-repository record');
    const key=identity(r),fingerprint=hash(codec.encodeKCP(r));
    const prior=indexed.get(key);
    if(prior&&prior.entry.fingerprint!==fingerprint)fail('Ambiguous records at identical source identity; reconcile original evidence');
    if(!prior)indexed.set(key,{entry:{key,source:r.source,fingerprint},record:r});
  }
  const sorted=[...indexed.values()].sort((a,b)=>a.entry.key<b.entry.key?-1:a.entry.key>b.entry.key?1:0);
  return {ns,sorted};
}
function snapshotFrom(index){
  const core={schema:1,...index.ns,entries:index.sorted.map(x=>x.entry)};
  return {...core,digest:hash(core)};
}
export function snapshotContext(input,codec){return snapshotFrom(canonicalIndex(input,codec))}
function checkSnapshot(previous){
  if(!shape(previous,['schema','accountId','repoId','repo','revision','entries','digest'])||previous.schema!==1||!digestOK(previous.digest)||!array(previous.entries,e=>shape(e,['key','source','fingerprint'])&&digestOK(e.key)&&typeof e.source==='string'&&e.source.length>0&&e.source.length<=2048&&digestOK(e.fingerprint),1000))fail('Invalid previous snapshot');
  const ns=namespace(previous);
  const keys=previous.entries.map(x=>x.key);
  if(keys.some((k,i)=>i>0&&keys[i-1]>=k))fail('Noncanonical or duplicate snapshot entries');
  const canonicalEntries=previous.entries.map(e=>({key:e.key,source:e.source,fingerprint:e.fingerprint}));
  if(hash({schema:1,...ns,entries:canonicalEntries})!==previous.digest)fail('Previous snapshot digest mismatch');
  return ns;
}
export function deltaContext(input,codec){
  if(!shape(input,['previous','current','expectedPriorDigest','priorAvailable'])||input.priorAvailable!==true||!digestOK(input.expectedPriorDigest))fail('Verified retained prior context and its exact expected digest required');
  const previous=checkSnapshot(input.previous);
  if(input.previous.digest!==input.expectedPriorDigest)fail('Stale prior snapshot');
  const index=canonicalIndex(input.current,codec),current=snapshotFrom(index);
  if(previous.accountId!==current.accountId||previous.repoId!==current.repoId||previous.repo!==current.repo)fail('Cross-account or cross-repository snapshot');
  const old=new Map(input.previous.entries.map(e=>[e.key,e]));
  const upserts=[];
  for(const {entry,record} of index.sorted){
    const prior=old.get(entry.key);
    if(prior&&prior.source!==entry.source)fail('Conflicting source identity');
    if(!prior||prior.fingerprint!==entry.fingerprint)upserts.push(record);
    old.delete(entry.key);
  }
  return {schema:1,advisoryOnly:true,liveChecksRequired:true,repo:current.repo,baseDigest:input.previous.digest,currentDigest:current.digest,revision:current.revision,upserts,removed:[...old.values()].map(({key,source})=>({key,source})),unchanged:current.entries.length-upserts.length};
}
