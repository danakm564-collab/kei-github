// Single read-only scheduler for planning, selecting and claiming.
const codeRE=/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const fail=m=>{throw Error(m)};
const pathOK=x=>typeof x==='string'&&/^[-\w./]+$/.test(x)&&
  x.split('/').every(p=>p&&p!=='.'&&p!=='..'&&p.toLowerCase()!=='.git');
export const validScope=scope=>Array.isArray(scope)&&scope.length>0&&
  scope.every(pathOK)&&new Set(scope).size===scope.length;
export const overlap=(a,b)=>a.some(x=>b.some(y=>x==='*'||y==='*'||x===y||x.startsWith(y+'/')||y.startsWith(x+'/')));
const kinds=['implementation','contract','integration','activation'];
const priorities=['p0','p1','p2','p3'];
const holdLabels=['blocked','in-progress','in progress','review','done','hold','on hold','paused','read-only','do not start'];
const labelsOf=i=>new Set((Array.isArray(i?.labels)?i.labels:[]).map(l=>(l?.name??l)).filter(l=>typeof l==='string').map(l=>l.trim().toLowerCase()));

function lines(body){
  // Ignore fenced code and quoted narrative, not current top-level metadata.
  const result=[];
  let fence=null;
  for(const line of (typeof body==='string'?body.replace(/<!--[\s\S]*?(?:-->|$)/g,''):'').split(/\r?\n/)){
    const marker=/^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if(marker&&(!fence||marker[0]===fence[0]&&marker.length>=fence.length)){
      fence=fence?null:marker;continue;
    }
    if(!fence&&!/^\s*>/.test(line))result.push(line);
  }
  return result;
}
function fields(body,name){
  const key=name+':';
  return body.filter(x=>x.toLowerCase().startsWith(key)).map(x=>x.slice(key.length).trim());
}
function parseDependency(raw){
  const match=/^(?:(implementation|contract|integration|activation):\s*)?#([1-9]\d*)$/i.exec(raw);
  if(!match||!positive(Number(match[2])))return;
  return {issue:Number(match[2]),kind:(match[1]??'implementation').toLowerCase()};
}
function canonicalDeps(items){
  if(!Array.isArray(items)||items.some(d=>!d||!positive(d.issue)||!kinds.includes(d.kind)))fail('Invalid dependency baseline');
  const unique=new Map(items.map(d=>[d.kind+':'+d.issue,{issue:d.issue,kind:d.kind}]));
  return [...unique.values()].sort((a,b)=>a.issue-b.issue||kinds.indexOf(a.kind)-kinds.indexOf(b.kind));
}
const sameDeps=(a,b)=>JSON.stringify(canonicalDeps(a))===JSON.stringify(canonicalDeps(b));
const hasDep=(items,dep)=>items.some(d=>d.issue===dep.issue&&d.kind===dep.kind);
const validEvidence=x=>typeof x==='string'&&/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/[1-9]\d*#issuecomment-[1-9]\d*$/.test(x);

