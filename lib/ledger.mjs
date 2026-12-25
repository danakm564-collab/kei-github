// Conditional mutations for the shared, schema-1 task ledger.
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {validate,overlap,validScope} from './plan.mjs';

const fail=m=>{throw Error(m)};
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const codeRE=/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/;
const actions=new Set(['claim','release','heartbeat']);
const hex=/^[a-f0-9]{64}$/;
const maxAttempts=12;
const maxReceipts=4000;
const wait=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);

function inspect(state){
  const claims=validate(state);
  const receipts=state.receipts===undefined?[]:state.receipts;
  if(!Array.isArray(receipts)||receipts.length>maxReceipts)fail('Invalid ledger: invalid operation receipts');
  const ids=new Set();
  for(const r of receipts){
    if(!r||!hex.test(r.id)||!hex.test(r.request)||ids.has(r.id))fail('Invalid ledger: invalid or duplicate operation receipt');
    ids.add(r.id);
  }
  return {claims,receipts};
}

const kinds=['implementation','contract','integration','activation'];
function canonicalDeps(values){
  if(!Array.isArray(values)||values.some(d=>!d||!Number.isSafeInteger(d.issue)||d.issue<1||!kinds.includes(d.kind)))fail('Invalid dependency baseline');
  return [...new Map(values.map(d=>[d.kind+':'+d.issue,{issue:d.issue,kind:d.kind}])).values()]
    .sort((a,b)=>a.issue-b.issue||kinds.indexOf(a.kind)-kinds.indexOf(b.kind));
}
function selectedBaseline(item){
  const baseline=item.dependencyBaseline;
  if(baseline===undefined)return null;
  if(!baseline||typeof baseline!=='object'||Array.isArray(baseline)||Object.keys(baseline).length!==1||
    !Object.hasOwn(baseline,item.issue))fail('Invalid selected dependency baseline');
  return canonicalDeps(baseline[item.issue]);
}
function operationKey(action,code,session,operationId){
  if(!actions.has(action)||!codeRE.test(code)||typeof session!=='string'||!session||session.length>256)
    fail('Invalid operation, code or session');
  if(operationId!==undefined&&(typeof operationId!=='string'||!/^[\w.-]{1,128}$/.test(operationId)))fail('Invalid operation ID');
  return hash(operationId===undefined?[action,code,session,action==='heartbeat'?randomUUID():'']:['operation',operationId]);
}
function requestFor(action,item,session,operationId){
  const id=operationKey(action,item?.code,session,operationId);
  if(action==='claim'&&(!Number.isSafeInteger(item.issue)||item.issue<=0||!validScope(item.scope)))
    fail('Invalid scope or issue');
  const request=hash([action,item.code,session,action==='claim'?item.issue:null,
    action==='claim'?[...item.scope].sort():null,action==='claim'?selectedBaseline(item):null]);
  return {id,request};
}

function mergeDependencyBaseline(state,item){
  const previous=state.dependencyBaseline?.[item.issue],next=selectedBaseline(item);
  if(next===null){
    if(previous!==undefined)fail('Missing required dependency baseline');
    return;
  }
  if(previous!==undefined){
    const keys=new Set(next.map(d=>d.kind+':'+d.issue));
    const removes=canonicalDeps(previous).some(d=>!keys.has(d.kind+':'+d.issue));
    if(removes&&!item.approvedDependencyChanges?.includes(item.issue))fail('Dependency change is not approved');
  }
  state.dependencyBaseline={...state.dependencyBaseline,[item.issue]:next};
}

