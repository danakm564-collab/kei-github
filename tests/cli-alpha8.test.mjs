import test from 'node:test';
import assert from 'node:assert/strict';
import {runTask,verifiedApprovals} from '../lib/tasks.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const repo='example/project',root='repos/'+repo,file=root+'/contents/.kei/claims.json';
const issue=(n,body='Scope: src/'+n)=>({number:n,title:`[EX-${String(n).padStart(3,'0')}] Task`,state:'open',body,labels:['ready'],assignees:[]});
function fixture(issues=[issue(1),issue(2)]){
 let state={schema:1,revision:'initial',claims:[]},writes=0,reads=[];
 const comments=new Map(),info={id:42,full_name:repo,default_branch:'main',owner:{type:'User',id:1},permissions:{push:true},has_issues:true};
 const request=(ep,data,method)=>{
  reads.push(ep);
  if(ep==='user')return {id:1,login:'example'};
  if(ep===root)return info;
  if(ep===file+'?ref=kei%2Fclaims')return {sha:state.revision,content:Buffer.from(JSON.stringify(state)).toString('base64')};
  if(ep===file&&method==='PUT'){
   if(data.sha!==state.revision)throw Object.assign(Error('CAS'),{status:409});
   writes++;state=JSON.parse(Buffer.from(data.content,'base64'));return {};
  }
  if(ep.startsWith('search/issues?')){const code=/\[([A-Z0-9-]+)\]/.exec(decodeURIComponent(ep))[1],items=issues.filter(i=>i.title.startsWith('['+code+'] '));return {total_count:items.length,items}}
  if(ep.startsWith(root+'/issues?'))return issues.filter(i=>i.state==='open'||ep.includes('state=all'));
  if(ep.startsWith(root+'/issues/comments/'))return comments.get(ep.split('/').at(-1));
  if(ep.startsWith(root+'/issues/'))return structuredClone(issues.find(i=>i.number===Number(ep.split('/').at(-1))));
  throw Error('Unexpected '+ep);
 };
 return {request,info,comments,issues,reads,get writes(){return writes},get state(){return state}};
}
test('CLI plan/next/claim share eligibility, no write on invalid scope, compact and full output',()=>{
 const f=fixture([issue(1,'Scope: '),issue(2)]);
 const run=(...args)=>runTask(args,{request:f.request});
 assert.deepEqual(run('plan',repo).checkFirst,['EX-002']);
 assert.equal(run('plan',repo,'--full').rows[0].eligible,false);
 assert.throws(()=>run('claim',repo,'EX-001'),/No eligible/);assert.equal(f.writes,0);
 const claim=run('next',repo);assert.equal(claim.code,'EX-002');assert.equal(claim.workStarted,false);
 assert.equal(f.writes,1);assert.deepEqual(f.state.dependencyBaseline,{'2':[]});
 const list=run('list',repo);assert.equal(list.activeClaims,1);
 assert.equal(run('status',repo).completionVerified,false);
 assert.equal(run('status',repo,'--full').rows.length,2);
});
test('CLI operations replay without another claim or write; stale changed task stops',()=>{
 const f=fixture();const run=(...args)=>runTask(args,{request:f.request});
 const one=run('next',repo,'--operation','one');
 assert.equal(run('next',repo,'--operation','one').session,one.session);assert.equal(f.writes,1);
 f.issues[0].body='Scope: src/changed';assert.throws(()=>run('next',repo,'--operation','one'),/changed/);assert.equal(f.writes,1);
 f.issues[0].body='Scope: src/1';
 const h=run('heartbeat',repo,one.code,one.session,'--operation','beat');assert.equal(h.confirmed,true);assert.ok(h.receipt);
 run('heartbeat',repo,one.code,one.session,'--operation','beat');assert.equal(f.writes,2);
 const r=run('release',repo,one.code,one.session,'--operation','release');assert.equal(r.released,true);
 run('release',repo,one.code,one.session,'--operation','release');assert.equal(f.writes,3);
 assert.throws(()=>run('next',repo,'--operation','one'),/no longer active/);assert.equal(f.writes,3);
});
test('index avoids global repository scan and explicit claim loads only matching issue',t=>{
 const home=mkdtempSync(join(tmpdir(),'kei-cli-'));t.after(()=>rmSync(home,{recursive:true,force:true}));
 const f=fixture(),run=(...args)=>runTask(args,{request:f.request,home});
 assert.throws(()=>run('claim','EX-001'),/No verified prefix/);
 run('index','set','EX',repo);f.reads.length=0;
 assert.equal(run('claim','EX-001').issue,1);assert.ok(!f.reads.some(x=>x.startsWith('user/repos')||x.startsWith(root+'/issues?')));
});
test('owner gate clearance must bind exact issue, actor and gate ID',()=>{
 const evidence='https://github.com/example/project/issues/1#issuecomment-10';
 const task=issue(1,`Scope: src/1\nGate: CLEAR\nGate-id: gate-unique-1\nGate-evidence: ${evidence}`);
 const f=fixture([task]);const c={id:10,html_url:evidence,issue_url:'https://api.github.com/'+root+'/issues/1',author_association:'OWNER',user:{id:1},body:JSON.stringify({type:'gate-clear',issue:1,gateId:'gate-unique-1'})};
 f.comments.set('10',c);assert.equal(verifiedApprovals([task],root,f.info,f.request).length,1);
 const run=(...args)=>runTask(args,{request:f.request});
 assert.equal(run('plan',repo).eligible,1);
 c.user.id=2;assert.equal(run('plan',repo).eligible,0);assert.throws(()=>run('claim',repo,'EX-001'));
 c.user.id=1;task.body=task.body.replace('gate-unique-1','gate-unique-2');assert.equal(run('plan',repo).eligible,0);
 assert.equal(f.writes,0);
});
test('dependency baseline denies removal after release even if dependency is outside open queue',()=>{
 const f=fixture([issue(1,'Scope: src/1\nDepends-on: #2'),{...issue(2),state:'closed',state_reason:'completed'}]);const run=(...args)=>runTask(args,{request:f.request});
 const c=run('claim',repo,'EX-001');run('release',repo,c.code,c.session);f.issues[0].body='Scope: src/1';
 assert.equal(run('plan',repo).eligible,0);assert.throws(()=>run('claim',repo,'EX-001'));assert.equal(f.writes,2);
});