export function parse(i){
  const code=/^\[([^\]]+)\] /.exec(i?.title??'')?.[1];
  if(!codeRE.test(code)||i?.pull_request)return;
  const body=lines(i.body), s=fields(body,'scope'), d=fields(body,'depends-on');
  const scope=s.length===1?s[0].split(',').map(x=>x.trim().replace(/\/$/,'')):[];
  const rawDeps=d.flatMap(line=>line.split(',').map(x=>x.trim())), parsedDeps=rawDeps.map(parseDependency);
  const dependencies=canonicalDeps(parsedDeps.filter(Boolean));
  const labels=labelsOf(i), flags=[];
  if(!validScope(scope))flags.push('scope?');
  if(d.length>1||parsedDeps.some(x=>!x)||
     body.some(x=>/^\s*depends[ _-]*on\b/i.test(x)&&!/^depends-on:/i.test(x)))flags.push('dependencies?');
  if(!Array.isArray(i.assignees)||i.assignees.length)flags.push('assignment');
  if(!labels.has('ready'))flags.push('not-ready');
  if(holdLabels.some(x=>labels.has(x)))flags.push('hold');

  const gates=fields(body,'gate'), gate=gates[0]?.toUpperCase();
  const gateEvidence=fields(body,'gate-evidence'),gateIds=fields(body,'gate-id'),gateId=gateIds[0];
  const dependencyEvidence=fields(body,'dependency-evidence');
  if(gates.length>1||gates.length===1&&!['STOP','HOLD','CLEAR'].includes(gate)||
     gateEvidence.length>1||gateIds.length>1||body.some(x=>/^\s*gate(?:[ _-]*(?:evidence|id))?\s*:/i.test(x)&&!/^gate(?:-evidence|-id)?:/i.test(x)))flags.push('gate?');
  if(gate==='STOP'||gate==='HOLD')flags.push('gate:'+gate.toLowerCase());
  const legacyGate=body.some(x=>/^\s*(STOP|HOLD|DO NOT START)\s*$/i.test(x));
  if(legacyGate&&gate!=='CLEAR')flags.push('gate?');
  if(gate==='CLEAR'&&(gateEvidence.length!==1||!validEvidence(gateEvidence[0])||gateIds.length!==1||!/^[A-Za-z0-9][A-Za-z0-9_.-]{5,127}$/.test(gateId??'')))flags.push('gate-clear?');
  if(dependencyEvidence.length>1)flags.push('dependencies?');
  const priorityFields=fields(body,'priority').map(x=>x.toLowerCase());
  const ranks=priorities.filter(p=>labels.has(p));
  if(ranks.length>1||priorityFields.length>1||body.some(x=>/^\s*priority\s*:/i.test(x)&&!/^priority:/i.test(x))||
    priorityFields.length===1&&(!priorities.includes(priorityFields[0])||ranks.length===1&&ranks[0]!==priorityFields[0]))flags.push('priority?');
  const rank=priorities.indexOf(ranks[0]??priorityFields[0]);
  return {code,n:i.number,scope,deps:[...new Set(dependencies.map(x=>x.issue))],dependencies,
    flags,priority:rank<0?4:rank,queued:labels.has('ready'),gate,gateId,gateEvidence:gateEvidence[0],
    dependencyEvidence:dependencyEvidence[0],createdAt:Number.isFinite(Date.parse(i.created_at))?Date.parse(i.created_at):null};
}
export function validate(ledger){
  if(ledger?.schema!==1||typeof ledger.revision!=='string'||!ledger.revision||!Array.isArray(ledger.claims))fail('Invalid ledger');
  const seen=new Set();
  for(const c of ledger.claims){
    // Historical wildcard claims remain blocking; no new task can request one.
    if(!codeRE.test(c?.code)||!positive(c.issue)||typeof c.session!=='string'||!c.session||!Number.isFinite(Date.parse(c.updated))||
       !Array.isArray(c.scope)||!c.scope.length||!c.scope.every(x=>x==='*'||pathOK(x))||
       [c.code,c.issue,'s:'+c.session].some(x=>seen.has(x)))fail('Invalid ledger: invalid or duplicate claim');
    seen.add(c.code).add(c.issue).add('s:'+c.session);
  }
  if(ledger.dependencyBaseline!==undefined){
    const baseline=ledger.dependencyBaseline;
    if(!baseline||typeof baseline!=='object'||Array.isArray(baseline)||
       Object.keys(baseline).some(k=>!positive(Number(k))||String(Number(k))!==k))fail('Invalid dependency baseline');
    for(const deps of Object.values(baseline))canonicalDeps(deps);
  }
  return ledger.claims;
}
function completed(i){
  return !!i&&i.state==='closed'&&!i.pull_request&&i.state_reason==='completed';
}
function approved(approvals,type,t,evidence,before,after){
  if(!validEvidence(evidence))return false;
  return approvals.some(a=>{
    if(a?.verified!==true||a.type!==type||a.issue!==t.n||a.evidence!==evidence)return false;
    if(type==='gate-clear')return a.gateId===t.gateId;
    try{return sameDeps(a.before,before)&&sameDeps(a.after,after)}catch{return false}
  });
}
function preserveRequirements(t,previous,approvals){
  if(previous===undefined)return t;
  const before=canonicalDeps(previous), after=t.dependencies;
  if(before.every(d=>hasDep(after,d))||approved(approvals,'dependency-change',t,t.dependencyEvidence,before,after))return t;
  const dependencies=canonicalDeps([...before,...after]);
  return {...t,dependencies,deps:[...new Set(dependencies.map(d=>d.issue))],flags:[...t.flags,'dependency-change?']};
}
function findCycles(tasks){
  // Tarjan SCC — report every member including self-loops.
  let index=0;
  const indices=new Map(),low=new Map(),stack=[],active=new Set(),cycles=new Set();
  function visit(n){
    indices.set(n,index);low.set(n,index++);stack.push(n);active.add(n);
    for(const x of tasks.get(n).deps){
      if(!tasks.has(x))continue;
      if(!indices.has(x)){visit(x);low.set(n,Math.min(low.get(n),low.get(x)));}
      else if(active.has(x))low.set(n,Math.min(low.get(n),indices.get(x)));
    }
    if(low.get(n)===indices.get(n)){
      const component=[];let x;
      do{x=stack.pop();active.delete(x);component.push(x)}while(x!==n);
      if(component.length>1||tasks.get(n).deps.includes(n))for(const x of component)cycles.add(x);
    }
  }
  for(const n of tasks.keys())if(!indices.has(n))visit(n);
  return [...cycles].sort((a,b)=>a-b);
}
// A path-prefix index avoids comparing every disjoint task pair. Exact task
// sets cover ancestors and subtree sets cover descendants; a Set deduplicates
// tasks that overlap through more than one declared path.
function scopeIndex(){
  const node=()=>({children:new Map(),exact:new Set(),subtree:new Set()});
  const root=node();
  return {
    add(t){
      for(const scope of t.scope){
        let n=root;
        for(const part of scope.split('/')){
          if(!n.children.has(part))n.children.set(part,node());
          n=n.children.get(part);n.subtree.add(t);
        }
        n.exact.add(t);
      }
    },
    matches(scope){
      const found=new Set();
      for(const path of scope){
        let n=root;
        for(const part of path.split('/')){
          n=n.children.get(part);
          if(!n)break;
          for(const t of n.exact)found.add(t);
        }
        if(n)for(const t of n.subtree)found.add(t);
      }
      return found;
    }
  };
}
export function scheduler({issues,ledger,previousDependencies=ledger?.dependencyBaseline,approvals=[]}){
  const claims=validate(ledger),all=new Map(),tasks=new Map(),codes=new Map(),parsed=new Map();
  if(!Array.isArray(issues)||!Array.isArray(approvals))fail('Invalid scheduler snapshot');
  for(const i of issues){
    if(!positive(i?.number)||all.has(i.number))fail('Duplicate or inconsistent issue snapshot');
    all.set(i.number,i);
    let t=parse(i);if(!t)continue;
    if(codes.has(t.code))fail('Duplicate code '+t.code);
    codes.set(t.code,i.number);parsed.set(i.number,t);
    if(i.state==='open'){
      const before=previousDependencies instanceof Map?previousDependencies.get(t.n):previousDependencies?.[t.n];
      t=preserveRequirements(t,before,approvals);
      tasks.set(i.number,t);
    }
  }
  const cycles=findCycles(tasks),cycleSet=new Set(cycles);
  const rows=[],possible=[],impact=new Map();
  const claimedIssues=new Set(claims.map(c=>c.issue)), claimedCodes=new Set(claims.map(c=>c.code));
  const rowMap=new Map();
  for(const t of tasks.values()){
    const blockers=[...t.flags];
    if(t.gate==='CLEAR'&&!approved(approvals,'gate-clear',t,t.gateEvidence))blockers.push('gate-clear?');
    if(cycleSet.has(t.n))blockers.push('cycle');
    for(const dep of t.dependencies){
      const n=dep.issue,x=all.get(n),reasons=[];
      if(!x||x.pull_request)reasons.push('unknown');
      else if(!completed(x))reasons.push(x.state==='open'?'open':'not-completed');
      else if(dep.kind!=='implementation'&&!labelsOf(x).has('kei:'+dep.kind))reasons.push('stage-unproven');
      if(claimedIssues.has(n)||claimedCodes.has(parsed.get(n)?.code))reasons.push('claimed');
      if(reasons.length){
        blockers.push('#'+n+(dep.kind==='implementation'?'':':'+dep.kind)+'='+reasons.join('+'));
        if(t.queued){
          if(!impact.has(n))impact.set(n,new Set());
          impact.get(n).add(t.n);
        }
      }
    }
    for(const c of claims)if(c.issue===t.n||c.code===t.code||overlap(c.scope,t.scope))blockers.push('lock:'+c.code);
    const row={code:t.code,queued:t.queued,blockers:[...new Set(blockers)],eligible:!blockers.length};
    rows.push(row);rowMap.set(t.code,row);
    if(!blockers.length)possible.push(t);
  }
  // Prefer priority, then tasks that unblock others; avoid large scopes
  // occupying all slots at equal priority/impact. Age breaks ties fairly.
  const scopes=scopeIndex();
  for(const t of possible)scopes.add(t);
  const conflicts=new Map(possible.map(t=>[t.n,scopes.matches(t.scope).size-1]));
  possible.sort((a,b)=>a.priority-b.priority||(impact.get(b.n)?.size??0)-(impact.get(a.n)?.size??0)||
    conflicts.get(a.n)-conflicts.get(b.n)||(a.createdAt??Infinity)-(b.createdAt??Infinity)||a.n-b.n);
  return {eligible:possible,rows,rowMap,cycles,inspectDependencies:[...impact].map(([issue,waiting])=>({issue,waiting:waiting.size})).sort((a,b)=>b.waiting-a.waiting||a.issue-b.issue)};
}
export function plan(input,prefix=''){
  const s=scheduler(input);
  const match=t=>!prefix||t.code.startsWith(prefix+'-');
  const rows=s.rows.filter(match);
  // Batch is a suggestion, not a different eligibility rule. Explicit
  // claims may select another eligible row after live safety checks.
  const batch=[],scopes=scopeIndex(),ranks=new Map();
  for(const t of s.eligible.filter(match)){
    const conflicts=[...scopes.matches(t.scope)].sort((a,b)=>ranks.get(a)-ranks.get(b));
    if(conflicts.length)s.rowMap.get(t.code).batchConflict=conflicts[0].code;
    else {ranks.set(t,batch.length);batch.push(t);scopes.add(t)}
  }
  return {advisoryOnly:true,queued:rows.filter(r=>r.queued).length,checkFirst:batch.map(x=>x.code),
    inspectDependencies:s.inspectDependencies,cycles:s.cycles,rows};
}