function sameClaim(state,item,session){
  const c=state.claims.find(x=>x.code===item.code);
  if(!c||c.session!==session)return false;
  return item.issue===undefined||c.issue===item.issue&&isDeepStrictEqual([...new Set(c.scope)].sort(),[...new Set(item.scope)].sort());
}
function checkResult(state,action,item,session,receipt){
  const {receipts}=inspect(state);
  const found=receipts.find(x=>x.id===receipt.id);
  if(!found)return false;
  if(found.request!==receipt.request)fail('Operation ID reused for a different request');
  if(action==='release'){
    if(state.claims.some(c=>c.session===session))fail('Concurrent change: released session active again');
  }else{
    if(!sameClaim(state,item,session))fail('Concurrent change: Ownership changed, prior operation is no longer active');
    const own=state.claims.find(c=>c.code===item.code);
    const expected=action==='claim'?selectedBaseline(item):null;
    if(action==='claim'&&!isDeepStrictEqual(expected,state.dependencyBaseline?.[own.issue]===undefined?null:canonicalDeps(state.dependencyBaseline[own.issue])))
      fail('Concurrent change: claim requirements changed');
    const dependencies=[...(item.deps??[]).map(d=>Number(String(d).replace(/^#/,''))),...(expected??[]).map(d=>d.issue)];
    if(state.claims.some(c=>c!==own&&(c.issue===own.issue||overlap(c.scope,own.scope)||dependencies.includes(c.issue))))
      fail('Concurrent change: overlapping or dependency claim');
  }
  return true;
}

function apply(state,action,item,session,now,receipt){
  const {claims,receipts}=inspect(state);
  if(checkResult(state,action,item,session,receipt))return state;
  if(receipts.length>=maxReceipts)fail('Operation receipt limit reached; archive with reviewed migration before writing');
  const next=structuredClone(state);
  const index=next.claims.findIndex(c=>c.code===item.code);
  if(action==='claim'){
    if(claims.some(c=>c.session===session||c.code===item.code||c.issue===item.issue||overlap(c.scope,item.scope)))fail('Conflict: stale or overlapping claim');
    mergeDependencyBaseline(next,item);
    next.claims.push({code:item.code,issue:item.issue,scope:[...item.scope],session,updated:now.toISOString()});
  }else{
    if(index<0||next.claims[index].session!==session)fail('Ownership changed');
    if(action==='release')next.claims.splice(index,1);
    else next.claims[index].updated=now.toISOString();
  }
  next.revision=randomUUID();
  next.receipts=[...receipts,receipt];
  inspect(next);
  return next;
}

export function transition(state,action,item,session,now=new Date(),options={}){
  return apply(state,action,item,session,now,requestFor(action,item,session,options.operationId));
}

function readSafely(store){
  try{
    const snapshot=store.read();
    inspect(snapshot.state);
    return snapshot;
  }catch{
    fail('Concurrent or unconfirmed ledger change: re-read before work');
  }
}

// For a restart using a stable session and explicit operation ID: reconstruct the
// original request from the current claim and retained requirements. No replay can
// create a claim or permit work on a changed/released claim.
export function replayClaim(store,code,session,options={}){
  const id=operationKey('claim',code,session,options.operationId);
  const fresh=readSafely(store);
  const existing=inspect(fresh.state).receipts.find(r=>r.id===id);
  if(!existing)return undefined;
  const own=fresh.state.claims.find(c=>c.code===code&&c.session===session);
  if(!own)fail('Ownership changed: prior claim no longer active');
  const item={code,issue:own.issue,scope:own.scope};
  if(Object.hasOwn(fresh.state.dependencyBaseline??{},own.issue))item.dependencyBaseline={[own.issue]:fresh.state.dependencyBaseline[own.issue]};
  if(!checkResult(fresh.state,'claim',item,session,requestFor('claim',item,session,options.operationId)))
    fail('Concurrent change: claim replay unverified');
  return fresh.state;
}

function definiteConflict(error){
  // Other failures, including generic 422 or timeout, are ambiguous; don't assume no commit.
  return error?.code==='STALE_SHA'||error?.status===409||error?.statusCode===409;
}

/**
 * The store must implement a real compare-and-set put(sha, state).
 * A claim retry requires a caller supplied revalidation of current Issue, dependencies, gates
 * and queue. No automatic retry on timeout or malformed readback.
 */
export function save(store,snapshot,action,item,session,options={}){
  const receipt=requestFor(action,item,session,options.operationId);
  const attempts=options.attempts??maxAttempts;
  if(!Number.isInteger(attempts)||attempts<1||attempts>maxAttempts)fail('Invalid retry limit');
  const sleep=options.sleep??wait, random=options.random??Math.random;
  let current=snapshot;
  inspect(current.state);
  const initial=current.state.claims.find(c=>c.code===item.code);
  for(let attempt=0;attempt<attempts;attempt++){
    if(checkResult(current.state,action,item,session,receipt)){
      const fresh=readSafely(store);
      if(!checkResult(fresh.state,action,item,session,receipt))fail('Concurrent change: prior receipt no longer verified');
      return fresh.state;
    }
    if(attempt>0){
      if(action==='claim'){
        if(typeof options.revalidate!=='function')fail('Conflict: fresh claim eligibility must be verified');
        if(options.revalidate(current,item)===false)fail('Conflict: claim eligibility changed');
        // An approval covered the baseline originally read, not new peer requirements.
        if(item.approvedDependencyChanges?.includes(item.issue)&&
          !isDeepStrictEqual(snapshot.state.dependencyBaseline?.[item.issue],current.state.dependencyBaseline?.[item.issue]))
          fail('Conflict: dependency baseline changed during approved edit; inspect again');
      }else if(!isDeepStrictEqual(initial,current.state.claims.find(c=>c.code===item.code))){
        fail('Ownership changed: target changed during concurrent update');
      }
    }
    const next=apply(current.state,action,item,session,new Date(),receipt);
    let error,writeFailed=false;
    try{store.put(current.sha,next);}catch(e){error=e;writeFailed=true;}
    const fresh=readSafely(store);
    if(checkResult(fresh.state,action,item,session,receipt))return fresh.state;
    if(writeFailed&&definiteConflict(error)&&fresh.sha!==current.sha&&attempt+1<attempts){
      // Before retrying, confirm that a peer-only change does not conflict with this operation.
      // Never reapply a write following an ambiguous error.
      if(action==='claim'&&typeof options.revalidate!=='function')throw error;
      sleep(Math.min(200,8*2**attempt)+Math.floor(random()*17));
      current=readSafely(store);
      if(current.sha===snapshot.sha)fail('Concurrent change: ledger SHA reverted; re-read before work');
      continue;
    }
    if(writeFailed&&!definiteConflict(error)){
      // Retain detail for local adapter errors, while warning that the operation may have committed.
      fail('Concurrent or unconfirmed ledger write ('+String(error?.message??'unknown')+'): re-read before work');
    }
    if(writeFailed)fail('Conflict: retry limit or unchanged ledger SHA; re-read before work');
    fail('Concurrent change: write readback missing receipt; re-read before work');
  }
  fail('Conflict: retry limit reached');
}
