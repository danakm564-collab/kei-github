import {recover,recoveryUsage} from './recover.mjs';
import {parse,plan,validate,overlap} from './plan.mjs';
import {isDeepStrictEqual} from 'node:util';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const branch='kei/claims', path='.kei/claims.json';
const validCode=/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/;
const validRepo=/^[\w-]+\/[\w.-]+$/;
const fail=message=>{throw Error(message)};
export function task(issue) {
  if(issue.state!=='open')return;
  const row=parse(issue);
  if(!row)return;
  return {code:row.code,issue:row.n,scope:row.flags.includes('scope?')?['*']:row.scope,
    deps:row.deps.map(n=>'#'+n),ready:row.flags.every(x=>x==='scope?'),priority:row.priority};
}
export function completed(d){
  return d.state==='closed'&&!d.pull_request&&d.state_reason==='completed';
}
export function select(issues,claims,requested,closed) {
  const tasks=issues.map(task).filter(Boolean);
  if(requested&&!validCode.test(requested)) fail('Invalid code');
  for(const t of tasks.sort((a,b)=>a.priority-b.priority||a.issue-b.issue)) {
    if(requested&&t.code!==requested) continue;
    if(tasks.filter(x=>x.code===t.code).length!==1) fail('Duplicate code: '+t.code);
    if(!t.ready||!t.deps.every(d=>/^#[1-9]\d*$/.test(d)&&!claims.some(c=>c.issue===Number(d.slice(1)))&&closed(d.slice(1)))) continue;
    if(!claims.some(c=>c.code===t.code||c.issue===t.issue||overlap(c.scope,t.scope))) return t;
  }
  fail('No eligible task: check code, ready label, dependencies and active claims');
}
export function transition(state,action,item,session,now=new Date()) {
  validate(state);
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
  validate(fresh.state);
  const own=next.claims.find(c=>c.code===item.code);
  const actual=fresh.state.claims.find(c=>c.code===item.code);
  if(!isDeepStrictEqual(own,actual)||
    (!own&&fresh.state.revision!==next.revision)||
    (own&&fresh.state.claims.some(c=>c!==actual&&
       (overlap(c.scope,own.scope)||item.deps?.includes('#'+c.issue)))))
    fail('Concurrent change: re-read before work');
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
  if(!validRepo.test(repo)||['.','..'].includes(repo.split('/')[1])||(action!=='recover'&&extra.length)) fail('Use task init|list|plan|next|claim|heartbeat|release owner/repo [CODE] [SESSION]');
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
      api(file,{branch,sha,message:action==='recover'?'Kei: owner confirms stopped session and authorizes release of '+raw.toUpperCase():'Kei: '+action+' task ledger',content:Buffer.from(JSON.stringify(state,null,2)+'\n').toString('base64')},'PUT');
    }
  };
  if(action==='recover'){
    if(!raw)fail(recoveryUsage);
    return recover({repo,info,code:raw.toUpperCase(),args:args.slice(3),store,request:api});
  }
  if(action==='init'&&!raw&&!token) {
    if(!api(root+'/git/ref/heads/'+branch,null,'GET',true)){
      const base=api(root+'/commits/'+encodeURIComponent(info.default_branch));
      api(root+'/git/refs',{ref:'refs/heads/'+branch,sha:base.sha},'POST');
    }
    if(!api(file+'?ref=kei%2Fclaims',null,'GET',true)) store.put(undefined,{schema:1,revision:randomUUID(),claims:[]});
    return store.read().state;
  }
  const snapshot=store.read(), code=raw?.toUpperCase();
  validate(snapshot.state);
  if(action==='list'&&!raw&&!token) return snapshot.state.claims.map(c=>({...c,stale:Date.now()-Date.parse(c.updated)>7200000}));
  if(['heartbeat','release'].includes(action)&&validCode.test(code)&&token)
    return save(store,snapshot,action,{code},token);
  if(!((action==='claim'&&code)||(['next','plan'].includes(action)&&!raw))||token) fail('Invalid task arguments');
  const issues=[];
  for(let page=1;;page++){
    const batch=api(root+'/issues?state=open&sort=created&direction=asc&per_page=100&page='+page);
    issues.push(...batch);
    if(batch.length<100) break;
  }
  const byNumber=new Map(issues.map(i=>[i.number,i]));
  if(byNumber.size!==issues.length)fail('Issue list changed. Refresh.');
  const dependency=n=>{
    const d=api(root+'/issues/'+n);
    if(d.number!==Number(n))fail('Dependency mismatch');
    return d;
  };
  if(action==='plan'){
    for(const i of issues)for(const n of parse(i)?.deps??[]){
      if(!Number.isSafeInteger(n)||!n||byNumber.has(n))continue;
      const d=dependency(n);
      if(d.state!=='closed')fail('Queue changed. Refresh.');
      byNumber.set(n,d);
    }
    if(store.read().sha!==snapshot.sha)fail('Claims changed. Refresh.');
    return plan({issues:[...byNumber.values()],ledger:snapshot.state});
  }
  const closed=n=>{
    const d=dependency(n);
    return completed(d)&&!snapshot.state.claims.some(c=>c.code===parse(d)?.code);
  };
  const item=select(issues,snapshot.state.claims,code,n=>{
    if(!byNumber.has(+n))byNumber.set(+n,dependency(n));
    return completed(byNumber.get(+n));
  });
  const latest=api(root+'/issues/'+item.issue);
  const checked=select([latest],snapshot.state.claims,item.code,closed);
  if(JSON.stringify(checked)!==JSON.stringify(item)) fail('Issue changed. Retry.');
  const session=randomUUID();
  const state=save(store,snapshot,'claim',item,session);
  return {...state.claims.find(c=>c.session===session),repo,claimed:true,workStarted:false};
}
