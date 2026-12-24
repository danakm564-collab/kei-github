import { spawnSync } from 'node:child_process';
function run(args) {
  const result=spawnSync('gh',args,{encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024,windowsHide:true,env:{...process.env,GH_PROMPT_DISABLED:'1',GH_HOST:'github.com'}});
  if(result.error || result.status!==0) throw Error('GitHub read failed. Check gh authentication, selected account, repository permissions and network.');
  try { return JSON.parse(result.stdout); } catch { throw Error('Invalid GitHub response'); }
}
const read=(endpoint)=>run(['api','--hostname','github.com','--method','GET',endpoint]);
export function identity() { const x=read('user'); return {login:x.login,id:x.id}; }
export function repositories() {
  const xs=read('user/repos?per_page=30&sort=updated&affiliation=owner,collaborator,organization_member');
  return {items:xs.map(x=>({repository:x.full_name,private:x.private,default_branch:x.default_branch,permissions:x.permissions})),limit:30};
}
export function repoStatus(repo) {
  if(typeof repo!=='string'||! /^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repo)||repo.split('/').some(x=>x==='.'||x==='..')) throw Error('Select an exact owner/repository');
  const x=read('repos/'+repo);
  const branch=read('repos/'+repo+'/branches/'+encodeURIComponent(x.default_branch));
  return {repository:x.full_name,private:x.private,default_branch:x.default_branch,sha:branch.commit.sha,permissions:x.permissions};
}
export function login() {
  const x=spawnSync('gh',['auth','login','--hostname','github.com','--web'],{stdio:'inherit',windowsHide:true});
  if(x.error||x.status!==0) throw Error('GitHub authentication not completed');
  return identity();
}
