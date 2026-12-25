import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveCode,select,transition,save} from '../lib/tasks.mjs';
const issue=(n,body='',priority='p1')=>({number:n,title:'[KK-00'+n+'] Example',state:'open',assignees:[],labels:[{name:'ready'},{name:priority}],body});
const initial={schema:1,revision:'zero',claims:[]};
const item=select([issue(1,'Scope: src')],[],'KK-001');
test('same login, two sessions reading one revision yield one owner',()=>{
 let state=initial;
 const store={put(sha,next){if(state.revision!==sha)throw Error('stale');state=next},read(){return {sha:state.revision,state}}};
 const a=store.read(),b=store.read();
 save(store,a,'claim',item,'a');
 assert.throws(()=>save(store,b,'claim',item,'b'),/stale/);
 assert.equal(state.claims.length,1);
 assert.throws(()=>transition(state,'release',item,'b'),/Ownership/);
 state=transition(state,'release',item,'a');
 assert.equal(transition(state,'claim',item,'b').claims[0].session,'b');
});
test('ambiguous codes, missing ready label, blocked and assigned tasks stop',()=>{
 assert.throws(()=>select([issue(1),issue(1)],[],'KK-001'),/Duplicate/);
 for(const patch of [{labels:[]},{assignees:[{}]},{state:'closed'},{pull_request:{}},{labels:[{name:'ready'},{name:'blocked'}]}])
  assert.throws(()=>select([{...issue(1),...patch}],[],'KK-001'));
});
test('priority, dependencies and deterministic ordering',()=>{
 const tasks=[issue(3,'Scope: src/3\nDepends-on: #8','p0'),issue(2,'Scope: src/2'),issue(1,'Scope: src/1')];
 assert.equal(select(tasks,[],null,()=>false).issue,1);
 assert.equal(select(tasks,[],null,n=>n==='8').issue,3);
});
test('stale sessions remain locked, disjoint folders can proceed',()=>{
 const s=transition(initial,'claim',item,'a',new Date(0));
 for(const body of ['Scope: src/api','Scope: ../',''])assert.throws(()=>select([issue(2,body)],s.claims));
 assert.equal(select([issue(2,'Scope: docs')],s.claims).issue,2);
 assert.notEqual(transition(s,'heartbeat',item,'a').revision,s.revision);
});
test('readback mismatch stops work',()=>{
 assert.throws(()=>save({put(){},read(){return {state:initial}}},{state:initial},'claim',item,'a'),/Concurrent/);
});

test('bare code resolves only a unique writable repository',()=>{
 const mock=count=>endpoint=>endpoint.startsWith('user/')?Array.from({length:count},(_,i)=>({permissions:{push:true},has_issues:true,full_name:'team/repo'+i})):
 {items:[issue(1)],total_count:1};
 assert.equal(resolveCode('KK-001',mock(1)),'team/repo0');
 assert.throws(()=>resolveCode('KK-001',mock(2)),/ambiguous/);
 assert.throws(()=>resolveCode('KK-001',mock(0)),/Missing/);
});
test('malformed claims cannot bypass overlap checks',()=>{
 for(const scope of [[],['../bad'],[''],null]) {
  const s=transition(initial,'claim',item,'a');
  s.claims[0].scope=scope;
  assert.throws(()=>transition(s,'claim',{...item,code:'KK-002',issue:2},'b'),/Invalid ledger/);
 }
});
