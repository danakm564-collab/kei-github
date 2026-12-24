import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const branch='kei/claims', path='.kei/claims.json';
const validCode=/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/;
const validRepo=/^[\w-]+\/[\w.-]+$/;
const fail=message=>{throw Error(message)};
export function task(issue) {
  const code=/^\[([A-Z0-9]+-\d+)\] /.exec(issue.title)?.[1];
  if (!validCode.test(code)||issue.pull_request||issue.state!=='open') return;
  const labels=issue.labels.map(l=>l.name.toLowerCase());
  const priority=['p0','p1','p2','p3'].findIndex(l=>labels.includes(l));
  const body=issue.body??'';
  const scopes=body.split(/\r?\n/).filter(line=>/^scope:/i.test(line));
  let scope=scopes.length===1?scopes[0].slice(6).split(',').map(s=>s.trim().replace(/\/$/,'')):['*'];
  if(scope.some(s=>!/^[-\w./]+$/.test(s)||s.split('/').some(x=>!x||x==='.'||x==='..'))) scope=['*'];
  const deps=body.split(/\r?\n/).filter(l=>/^depends-on:/i.test(l)).flatMap(l=>l.slice(11).split(',').map(x=>x.trim()));
  const ready=labels.includes('ready')&&!labels.some(s=>['blocked','in progress','in-progress','review','done'].includes(s))&&!issue.assignees?.length;
  return {code,issue:issue.number,scope,deps,ready,priority:priority<0?4:priority};
}
function overlap(a,b) {
  return a.some(x=>b.some(y=>x==='*'||y==='*'||x===y||x.startsWith(y+'/')||y.startsWith(x+'/')));
}
export function select(issues,claims,requested,closed) {
  const tasks=issues.map(task).filter(Boolean);
  if(requested&&!validCode.test(requested)) fail('Invalid code');
  for(const t of tasks.sort((a,b)=>a.priority-b.priority||a.issue-b.issue)) {
    if(requested&&t.code!==requested) continue;
    if(tasks.filter(x=>x.code===t.code).length!==1) fail('Duplicate code: '+t.code);
    if(!t.ready||!t.deps.every(d=>/^#[1-9]\d*$/.test(d)&&closed(d.slice(1)))) continue;
    if(!claims.some(c=>c.code===t.code||c.issue===t.issue||overlap(c.scope,t.scope))) return t;
  }
  fail('No eligible task: check code, ready label, dependencies and active claims');
}
export function transition(state,action,item,session,now=new Date()) {
  if(!state||state.schema!==1||!state.revision||!Array.isArray(state.claims)||
    state.claims.some(c=>!c||!validCode.test(c.code)||!Number.isSafeInteger(c.issue)||c.issue<1||
      !c.session||!Number.isFinite(Date.parse(c.updated))||!Array.isArray(c.scope)||!c.scope.length||
      c.scope.some(x=>typeof x!=='string'||(x!=='*'&&(!/^[-\w./]+$/.test(x)||x.split('/').some(y=>!y||y==='.'||y==='..')))))) fail('Invalid ledger');
  const claims=structuredClone(state.claims);
  const index=claims.findIndex(c=>c.code===item.code);
  if(action==='claim') {
    if(!session||claims.some(c=>c.session===session||c.code===item.code||c.issue===item.issue||overlap(c.scope,item.scope))) fail('Conflict');
    claims.push({code:item.code,issue:item.issue,scope:item.scope,session,updated:now.toISOString()});
  } else {
    if(index<0||!session||claims[index].session!==session) fail('Ownership changed');
    if(action==='release') claims.splice(index,1);
    else if(action==='heartbeat') claims[index].updated=now.toISOString();
    else fail('Invalid operation');
  }
  return {schema:1,revision:randomUUID(),claims};
}
export function save(store,snapshot,action,item,session) {
  const next=transition(snapshot.state,action,item,session);
  store.put(snapshot.sha,next);
  const fresh=store.read();
  if(fresh.state.revision!==next.revision) fail('Concurrent change: re-read before work');
  return fresh.state;
}
function api(endpoint,data,method='GET',missing=false) {
  const r=spawnSync('gh',['api','--hostname','github.com','--method',method,endpoint,...(data?['--input','-']:[])],
    {encoding:'utf8',input:data?JSON.stringify(data):undefined,timeout:30000,maxBuffer:16*1024*1024,env:{...process.env,GH_PROMPT_DISABLED:'1'}});
  if(r.status!==0) {
    if(missing&&/HTTP 404/.test(r.stderr||'')) return null;
    fail('GitHub request failed or conflicting update. Check gh auth and re-read claims. Do not start work.');
  }
  return JSON.parse(r.stdout);
}
export function resolveCode(code, request=api) {
  if(!validCode.test(code)) fail('Invalid code');
  const matches=[];
  for(let page=1;;page++) {
    const batch=request('user/repos?affiliation=owner,collaborator,organization_member&per_page=100&page='+page);
    for(const r of batch) {
      if(!r.permissions?.push||!r.has_issues||r.archived) continue;
      if(!validRepo.test(r.full_name)) fail('Invalid repository');
      const result=request('search/issues?q='+encodeURIComponent('repo:'+r.full_name+' is:issue in:title "['+code+']"'));
      if(result.incomplete_results||result.total_count>result.items.length) fail('Incomplete search. Specify owner/repo');
      for(const i of result.items) if(i.title.startsWith('['+code+'] ')) matches.push(r.full_name);
    }
    if(batch.length<100) break;
  }
  if(matches.length!==1) fail('Missing or ambiguous task. Specify owner/repo and verify the Issue');
  return matches[0];
}
export function runTask(args) {
  if(args.length===2 && args[0]==='claim' && validCode.test(args[1].toUpperCase())) {
    const code=args[1].toUpperCase();
    args=['claim',resolveCode(code),code];
  }
  const [action,repo,raw,token,...extra]=args;
  if(!validRepo.test(repo)||['.','..'].includes(repo.split('/')[1])||extra.length) fail('Use task init|list|next|claim|heartbeat|release owner/repo [CODE] [SESSION]');
  const root='repos/'+repo;
  const info=api(root);
  if(!info.permissions?.push&&action!=='list') fail('Repository write permission required');
  const file=root+'/contents/'+path;
  const store={
    read() {
      const f=api(file+'?ref=kei%2Fclaims');
      return {sha:f.sha,state:JSON.parse(Buffer.from(f.content,'base64').toString())};
    },
    put(sha,state) {
      api(file,{branch,sha,message:'Kei: '+action+' task ledger',content:Buffer.from(JSON.stringify(state,null,2)+'\n').toString('base64')},'PUT');
    }
  };
  if(action==='init'&&!raw&&!token) {
    if(!api(root+'/git/ref/heads/'+branch,null,'GET',true)){
      const base=api(root+'/commits/'+encodeURIComponent(info.default_branch));
      api(root+'/git/refs',{ref:'refs/heads/'+branch,sha:base.sha},'POST');
    }
    if(!api(file+'?ref=kei%2Fclaims',null,'GET',true)) store.put(undefined,{schema:1,revision:randomUUID(),claims:[]});
    return store.read().state;
  }
  const snapshot=store.read(), code=raw?.toUpperCase();
  if(action==='list'&&!raw&&!token) return snapshot.state.claims.map(c=>({...c,stale:Date.now()-Date.parse(c.updated)>7200000}));
  if(['heartbeat','release'].includes(action)&&validCode.test(code)&&token)
    return save(store,snapshot,action,{code},token);
  if(!((action==='claim'&&code)||(action==='next'&&!raw))||token) fail('Invalid task arguments');
  const issues=[];
  for(let page=1;;page++){
    const batch=api(root+'/issues?state=open&per_page=100&page='+page);
    issues.push(...batch);
    if(batch.length<100) break;
  }
  const closed=n=>{const d=api(root+'/issues/'+n);return d.state==='closed'&&!d.pull_request&&d.state_reason!=='not_planned'};
  const item=select(issues,snapshot.state.claims,code,closed);
  const latest=api(root+'/issues/'+item.issue);
  const checked=select([latest],snapshot.state.claims,item.code,closed);
  if(JSON.stringify(checked)!==JSON.stringify(item)) fail('Issue changed. Retry.');
  const session=randomUUID();
  const state=save(store,snapshot,'claim',item,session);
  return {...state.claims.find(c=>c.session===session),repo,claimed:true,workStarted:false};
}
