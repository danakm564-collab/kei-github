import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,plan,scheduler,validate,validScope} from '../lib/plan.mjs';

const ledger={schema:1,revision:'verified',claims:[]};
const task=(n,body='Scope: src/'+n,labels=['ready','p1'],created_at='2026-01-01T00:00:00Z')=>({
  number:n,title:'[EX-'+String(n).padStart(3,'0')+'] Test',state:'open',body,labels,assignees:[],created_at
});
const closed=(i,labels=i.labels)=>({...i,state:'closed',state_reason:'completed',labels});
const run=(issues,extra={})=>scheduler({issues,ledger,...extra});
const eligible=(issues,extra={})=>run(issues,extra).eligible.map(t=>t.n);
const comment='https://github.com/example/project/issues/2#issuecomment-123';

test('scope validation rejects empty, wildcard, invalid and duplicated paths without implicit repository lock',()=>{
  for(const scope of ['',',','*','../unsafe','/absolute','src//api','.','src, src','.git/config']){
    const i=task(1,'Scope: '+scope);
    assert.equal(validScope(parse(i).scope),false,scope);
    assert.deepEqual(eligible([i,task(2)]),[2],scope);
  }
  assert.equal(validScope(['src','tests/config.toml']),true);
  const wildcard={...ledger,claims:[{code:'EX-001',issue:1,scope:['*'],session:'old',updated:'2026-01-01T00:00:00Z'}]};
  assert.equal(validate(wildcard).length,1);
  assert.deepEqual(eligible([task(2)],{ledger:wildcard}),[]);
});
test('plan and scheduler agree on every eligibility, while shortlist is an advisory compatible batch',()=>{
  const issues=[task(1,'Scope: src'),task(2,'Scope: src/a'),task(3,'Scope: src/b'),task(4,'Scope: test\nDepends-on: #88')];
  const s=run(issues),p=plan({issues,ledger});
  assert.deepEqual(s.eligible.map(t=>t.code),['EX-002','EX-003','EX-001']);
  assert.deepEqual(p.checkFirst,['EX-002','EX-003']);
  assert.equal(p.rows.find(r=>r.code==='EX-001').eligible,true);
  assert.equal(p.rows.find(r=>r.code==='EX-001').batchConflict,'EX-002');
  for(const row of p.rows)assert.equal(row.eligible,s.eligible.some(t=>t.code===row.code));
});
test('typed stage dependencies require completed issue of matching stage and preserve legacy requirement',()=>{
  const prerequisite=task(1),dependent=task(2,'Scope: ui\nDepends-on: #1, contract:#3, integration:#4, activation:#5');
  const stages=[closed(task(3),['kei:contract']),closed(task(4),['kei:integration']),closed(task(5),['kei:activation'])];
  assert.deepEqual(parse(dependent).dependencies,[{issue:1,kind:'implementation'},{issue:3,kind:'contract'},{issue:4,kind:'integration'},{issue:5,kind:'activation'}]);
  assert.deepEqual(eligible([closed(prerequisite),dependent,...stages]),[2]);
  assert.deepEqual(eligible([closed(prerequisite),dependent,...stages.map(s=>({...s,labels:[]}))]),[]);
  assert.deepEqual(eligible([{...closed(prerequisite),state_reason:'not_planned'},dependent,...stages]),[]);
  for(const stage of stages){
    const active={...ledger,claims:[{code:parse(stage).code,issue:stage.number,scope:['other'],session:'owner',updated:'2026-01-01T00:00:00Z'}]};
    assert.deepEqual(eligible([closed(prerequisite),dependent,...stages],{ledger:active}),[]);
  }
});
test('typed and legacy dependency cycles report complete strongly connected components',()=>{
  const issues=[
    task(1,'Scope: a\nDepends-on: contract:#2, activation:#3'),
    task(2,'Scope: b\nDepends-on: integration:#1'),
    task(3,'Scope: c\nDepends-on: #2'),
    task(4,'Scope: d\nDepends-on: #4'),
    task(5)
  ];
  const s=run(issues);
  assert.deepEqual(s.cycles,[1,2,3,4]);
  assert.deepEqual(s.eligible.map(t=>t.n),[5]);
});
test('dependency removal/retyping preserves prior verified requirements until matching approval',()=>{
  const old=[{issue:1,kind:'contract'}];
  const previousDependencies={2:old};
  const prerequisite=closed(task(1),['kei:contract']);
  const altered=task(2,'Scope: ui\nDependency-evidence: '+comment+'\nDepends-on: #1');
  const s=run([prerequisite,altered],{previousDependencies});
  assert.ok(s.rows[0].blockers.includes('dependency-change?'));
  const proof={type:'dependency-change',issue:2,evidence:comment,before:old,after:[{issue:1,kind:'implementation'}],verified:true};
  assert.deepEqual(eligible([prerequisite,altered],{previousDependencies,approvals:[proof]}),[2]);
  assert.deepEqual(eligible([prerequisite,altered],{previousDependencies,approvals:[{...proof,verified:false}]}),[]);
  assert.deepEqual(eligible([prerequisite,altered],{previousDependencies,approvals:[{...proof,after:[]}]}),[]);
  assert.deepEqual(eligible([prerequisite,altered],{previousDependencies,approvals:[{...proof,before:null}]}),[]);
  assert.deepEqual(eligible([prerequisite,altered],{ledger:{...ledger,dependencyBaseline:previousDependencies}}),[]);
});
test('gate checks structured current states, ignores historical prose and demands verified clear evidence',()=>{
  const historical=task(2,'Scope: ui\nThe prior STOP was lifted during last sprint.\n> STOP\n```text\nHOLD\n```');
  assert.deepEqual(eligible([historical]),[2]);
  for(const field of ['Gate: STOP','Gate: Hold','Gate: unknown','Gate: STOP\nGate: CLEAR','STOP',' Gate: HOLD']){
    assert.deepEqual(eligible([task(2,'Scope: ui\n'+field)]),[],field);
  }
  const clear=task(2,'Scope: ui\nGate: CLEAR\nGate-id: gate-uuid-001\nGate-evidence: '+comment);
  assert.deepEqual(eligible([clear]),[]);
  const approval={type:'gate-clear',issue:2,gateId:'gate-uuid-001',evidence:comment,verified:true};
  assert.deepEqual(eligible([clear],{approvals:[approval]}),[2]);
  assert.deepEqual(eligible([clear],{approvals:[{...approval,issue:3}]}),[]);
  assert.deepEqual(eligible([clear],{approvals:[{...approval,gateId:'old-gate-uuid'}]}),[]);
  assert.deepEqual(eligible([{...clear,body:clear.body.replace('Gate-id: gate-uuid-001\n','')}],{approvals:[approval]}),[]);
  assert.deepEqual(eligible([{...clear,labels:['ready','hold']}],{approvals:[approval]}),[]);
  assert.deepEqual(eligible([{...clear,body:clear.body.replace(comment,'untrusted')}],{approvals:[approval]}),[]);
});
test('priority validation blocks label/body disagreement, ranks unlock impact and queue age deterministically',()=>{
  const dep=task(7,'Scope: other\nDepends-on: #2');
  const issues=[
    task(1,'Scope: a\nPriority: p1',['ready','p0']),
    task(2,'Scope: b',['ready','p1'],'2026-02-01T00:00:00Z'),
    task(3,'Scope: c',['ready','p1'],'2026-01-02T00:00:00Z'),
    task(4,'Scope: d',['ready','p1'],'2026-01-01T00:00:00Z'),
    task(5,'Scope: e',['ready','p0']),
    task(6,'Scope: f',['ready','p0','p1']),dep
  ];
  assert.deepEqual(eligible(issues),[5,2,4,3]);
});
test('scheduler sustains 50, 250 and 1000 tasks with deterministic independent ordering',()=>{
  for(const size of [50,250,1000]){
    const issues=Array.from({length:size},(_,n)=>task(n+1));
    const p=plan({issues,ledger});
    assert.equal(p.queued,size);
    assert.equal(p.checkFirst.length,size);
    assert.deepEqual(eligible(issues),Array.from({length:size},(_,n)=>n+1));
  }
});

