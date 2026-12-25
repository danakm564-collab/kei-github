import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, lstatSync, readFileSync, writeFileSync, renameSync, rmSync, rmdirSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { parse, overlap } from './plan.mjs';

const prefixRE=/^[A-Z][A-Z0-9]{1,11}$/;
const codeRE=/^([A-Z][A-Z0-9]{1,11})-\d{3,9}$/;
const repoRE=/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/;
const shaRE=/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i;
const fail=m=>{throw Error(m)};
const validRepo=repo=>typeof repo==='string'&&repoRE.test(repo)&&!['.','..'].includes(repo.split('/')[1]);
const idOK=id=>Number.isSafeInteger(id)&&id>0;
const exists=p=>{try{return lstatSync(p)}catch(e){if(e.code==='ENOENT')return null;throw e}};
function checkedDir(p,create=false){
  let s=exists(p);
  if(!s&&create){
    try{mkdirSync(p,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
    s=exists(p);
  }
  if(s&&(!s.isDirectory()||s.isSymbolicLink()))fail('Unsafe project index directory');
  return !!s;
}
function actor(request){
  const a=request('user');
  if(!idOK(a?.id)||typeof a.login!=='string'||!a.login)fail('Verify the authenticated account');
  return {id:a.id,login:a.login};
}
function indexPath(home,id,create=false){
  const dir=join(home,'.kei-github');
  checkedDir(home);
  if(!checkedDir(dir,create))return null;
  return join(dir,'projects-'+id+'.json');
}
function readIndex(file,id){
  if(!file)return {schema:1,accountId:id,entries:{}};
  const st=exists(file);
  if(!st)return {schema:1,accountId:id,entries:{}};
  if(!st.isFile()||st.isSymbolicLink()||st.size>1024*1024)fail('Unsafe project index file');
  let d;
  try{d=JSON.parse(readFileSync(file,'utf8'))}catch{fail('Invalid project index; inspect it before retrying')}
  if(d?.schema!==1||d.accountId!==id||!d.entries||typeof d.entries!=='object'||Array.isArray(d.entries))fail('Invalid account project index');
  for(const [prefix,item] of Object.entries(d.entries)){
    if(!prefixRE.test(prefix)||!validRepo(item?.repo)||!idOK(item?.repoId))fail('Invalid project index entry');
  }
  return d;
}
function verifyRepository(repo,request,repoId){
  if(!validRepo(repo))fail('Specify an exact owner/repository');
  const d=request('repos/'+repo);
  if(!validRepo(d?.full_name)||d.full_name.toLowerCase()!==repo.toLowerCase()||
     !idOK(d.id)||(repoId!==undefined&&d.id!==repoId)||!d.permissions?.push||
     d.archived||d.has_issues!==true)fail('Project mapping changed or access is unavailable; verify the exact repository');
  return {repo:d.full_name,repoId:d.id,info:d};
}
function lockedUpdate(file,fn,id){
  const lock=file+'.lock';
  try{mkdirSync(lock,{mode:0o700})}catch(e){if(e.code==='EEXIST')fail('Project index update active; inspect lock before retry');throw e}
  const temp=file+'.'+randomUUID();
  try{
    const d=readIndex(file,id);
    const result=fn(d);
    if(result.changed){
      writeFileSync(temp,JSON.stringify(d)+'\n',{flag:'wx',mode:0o600});
      renameSync(temp,file);
    }
    return result;
  }finally{
    rmSync(temp,{force:true});
    rmdirSync(lock);
  }
}

// Explicit local routing preference, not a global registry or proof of entitlement.
// A stale mapping cannot trigger a scan or silently select another account/repository.
export function projectIndex(args,request,{home=homedir()}={}){
  const [action,raw,repo,...extra]=args;
  const prefix=raw?.toUpperCase();
  if(extra.length||!['set','remove','list'].includes(action)||
      (action==='list'&&(raw||repo))||(action!=='list'&&!prefixRE.test(prefix))||
      (action==='set'&&!validRepo(repo))||(action==='remove'&&repo))fail('Use task index list|set PREFIX OWNER/REPO|remove PREFIX');
  const a=actor(request);
  const file=indexPath(home,a.id,action!=='list');
  if(action==='list'){
    const d=readIndex(file,a.id);
    // Listing local preferences never implies that their remote access still exists.
    return {account:a,entries:d.entries,verifiedAccess:false};
  }
  const verified=action==='set'?(({repo,repoId})=>({repo,repoId}))(verifyRepository(repo,request)):null;
  return lockedUpdate(file,d=>{
    const old=d.entries[prefix];
    if(action==='remove'){
      if(old)delete d.entries[prefix];
      return {account:a,prefix,removed:!!old,changed:!!old};
    }
    if(old&&(old.repoId!==verified.repoId||old.repo.toLowerCase()!==verified.repo.toLowerCase()))
      fail('Ambiguous prefix mapping; remove the old mapping explicitly before replacing it');
    if(!old)d.entries[prefix]=verified;
    return {account:a,prefix,...verified,changed:!old,verifiedAccess:true};
  },a.id);
}
export function resolveIndexedCode(code,request,{home=homedir(),details=false}={}){
  const m=codeRE.exec(code);
  if(!m)fail('Invalid code');
  const a=actor(request),d=readIndex(indexPath(home,a.id),a.id),item=d.entries[m[1]];
  if(!item)return null;
  const {repo,info}=verifyRepository(item.repo,request,item.repoId);
  const found=request('search/issues?q='+encodeURIComponent('repo:'+repo+' is:issue in:title "['+code+']"'));
  if(found?.incomplete_results||!Array.isArray(found?.items)||!Number.isSafeInteger(found?.total_count)||
     found.total_count>found.items.length)fail('Incomplete indexed search. Specify exact owner/repo');
  const exact=found.items.filter(i=>typeof i.title==='string'&&i.title.startsWith('['+code+'] ')&&!i.pull_request);
  if(exact.length!==1||exact.some(i=>i.repository_url&&i.repository_url.toLowerCase()!=='https://api.github.com/repos/'+repo.toLowerCase()))
    fail('Missing or ambiguous code in indexed project. Verify Issue or specify owner/repo.');
  if(!idOK(exact[0].number))fail('Invalid indexed Issue');
  return details?{repo,info,issueNumber:exact[0].number}:repo;
}

const stages={
  implementation:['pending','active','done','blocked'],
  pr:['pending','open','review','changes-requested','approved','merged','closed'],
  integration:['pending','active','passed','failed','blocked'],
  ci:['pending','running','passed','failed','skipped'],
  release:['pending','approved','published','failed','not-required']
};
function currentFields(body){
  let fence=null;
  return String(body??'').split(/\r?\n/).filter(line=>{
    const marker=/^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if(marker&&(!fence||marker[0]===fence[0]&&marker.length>=fence.length)){fence=fence?null:marker;return false;}
    return !fence&&!/^\s*>/.test(line);
  });
}
function progressRow(issue,claims){
  const task=parse(issue);
  if(!task)return null;
  const row={code:task.code,issue:issue.number,claimed:claims.some(c=>c.code===task.code||c.issue===issue.number),stages:{},warnings:[]};
  for(const [stage,values] of Object.entries(stages)){
    const re=new RegExp('^Progress-'+stage+':\\s*(.*?)\\s*$','i');
    const fields=currentFields(issue.body).map(line=>re.exec(line)?.[1]).filter(v=>v!==undefined);
    if(fields.length===1&&values.includes(fields[0].toLowerCase()))row.stages[stage]=fields[0].toLowerCase();
    else {
      row.stages[stage]='unknown';
      if(fields.length)row.warnings.push('invalid-progress-'+stage);
    }
  }
  row.issueState=issue.state==='closed'&&issue.state_reason==='completed'?'closed-completed':issue.state??'unknown';
  // A closed task is not evidence that a PR was merged / CI passed / release published.
  return row;
}
function counts(values){
  const result=Object.create(null);
  for(const x of values)result[x]=(result[x]??0)+1;
  return {...result};
}
// Evidence is declared by issues, never an authorization or independently verified result.
export function progressReport(issues,claims=[],{full=false,limit=10,coverage='provided',plan}={}){
  const rows=issues.map(i=>progressRow(i,claims)).filter(Boolean);
  const totals={};
  for(const stage of Object.keys(stages))totals[stage]=counts(rows.map(r=>r.stages[stage]));
  const result={scope:coverage,source:'issue-declared-unverified',tasks:rows.length,activeClaims:claims.length,
    issueStates:counts(rows.map(r=>r.issueState)),stages:totals,warningCount:rows.filter(r=>r.warnings.length).length,
    warningTypes:counts(rows.flatMap(r=>r.warnings)),
    ...(plan?{queue:{queued:plan.queued,eligible:plan.rows.filter(r=>r.eligible??!r.blockers.length).length,parallelCandidates:plan.checkFirst.length}}:{}),
    releaseVerified:false,completionVerified:false};
  if(full)result.rows=rows;
  else if(result.warningCount)result.warnings=rows.filter(r=>r.warnings.length).slice(0,limit).map(r=>({issue:r.issue,warnings:r.warnings}));
  return result;
}

const cap=(values,limit)=>Array.isArray(values)?values.slice(0,limit):[];
// Bounded previews retain totals, evidence and warning types; --full exposes every entry.
export function compactResult(action,result,{full=false,code,session,operationId,limit=10}={}){
  if(full||!result)return result;
  if(action==='plan'&&Array.isArray(result.rows)){
    const {rows,checkFirst,inspectDependencies,cycles,...rest}=result;
    const warnings=rows.flatMap(r=>r.blockers??[]);
    const blockers=counts(warnings.map(b=>b.startsWith('lock:')?'lock':b.startsWith('batch:')?'batch':b.startsWith('#')?'dependency':b));
    const dependencyWarnings=counts(warnings.filter(x=>x.startsWith('#')).flatMap(x=>x.slice(x.indexOf('=')+1).split('+')));
    const eligible=rows.filter(r=>r.eligible??!r.blockers?.length).length;
    return {...rest,eligible,parallelCandidates:checkFirst.length,checkFirst:cap(checkFirst,limit),tasks:rows.length,
      blocked:rows.length-eligible,blockers,dependencyWarnings,cyclesCount:cycles.length,cycles:cap(cycles,limit),
      dependencyCount:inspectDependencies.length,inspectDependencies:cap(inspectDependencies,Math.min(5,limit)),
      blockedExamples:cap(rows.filter(r=>r.blockers?.length),Math.min(3,limit)).map(r=>({...r,blockers:r.blockers.slice(0,5),blockerCount:r.blockers.length})),
      truncated:rows.length>0||cycles.length>limit||inspectDependencies.length>5,fullOption:'--full'};
  }
  if(['list','status'].includes(action)&&Array.isArray(result)){
    return {activeClaims:result.length,stale:result.filter(c=>c.stale).length,claims:cap(result,limit),truncated:result.length>limit,fullOption:'--full'};
  }
  if(['heartbeat','release','status'].includes(action)&&Array.isArray(result.claims)){
    const {claims,receipts,dependencyBaseline,...evidence}=result;
    const target=code?claims.find(c=>c.code===code.toUpperCase()):undefined;
    const receiptId=operationId?createHash('sha256').update(JSON.stringify(['operation',operationId])).digest('hex'):null;
    const receipt=receiptId?receipts?.find(r=>r.id===receiptId):undefined;
    return {...evidence,activeClaims:claims.length,...(code?{code:code.toUpperCase(),session,claim:target??null}:{}),
      ...(action==='release'?{released:!claims.some(c=>c.session===session)}:{}),
      ...(action==='heartbeat'?{confirmed:!!target&&(!session||target.session===session)}:{}),
      ...(receipt?{receipt}:{}),fullOption:'--full'};
  }
  return result;
}

// Compare only provided snapshots from verified immutable revisions. Do not load full history.
export function deltaReport(previous,current){
  const index=s=>{
    if(!shaRE.test(s?.sha??'')||!Array.isArray(s?.rows))fail('Expected an immutable revision and rows');
    const by=new Map();
    for(const row of s.rows){
      if(!codeRE.test(row?.code)||by.has(row.code))fail('Invalid or duplicate task in snapshot');
      by.set(row.code,row);
    }
    return by;
  };
  const a=index(previous),b=index(current);
  const added=[],removed=[],changed=[];
  for(const [code,next] of b){
    const old=a.get(code);
    if(!old)added.push(next);
    else if(!isDeepStrictEqual(old,next)){
      const fields=Object.create(null);
      for(const key of new Set([...Object.keys(old),...Object.keys(next)])){
        if(key!=='code'&&!isDeepStrictEqual(old[key],next[key]))fields[key]={before:old[key]??null,after:next[key]??null};
      }
      changed.push({code,fields:{...fields}});
    }
  }
  for(const code of a.keys())if(!b.has(code))removed.push(code);
  if(previous.sha===current.sha&&(added.length||removed.length||changed.length))fail('Same SHA, inconsistent snapshots');
  return {base:previous.sha,head:current.sha,added,removed,changed,changedCount:added.length+removed.length+changed.length};
}

const validPath=p=>typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!/[\\\0\r\n]/.test(p)&&
  p.split('/').every(part=>part&&part!=='.'&&part!=='..'&&part!=='*'&&part.toLowerCase()!=='.git'&&!part.includes(':'));
// Mandatory/contract paths stay even when outside issue scope or unchanged. Scope is never authorization.
export function relevantPaths({scope,changedPaths=[],contractPaths=[],mandatoryPaths=[]}){
  if(!Array.isArray(scope)||!scope.length||!scope.every(validPath))fail('Invalid context scope');
  for(const xs of [changedPaths,contractPaths,mandatoryPaths])if(!Array.isArray(xs)||!xs.every(validPath))fail('Invalid context path');
  return [...new Set([...mandatoryPaths,...contractPaths,...changedPaths.filter(p=>overlap(scope,[p]))])].sort();
}
// Dependencies are read only when reachable from the requested Issue; memoize across diamonds.
export function lazyTaskContext(issue,readIssue,{changedPaths=[],contractPaths=[],mandatoryPaths=[]}={}){
  const root=parse(issue);
  if(!root||!root.scope?.length||root.flags?.includes('scope?'))fail('Invalid root task');
  const loaded=new Map([[issue.number,issue]]);
  const active=new Set(),complete=new Set();
  function visit(i){
    if(active.has(i.number))fail('Dependency cycle');
    if(complete.has(i.number))return;
    active.add(i.number);
    const t=parse(i);
    if(t?.flags?.includes('dependencies?'))fail('Invalid dependencies');
    for(const n of t?.deps??[]){
      if(!loaded.has(n)){
        const d=readIssue(n);
        if(d?.number!==n||d.pull_request)fail('Dependency mismatch');
        loaded.set(n,d);
      }
      visit(loaded.get(n));
    }
    active.delete(i.number);complete.add(i.number);
  }
  visit(issue);
  return {task:root,dependencyIssues:[...loaded.values()].filter(i=>i.number!==issue.number),
    paths:relevantPaths({scope:root.scope,changedPaths,contractPaths,mandatoryPaths}),advisoryOnly:true};
}
