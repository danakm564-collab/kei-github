// Read-only dependency diagnostics. No authority to edit.
const codeRE=/^[A-Z][A-Z0-9]{1,11}-\d{3,9}$/;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const fail=m=>{throw Error(m)};
const pathOK=x=>typeof x==='string'&&/^[-\w./]+$/.test(x)&&x.split('/').every(p=>p&&p!=='.'&&p!=='..');
export const overlap=(a,b)=>a.some(x=>b.some(y=>x==='*'||y==='*'||x===y||x.startsWith(y+'/')||y.startsWith(x+'/')));
function fields(body,name){
 return (body??'').split(/\r?\n/).filter(x=>x.trim().toLowerCase().startsWith(name+':')).map(x=>x.slice(x.indexOf(':')+1).trim());
}
export function parse(i){
 const code=/^\[([^\]]+)\] /.exec(i.title)?.[1];
 if(!codeRE.test(code)||i.pull_request)return;
 const s=fields(i.body,'scope'), d=fields(i.body,'depends-on');
 const scope=s.length===1?s[0].split(',').map(x=>x.trim().replace(/\/$/,'')):[];
 const deps=d.flatMap(line=>line.split(',').map(x=>x.trim()));
 const labels=new Set(i.labels.map(l=>(l.name??l).trim().toLowerCase()));
 const flags=[];
 if(!scope.length||!scope.every(pathOK)) flags.push('scope?');
 if(d.length>1||deps.some(x=>!/^#[1-9]\d*$/.test(x)||!positive(Number(x.slice(1))))||
    (i.body??'').split(/\r?\n/).some(x=>/^\s*depends[ _-]*on\b/i.test(x)&&!/^depends-on:/i.test(x))) flags.push('dependencies?');
 if(!Array.isArray(i.assignees)||i.assignees.length)flags.push('assignment');
 if(!labels.has('ready'))flags.push('not-ready');
 if(['blocked','in-progress','in progress','review','done','hold','on hold','paused','read-only','do not start'].some(x=>labels.has(x)))flags.push('hold');
 if(/\b(STOP|HOLD|DO NOT START)\b/.test(i.body??''))flags.push('gate?');
 const rank=['p0','p1','p2','p3'].findIndex(x=>labels.has(x));
 return {code,n:i.number,scope,deps:[...new Set(deps.filter(x=>/^#[1-9]\d*$/.test(x)).map(x=>Number(x.slice(1))))],flags,priority:rank<0?4:rank,queued:labels.has('ready')};
}
export function validate(ledger){
 if(ledger?.schema!==1||typeof ledger.revision!=='string'||!ledger.revision||!Array.isArray(ledger.claims))fail('Invalid ledger');
 const seen=new Set();
 for(const c of ledger.claims){
  if(!codeRE.test(c.code)||!positive(c.issue)||typeof c.session!=='string'||!c.session||!Number.isFinite(Date.parse(c.updated))||
     !Array.isArray(c.scope)||!c.scope.length||!c.scope.every(x=>x==='*'||pathOK(x))||
     [c.code,c.issue,'s:'+c.session].some(x=>seen.has(x)))fail('Invalid ledger: invalid or duplicate claim');
  seen.add(c.code).add(c.issue).add('s:'+c.session);
 }
 return ledger.claims;
}
export function plan({issues,ledger},prefix=''){
 const claims=validate(ledger), all=new Map(),tasks=new Map(),codes=new Map();
 for(const i of issues){
  if(!positive(i.number)||all.has(i.number))fail('inconsistent issue snapshot');
  all.set(i.number,i);
  const t=parse(i);if(!t)continue;
  if(codes.has(t.code))fail('duplicate code '+t.code);
  codes.set(t.code,i.number);
  if(i.state==='open')tasks.set(i.number,t);
 }
 const active=new Set(),visited=new Set(),cycles=new Set();
 function visit(n,stack=[]){
  if(active.has(n)){for(const x of stack.slice(stack.indexOf(n)))cycles.add(x);return}
  if(visited.has(n)||!tasks.has(n))return;
  active.add(n);
  for(const x of tasks.get(n).deps)visit(x,[...stack,n]);
  active.delete(n);visited.add(n);
 }
 for(const n of tasks.keys())visit(n);
 const rows=[],possible=[],impact=new Map();
 for(const t of tasks.values()){
  if(prefix&&!t.code.startsWith(prefix+'-'))continue;
  const blockers=[...t.flags];
  if(cycles.has(t.n))blockers.push('cycle');
  for(const n of t.deps){
   const x=all.get(n),reasons=[];
   if(!x||x.pull_request)reasons.push('unknown');
   else if(x.state!=='closed'||x.state_reason!=='completed')reasons.push(x.state==='open'?'open':'not-completed');
   if(claims.some(c=>c.issue===n||c.code===parse(x??{})?.code))reasons.push('claimed');
   if(reasons.length){
    blockers.push('#'+n+'='+reasons.join('+'));
    if(t.queued)impact.set(n,(impact.get(n)??0)+1);
   }
  }
  for(const c of claims)if(c.issue===t.n||c.code===t.code||overlap(c.scope,t.scope))blockers.push('lock:'+c.code);
  if(!blockers.length)possible.push(t);
  rows.push({code:t.code,queued:t.queued,blockers});
 }
 // Greedy shortlist only. Re-read dependencies, base, approvals, permissions and claims before any work.
 const batch=[];
 for(const t of possible.sort((a,b)=>a.priority-b.priority||a.n-b.n)){
  const conflict=batch.find(x=>overlap(x.scope,t.scope));
  if(conflict)rows.find(r=>r.code===t.code).blockers.push('batch:'+conflict.code);
  else batch.push(t);
 }
 return {advisoryOnly:true,queued:rows.filter(r=>r.queued).length,checkFirst:batch.map(x=>x.code),
  inspectDependencies:[...impact].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).map(([issue,waiting])=>({issue,waiting})),
  cycles:[...cycles],rows};
}
