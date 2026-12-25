import {spawnSync} from 'node:child_process';

// Only immutable commit IDs. Never execute external diff tools or hide missing history.
export function delta(base,head,cwd=process.cwd()){
  for(const sha of [base,head]) if(!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(sha)) throw Error('Use two full commit SHAs');
  function git(...args){
    const r=spawnSync('git',['--no-replace-objects',...args],{cwd,encoding:'utf8',timeout:15000,maxBuffer:8388608,env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}});
    if(r.status!==0||r.error||r.stdout.includes('\uFFFD')) throw Error('Incomplete history or invalid paths. Inspect full affected sources.');
    return r.stdout;
  }
  for(const sha of [base,head]) if(git('cat-file','-t',sha).trim()!=='commit') throw Error('Expected commit SHA');
  const raw=git('diff','--no-ext-diff','--no-textconv','--no-renames','--ignore-submodules=none','--name-only','-z',base,head,'--');
  return {base,head,paths:raw.split('\0').filter(Boolean),committedOnly:true};
}