test('actual task plan, next and explicit claim use scheduler decisions on the same mocked snapshot', async()=>{
  const {runTask}=await import('../lib/tasks.mjs');
  const repo='example/project',root='repos/'+repo;
  const issues=[
    task(1,'Scope: src'),task(2,'Scope: src/a'),task(3,'Scope: src/b'),
    task(4,'Scope: ',['ready','p0']),task(5,'Scope: ui\nDepends-on: contract:#9'),
    task(6,'Scope: docs\nGate: HOLD'),closed(task(9),['kei:contract'])
  ];
  function fixture(){
    let state=structuredClone(ledger);
    return function request(endpoint,data,method='GET'){
      if(endpoint===root)return {full_name:repo,owner:{type:'User',id:1},permissions:{push:true},default_branch:'main'};
      if(endpoint===root+'/contents/.kei/claims.json?ref=kei%2Fclaims')return {
        sha:state.revision,content:Buffer.from(JSON.stringify(state)).toString('base64')
      };
      if(endpoint===root+'/contents/.kei/claims.json'&&method==='PUT'){
        assert.equal(data.sha,state.revision);
        state=JSON.parse(Buffer.from(data.content,'base64'));
        return {};
      }
      if(endpoint.startsWith(root+'/issues?state=all'))return issues.filter(i=>i.state==='open');
      if(endpoint.startsWith('search/issues?q=')){
        const q=decodeURIComponent(endpoint.slice('search/issues?q='.length));
        const items=issues.filter(i=>q.includes(i.title.slice(0,i.title.indexOf(']')+1)));
        return {items,total_count:items.length,incomplete_results:false};
      }
      if(endpoint.startsWith(root+'/issues/')){
        const issue=issues.find(i=>i.number===Number(endpoint.slice((root+'/issues/').length)));
        assert.ok(issue);return issue;
      }
      throw Error('unexpected API '+endpoint);
    }
  }
  const p=runTask(['plan',repo,'--full'],{request:fixture()});
  assert.equal(runTask(['next',repo],{request:fixture()}).code,p.checkFirst[0]);
  for(const row of p.rows){
    const claim=()=>runTask(['claim',repo,row.code],{request:fixture()});
    if(row.eligible)assert.equal(claim().code,row.code);
    else assert.throws(claim,/No eligible task/);
  }
});
