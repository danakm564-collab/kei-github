import {recover,recoveryUsage} from './recover.mjs';
import {parse,plan,validate,scheduler} from './plan.mjs';
import {save,transition,replayClaim} from './ledger.mjs';
import {projectIndex,resolveIndexedCode,compactResult,progressReport} from './efficiency.mjs';
import {isDeepStrictEqual} from 'node:util';
import {randomUUID,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

export {save,transition};
const branch='kei/claims', path='.kei/claims.json';
const validCode=/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/;
const validRepo=/^[\w-]+\/[\w.-]+$/;
const fail=message=>{throw Error(message)};
const stateFor=claims=>({schema:1,revision:'snapshot',claims});
export function task(issue) {
  if(issue.state!=='open')return;
  const row=parse(issue);
  return row&&toItem(row);
}
const toItem=row=>({code:row.code,issue:row.n,scope:row.scope,deps:row.deps.map(n=>'#'+n),dependencies:row.dependencies,ready:!row.flags.length,priority:row.priority});
export function completed(d){return d.state==='closed'&&!d.pull_request&&d.state_reason==='completed';}
// Compatibility adapter for callers with an explicit legacy completion predicate.
export function select(issues,claims,requested,closed) {
  if(requested&&!validCode.test(requested))fail('Invalid code');
  const all=[...issues],present=new Set(issues.map(x=>x.number));
  if(closed)for(const i of issues)for(const n of parse(i)?.deps??[]){
    if(!present.has(n)&&closed(String(n))){present.add(n);all.push({number:n,title:'Closed dependency',labels:[],assignees:[],state:'closed',state_reason:'completed'});}
  }
  const result=scheduler({issues:all,ledger:stateFor(claims)});
  const row=result.eligible.find(t=>!requested||t.code===requested);
  if(!row)fail('No eligible task: check scope, ready label, dependencies, gates and active claims');
  return toItem(row);
}
function api(endpoint,data,method='GET',missing=false) {
  const r=spawnSync('gh',['api','--hostname','github.com','--method',method,endpoint,...(data?['--input','-']:[])],
    {encoding:'utf8',input:data?JSON.stringify(data):undefined,timeout:30000,maxBuffer:16*1024*1024,env:{...process.env,GH_PROMPT_DISABLED:'1'}});
  if(r.error||r.status!==0) {
    if(missing&&/HTTP 404/.test(r.stderr||'')) return null;
    const e=Error('GitHub request failed or conflicting update. Check gh auth and re-read claims. Do not start work.');
    // A 409 response is an explicit conflict, not a timeout or opaque 422.
    if(!r.error&&/HTTP 409\b/.test(r.stderr||''))e.status=409;
    throw e;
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
// Search narrowly for explicit codes; include closed Issues to detect duplicates.
function exactIssue(root,repo,code,request){
  const q='repo:'+repo+' is:issue in:title "['+code+']"';
  const result=request('search/issues?q='+encodeURIComponent(q));
  if(result.incomplete_results||result.total_count>result.items.length)fail('Incomplete task search; refresh');
  const matches=result.items.filter(i=>typeof i.title==='string'&&i.title.startsWith('['+code+'] ')&&!i.pull_request);
  if(matches.length!==1||!Number.isSafeInteger(matches[0]?.number)||matches[0].number<1||matches[0].repository_url&&matches[0].repository_url.toLowerCase()!==('https://api.github.com/'+root).toLowerCase())fail('Missing or ambiguous task code');
  const issue=request(root+'/issues/'+matches[0].number);
  if(issue.number!==matches[0].number||!issue.title?.startsWith('['+code+'] ')||issue.pull_request)fail('Issue identity changed');
  return issue;
}
function loadQueue(root,repo,code,request,baseline={},knownIssue){
  const issues=[];
  if(code){
    const target=knownIssue?request(root+'/issues/'+knownIssue):exactIssue(root,repo,code,request);
    if(knownIssue&&target.number!==knownIssue||!target.title?.startsWith('['+code+'] ')||target.pull_request)fail('Issue identity changed');
    issues.push(target);
  }
  else for(let page=1;;page++){
    const batch=request(root+'/issues?state=all&sort=created&direction=asc&per_page=100&page='+page);
    issues.push(...batch);
    if(batch.length<100)break;
  }
  const byNumber=new Map(issues.map(i=>[i.number,i]));
  if(byNumber.size!==issues.length)fail('Issue list changed. Refresh.');
  // Load only the reachable dependency graph; avoid repeat requests.
  for(const i of byNumber.values())for(const n of new Set([...(parse(i)?.deps??[]),...(baseline[i.number]??[]).map(d=>d.issue)])){
    if(byNumber.has(n))continue;
    const d=request(root+'/issues/'+n);
    if(d.number!==n)fail('Dependency mismatch');
    byNumber.set(n,d);
  }
  return [...byNumber.values()];
}
// A CLEAR or changed dependency is never authorized by the issue body itself.
// Fetch only explicitly linked comments; owner identity and issue URL must match.
export function verifiedApprovals(issues,root,info,request){
  const result=[];
  for(const issue of issues){
    const row=parse(issue);
    if(!row)continue;
    for(const [type,field] of [['gate-clear','gate-evidence'],['dependency-change','dependency-evidence']]){
      const evidence=type==='gate-clear'?row.gateEvidence:row.dependencyEvidence;
      const m=/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d*)#issuecomment-([1-9]\d*)$/.exec(evidence??'');
      if(!m||m[1].toLowerCase()!==root.slice(6).toLowerCase()||Number(m[2])!==issue.number)continue;
      const id=m[3];
      const c=request(root+'/issues/comments/'+id);
      if(String(c.id)!==id||c.html_url!==evidence||c.issue_url?.toLowerCase()!==('https://api.github.com/'+root+'/issues/'+issue.number).toLowerCase()||c.author_association!=='OWNER'||
        (info.owner?.type==='User'&&c.user?.id!==info.owner.id))continue;
      try{
        const record=JSON.parse(c.body);
        if(record.type===type&&record.issue===issue.number)
          result.push({...record,evidence,verified:true});
      }catch{/* unrelated prose grants nothing */}
    }
  }
  return result;
}
export function runTask(input,{request=api,home}={}) {
  let args=[...input],full=false,operationId,indexed;
  if(args.includes('--full')){full=true;args=args.filter(x=>x!=='--full');}
  const op=args.indexOf('--operation');
  if(op>=0){operationId=args[op+1];if(!operationId)fail('Expected operation ID');args.splice(op,2);}
  if(args[0]==='index')return projectIndex(args.slice(1),request,{home});
  if(args.length===2&&args[0]==='claim'&&validCode.test(args[1].toUpperCase())){
    const code=args[1].toUpperCase();
    indexed=resolveIndexedCode(code,request,{home,details:true});
    if(!indexed)fail('No verified prefix mapping. Use task index set PREFIX OWNER/REPO or specify exact owner/repo');
    args=['claim',indexed.repo,code];
  }
  const [action,repo,raw,token,...extra]=args;
  if(!validRepo.test(repo)||['.','..'].includes(repo.split('/')[1])||(action!=='recover'&&extra.length))fail('Use task init|list|plan|next|claim|heartbeat|release owner/repo [CODE] [SESSION]');
  const root='repos/'+repo, info=indexed?.info??request(root);
  if(info.full_name?.toLowerCase()!==repo.toLowerCase()||info.archived)fail('Repository identity or status changed');
  let session;
  if(operationId!==undefined){
    if(!/^[\w.-]{1,128}$/.test(operationId))fail('Invalid operation ID');
    if(!['claim','next','heartbeat','release'].includes(action))fail('Operation ID unsupported for this action');
    const actor=request('user');
    if(!Number.isSafeInteger(actor.id)||actor.id<1)fail('Verify authenticated actor');
    operationId=createHash('sha256').update(JSON.stringify([actor.id,repo.toLowerCase(),operationId])).digest('hex');
    session=createHash('sha256').update('claim:'+operationId).digest('hex');
  }
  if(!info.permissions?.push&&!['list','plan','status'].includes(action))fail('Repository write permission required');
  const file=root+'/contents/'+path;
  const store={
    read(){const f=request(file+'?ref=kei%2Fclaims');return {sha:f.sha,state:JSON.parse(Buffer.from(f.content,'base64').toString())};},
    put(sha,state){request(file,{branch,sha,message:action==='recover'?'Kei: owner confirms stopped session and authorizes release of '+raw.toUpperCase():'Kei: '+action+' task ledger',content:Buffer.from(JSON.stringify(state,null,2)+'\n').toString('base64')},'PUT');}
  };
  if(action==='recover'){if(!raw)fail(recoveryUsage);return recover({repo,info,code:raw.toUpperCase(),args:args.slice(3),store,request});}
  if(action==='init'&&!raw&&!token){
    if(!request(root+'/git/ref/heads/'+branch,null,'GET',true)){
      const base=request(root+'/commits/'+encodeURIComponent(info.default_branch));
      request(root+'/git/refs',{ref:'refs/heads/'+branch,sha:base.sha},'POST');
    }
    if(!request(file+'?ref=kei%2Fclaims',null,'GET',true))store.put(undefined,{schema:1,revision:randomUUID(),claims:[]});
    return store.read().state;
  }
  const snapshot=store.read(),code=raw?.toUpperCase();
  validate(snapshot.state);
  if(action==='list'&&!raw&&!token)return compactResult(action,snapshot.state.claims.map(c=>({...c,stale:Date.now()-Date.parse(c.updated)>7200000})),{full});
  if(['heartbeat','release'].includes(action)&&validCode.test(code)&&token){
    const state=save(store,snapshot,action,{code},token,{operationId});
    return compactResult(action,state,{full,code,session:token,operationId});
  }
  if(!((action==='claim'&&validCode.test(code))||(['next','plan','status'].includes(action)&&!raw))||token)fail('Invalid task arguments');
  function inspect(snap,requested,knownIssue){
    const issues=loadQueue(root,repo,requested,request,snap.state.dependencyBaseline,knownIssue);
    const approvals=verifiedApprovals(issues,root,info,request);
    return {issues,ledger:snap.state,approvals};
  }
  // Stable IDs prove an existing operation; never schedule a second task for a replay.
  if(session&&['claim','next'].includes(action)){
    const own=snapshot.state.claims.find(c=>c.session===session);
    const receiptId=createHash('sha256').update(JSON.stringify(['operation',operationId])).digest('hex');
    if(snapshot.state.receipts?.some(r=>r.id===receiptId)){
      if(!own||(code&&own.code!==code))fail('Prior operation is no longer active or belongs to another task');
      const state=replayClaim(store,own.code,session,{operationId});
      if(!state)fail('Claim receipt changed. Refresh.');
      const fresh=inspect({state:{...state,claims:state.claims.filter(c=>c.session!==session)}},own.code);
      const t=scheduler(fresh).eligible.find(t=>t.code===own.code);
      if(!t||t.n!==own.issue||!isDeepStrictEqual(t.scope,own.scope)||!isDeepStrictEqual(t.dependencies,state.dependencyBaseline?.[own.issue]))fail('Claim requirements changed. Reconcile before work');
      const final=replayClaim(store,own.code,session,{operationId});
      if(!final)fail('Claim changed. Reconcile before work');
      return {...final.claims.find(c=>c.session===session),repo,claimed:true,replayed:true,workStarted:false};
    }
  }
  const context=inspect(snapshot,action==='claim'?code:undefined,indexed?.issueNumber);
  if(action==='plan'||action==='status'){
    if(store.read().sha!==snapshot.sha)fail('Claims changed. Refresh.');
    const result=plan(context);
    if(action==='status')return compactResult(action,progressReport(context.issues,snapshot.state.claims,{full,coverage:'repository issue snapshot',plan:result}),{full});
    return compactResult(action,result,{full});
  }
  const selected=scheduler(context).eligible.find(t=>!code||t.code===code);
  if(!selected)fail('No eligible task: check scope, ready label, dependencies, gates and active claims');
  const item=toItem(selected);
  item.dependencyBaseline={[item.issue]:selected.dependencies};
  if(context.approvals.some(a=>a.type==='dependency-change'&&a.issue===item.issue))item.approvedDependencyChanges=[item.issue];
  function revalidate(snap){
    const fresh=inspect(snap,item.code);
    const current=scheduler(fresh).eligible.find(t=>t.code===item.code);
    return !!current&&isDeepStrictEqual(toItem(current),toItem(selected));
  }
  if(!revalidate(snapshot))fail('Issue or dependencies changed. Refresh.');
  session??=randomUUID();
  const state=save(store,snapshot,'claim',item,session,{operationId,revalidate});
  const own=state.claims.find(c=>c.session===session);
  if(!own||!revalidate({state:{...state,claims:state.claims.filter(c=>c.session!==session)}}))fail('Claim recorded but live task changed. Reconcile before work');
  const final=replayClaim(store,own.code,session,{operationId});
  if(!final)fail('Claim changed. Reconcile before work');
  return {...final.claims.find(c=>c.session===session),repo,claimed:true,workStarted:false};
}
