import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, readdirSync, symlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { projectIndex, resolveIndexedCode, compactResult, progressReport, deltaReport, relevantPaths, lazyTaskContext } from '../lib/efficiency.mjs';

const fixture=(n,body='Scope: src/'+n,state='open')=>({
  number:n,title:'[EX-'+String(n).padStart(3,'0')+'] Work',labels:['ready'],assignees:[],state,body
});
function profile(t){
  const home=mkdtempSync(join(tmpdir(),'kei-index-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  return {home};
}
function mock(overrides={}){
  const calls=[];
  const request=endpoint=>{
    calls.push(endpoint);
    if(endpoint==='user')return {id:1,login:'fixture',...overrides.user};
    if(endpoint.startsWith('repos/'))return {
      id:99,full_name:endpoint.slice(6),permissions:{push:true},has_issues:true,...overrides.repo
    };
    if(endpoint.startsWith('search/issues?'))return {items:[fixture(1)],total_count:1,...overrides.search};
    throw Error('Unexpected endpoint '+endpoint);
  };
  return {request,calls};
}
test('verified index is account-scoped; indexed route has constant API cost',t=>{
  const opts=profile(t);
  const a=mock();
  assert.equal(projectIndex(['set','EX','team/project'],a.request,opts).changed,true);
  assert.equal(projectIndex(['set','EX','team/project'],a.request,opts).changed,false);
  assert.equal(projectIndex(['list'],a.request,opts).entries.EX.repo,'team/project');
  a.calls.length=0;
  assert.equal(resolveIndexedCode('EX-001',a.request,opts),'team/project');
  assert.equal(a.calls.length,3);
  assert.equal(resolveIndexedCode('EX-001',a.request,{...opts,details:true}).issueNumber,1);
  assert.ok(!a.calls.some(e=>e.startsWith('user/repos')));
  const other=mock({user:{id:2,login:'other'}});
  assert.equal(resolveIndexedCode('EX-001',other.request,opts),null);
  assert.deepEqual(projectIndex(['list'],other.request,opts).entries,{});
  const file=join(opts.home,'.kei-github',readdirSync(join(opts.home,'.kei-github'))[0]);
  assert.ok(!readFileSync(file,'utf8').includes('fixture'));
});
test('index mapping rejects stale permissions, identity, ambiguous code and replacement',t=>{
  const opts=profile(t),a=mock();
  projectIndex(['set','EX','team/project'],a.request,opts);
  assert.throws(()=>projectIndex(['set','EX','team/another'],a.request,opts),/Ambiguous/);
  for(const overrides of [
    {repo:{permissions:{push:false}}},{repo:{id:100}},{repo:{full_name:'other/project'}},
    {search:{total_count:2,items:[fixture(1),fixture(1)]}},
    {search:{incomplete_results:true}}, {search:{items:[],total_count:0}}
  ]) assert.throws(()=>resolveIndexedCode('EX-001',mock(overrides).request,opts));
  assert.throws(()=>resolveIndexedCode('EX-001',mock({user:{id:0}}).request,opts),/account/);
  assert.equal(projectIndex(['remove','EX'],a.request,opts).removed,true);
  assert.equal(resolveIndexedCode('EX-001',a.request,opts),null);
});
test('project index rejects unsafe storage and invalid repositories',t=>{
  const opts=profile(t),a=mock();
  assert.throws(()=>projectIndex(['set','EX','team/..'],a.request,opts));
  if(process.platform!=='win32'){
    const external=join(opts.home,'outside');
    mkdirSync(external); symlinkSync(external,join(opts.home,'.kei-github'),'dir');
    assert.throws(()=>projectIndex(['set','EX','team/project'],a.request,opts),/Unsafe/);
    assert.deepEqual(readdirSync(external),[]);
  }
});
test('compact plan remains bounded for queues of 50, 250 and 1,000 while preserving warning totals',()=>{
  for(const n of [50,250,1000]){
    const codes=Array.from({length:n},(_,i)=>'EX-'+String(i+1).padStart(3,'0'));
    const r={advisoryOnly:true,queued:n,checkFirst:codes.slice(1),rows:codes.map((code,i)=>({code,queued:true,blockers:i===0?['cycle','#3=unknown']:[]})),
      inspectDependencies:[{issue:3,waiting:1}],cycles:[1]};
    const small=compactResult('plan',r);
    assert.equal(small.tasks,n);
    assert.equal(small.eligible,n-1);
    assert.equal(small.checkFirst.length,10);
    assert.deepEqual(small.blockers,{cycle:1,dependency:1});
    assert.deepEqual(small.dependencyWarnings,{unknown:1});
    assert.equal(small.parallelCandidates,n-1);
    assert.equal(small.cyclesCount,1);
    assert.ok(JSON.stringify(small).length<1300);
    assert.deepEqual(compactResult('plan',r,{full:true}),r);
  }
});
test('compact heartbeat/release retains revision, operation proof and target claim',()=>{
  const claims=Array.from({length:100},(_,i)=>({code:'EX-'+String(i+1).padStart(3,'0'),stale:i===0}));
  const r={schema:1,revision:'new',operation:'heartbeat',claims,receipts:Array(1000).fill({id:'receipt'}),dependencyBaseline:{1:[{issue:2}]}};
  const small=compactResult('heartbeat',r,{code:'EX-001'});
  assert.equal(small.activeClaims,100);
  assert.equal(small.revision,'new');
  assert.equal(small.operation,'heartbeat');
  assert.ok(!('receipts' in small)&&!('dependencyBaseline' in small));
  assert.deepEqual(small.claim,claims[0]);
  assert.equal(compactResult('list',claims).stale,1);
  assert.equal(compactResult('release',{...r,claims:claims.slice(1)},{code:'EX-001'}).claim,null);
});
test('progress is independent across implementation, PR, integration, CI and release',()=>{
  const closed={...fixture(1,'Scope: src\nProgress-implementation: done\nProgress-pr: review\nProgress-ci: failed','closed'),state_reason:'completed'};
  const report=progressReport([closed],[],{full:true,coverage:'full'});
  assert.equal(report.issueStates['closed-completed'],1);
  assert.equal(report.stages.implementation.done,1);
  assert.equal(report.stages.pr.review,1);
  assert.equal(report.stages.ci.failed,1);
  assert.equal(report.stages.release.unknown,1);
  assert.equal(report.completionVerified,false);
  assert.equal(progressReport([]).releaseVerified,false);
  assert.equal(progressReport([fixture(2,'Scope: src\nProgress-ci: failed\nProgress-ci: passed')]).warningCount,1);
});
test('delta reports additions/removals and changed fields, not unchanged history',()=>{
  const old={sha:'a'.repeat(40),rows:[{code:'EX-001',status:'pending'},{code:'EX-002'},{code:'EX-003',status:'done'}]};
  const now={sha:'b'.repeat(40),rows:[{code:'EX-001',status:'done'},{code:'EX-004'},{code:'EX-003',status:'done'}]};
  assert.deepEqual(deltaReport(old,now).changed,[{code:'EX-001',fields:{status:{before:'pending',after:'done'}}}]);
  assert.deepEqual(deltaReport(old,now).removed,['EX-002']);
  assert.equal(deltaReport(old,now).changedCount,3);
  assert.throws(()=>deltaReport(old,{...now,sha:old.sha}),/inconsistent/i);
  assert.throws(()=>deltaReport(old,{...now,rows:[now.rows[0],now.rows[0]]}),/duplicate/i);
});
test('lazy context loads only reachable dependencies once, keeps required and contract files',()=>{
  const root=fixture(1,'Scope: src/ui\nDepends-on: #2, #3');
  const graph=new Map([[2,fixture(2,'Scope: src/a\nDepends-on: #4')],[3,fixture(3,'Scope: src/b\nDepends-on: #4')],[4,fixture(4)],[5,fixture(5)]]);
  const calls=[];
  const context=lazyTaskContext(root,n=>{calls.push(n);return graph.get(n)},{
    changedPaths:['src/ui/page.js','src/api/server.js'],contractPaths:['src/api/contract.js'],mandatoryPaths:['AGENTS.md']
  });
  assert.deepEqual(calls,[2,4,3]);
  assert.deepEqual(context.paths,['AGENTS.md','src/api/contract.js','src/ui/page.js']);
  assert.equal(context.advisoryOnly,true);
  assert.throws(()=>relevantPaths({scope:[]}),/scope/);
  assert.throws(()=>relevantPaths({scope:['src'],changedPaths:['../secrets']}),/path/);
  graph.set(4,fixture(4,'Scope: src\nDepends-on: #1'));
  assert.throws(()=>lazyTaskContext(root,n=>graph.get(n)),/cycle/i);
});
