import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {validate} from './plan.mjs';

const fail=message=>{throw Error(message)};
export const recoveryUsage='task recover OWNER/REPO CODE [SESSION LEDGER_SHA --confirm-stopped --approve-release]';

function checkOwner(repo,info,request){
  const actor=request('user');
  if(!info.permissions?.push || info.full_name?.toLowerCase()!==repo.toLowerCase() ||
     !Number.isSafeInteger(actor.id)||actor.id<=0||!actor.login)
    fail('Verify authenticated owner and repository write access');
  const owner=info.owner;
  if(owner?.type==='User'&&owner.id===actor.id)return actor.login;
  if(owner?.type==='Organization'&&owner.login?.toLowerCase()===repo.split('/')[0].toLowerCase()){
    const member=request('user/memberships/orgs/'+owner.login);
    if(member.state==='active'&&member.role==='admin'&&member.user?.id===actor.id&&
       Number.isSafeInteger(owner.id)&&member.organization?.id===owner.id)return actor.login;
  }
  fail('Recovery requires the authenticated repository owner or active organization owner');
}

// Release only. Never assign work, close the Issue or infer permission from elapsed time.
export function recover({repo,info,code,args,store,request}){
  const preview=args.length===0;
  const [session,sha,stopped,approved]=args;
  if(!/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/.test(code)||
     (!preview&&(args.length!==4||!session||!sha||stopped!=='--confirm-stopped'||approved!=='--approve-release')))
    fail(recoveryUsage);
  const actor=checkOwner(repo,info,request);
  const snapshot=store.read();
  const entry=validate(snapshot.state).find(c=>c.code===code);
  if(!entry)fail('No matching claim. Check current state before any further action.');
  if(!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(snapshot.sha))fail('Invalid ledger SHA');
  if(!preview&&(session!==entry.session||sha!==snapshot.sha))fail('Claim or ledger changed. Inspect again.');
  const issue=request('repos/'+repo+'/issues/'+entry.issue);
  if(issue.pull_request||issue.number!==entry.issue||!issue.title?.startsWith('['+code+'] '))
    fail('Claim does not match the current Issue');
  const target={repo,actor,code,issue:entry.issue,session:entry.session};
  if(preview)return {...target,preview:true,ledgerSha:snapshot.sha,updated:entry.updated,scope:entry.scope,
    required:'Verify the session stopped, checkpoint and approval before release. '+recoveryUsage};
  const next={...snapshot.state,revision:randomUUID(),claims:snapshot.state.claims.filter(c=>c!==entry)};
  try{
    store.put(snapshot.sha,next);
    const fresh=store.read();
    validate(fresh.state);
    if(!isDeepStrictEqual(fresh.state,next))fail('Changed ledger');
  }catch{
    fail('Recovery unconfirmed. Re-read the ledger and history. Do not retry automatically or start work.');
  }
  return {...target,released:true,revision:next.revision,workStarted:false};
}
