import test from 'node:test';
import assert from 'node:assert/strict';
import {save,transition,replayClaim} from '../lib/ledger.mjs';

const empty={schema:1,revision:'zero',claims:[],custom:'keep'};
const item=(n,scope=['part/'+n])=>({code:'KK-'+String(n).padStart(3,'0'),issue:n,scope,deps:[]});
function fixture(initial=empty){
 let state=structuredClone(initial),writes=0,conflicts=0;
 const store={
  read(){return {sha:state.revision,state:structuredClone(state)}},
  put(sha,next){
   if(state.revision!==sha){conflicts++;throw Object.assign(Error('stale SHA'),{status:409});}
   writes++;state=structuredClone(next);
  }
 };
 return {store,writes:()=>writes,conflicts:()=>conflicts,replace(s){state=structuredClone(s)}};
}
const options={sleep:()=>{},random:()=>0,revalidate:()=>true};
for(const n of [2,5,10]){
 test(n+' independent agents on the same SHA all reconcile without lost claims',()=>{
  const f=fixture(),snapshots=Array.from({length:n},()=>f.store.read());
  for(let i=0;i<n;i++)save(f.store,snapshots[i],'claim',item(i+1),'session-'+i,options);
  const {state}=f.store.read();
  assert.equal(f.conflicts(),n-1);assert.equal(f.writes(),n);
  assert.equal(state.claims.length,n);assert.equal(state.receipts.length,n);
  assert.equal(new Set(state.claims.map(c=>c.session)).size,n);
  assert.equal(state.custom,'keep');
 });
}
test('overlapping or duplicate claims cannot retry into a second owner',()=>{
 for(const target of [item(1),item(2,['part']),item(3,['part/1/file'])]){
  const f=fixture(),stale=f.store.read();
  save(f.store,stale,'claim',item(1),'one',options);
  assert.throws(()=>save(f.store,stale,'claim',target,'two',options),/Conflict/);
  assert.equal(f.store.read().state.claims.length,1);
 }
});
test('a claim retry requires revalidation and obeys changed scheduler conditions',()=>{
 for(const revalidate of [undefined,()=>false,()=>{throw Error('STOP gate')} ]){
  const f=fixture(),stale=f.store.read();
  save(f.store,stale,'claim',item(1),'one',options);
  assert.throws(()=>save(f.store,stale,'claim',item(2),'two',{...options,revalidate}),/stale SHA|eligibility changed|STOP gate/);
  assert.equal(f.store.read().state.claims.length,1);
 }
});
test('unknown write result reconciles only exact durable operation receipt',()=>{
 const f=fixture(),put=f.store.put.bind(f.store);
 f.store.put=(sha,state)=>{put(sha,state);throw Error('timeout');};
 const out=save(f.store,f.store.read(),'claim',item(1),'one',options);
 assert.equal(out.claims[0].session,'one');
 assert.equal(f.writes(),1);
 const before=f.store.read();
 assert.deepEqual(save(f.store,before,'claim',item(1),'one',options),before.state);
 assert.equal(f.writes(),1);
});
test('timeout without receipt is never retried even when peers changed SHA',()=>{
 const f=fixture(),put=f.store.put.bind(f.store);let calls=0;
 f.store.put=(sha,state)=>{calls++;put(sha,transition(f.store.read().state,'claim',item(5),'peer'));throw Error('timeout');};
 assert.throws(()=>save(f.store,f.store.read(),'claim',item(1),'one',options),/unconfirmed/);
 assert.equal(calls,1);assert.equal(f.store.read().state.claims[0].session,'peer');
});
test('successful readback with peer mutation preserves both operations',()=>{
 const f=fixture(),put=f.store.put.bind(f.store);
 f.store.put=(sha,state)=>{put(sha,state);put(state.revision,transition(state,'claim',item(2),'peer'));};
 assert.equal(save(f.store,f.store.read(),'claim',item(1),'one',options).claims.length,2);
});
test('claim, release and explicit heartbeat ID are idempotent',()=>{
 const f=fixture();
 const a=save(f.store,f.store.read(),'claim',item(1),'one',options);
 assert.deepEqual(save(f.store,f.store.read(),'claim',item(1),'one',options),a);
 const h={...options,operationId:'heartbeat-1'};
 const b=save(f.store,f.store.read(),'heartbeat',item(1),'one',h);
 assert.deepEqual(save(f.store,f.store.read(),'heartbeat',item(1),'one',h),b);
 const c=save(f.store,f.store.read(),'release',item(1),'one',options);
 assert.deepEqual(save(f.store,f.store.read(),'release',item(1),'one',options),c);
 assert.equal(f.writes(),3);
 assert.throws(()=>save(f.store,f.store.read(),'claim',item(1),'one',options),/Ownership changed/);
 assert.throws(()=>save(f.store,f.store.read(),'release',item(1),'one',h),/reused/);
});
test('release retries for a peer-only change but never after target heartbeat',()=>{
 for(const targetUpdated of [false,true]){
  const f=fixture();
  save(f.store,f.store.read(),'claim',item(1),'one',options);
  const stale=f.store.read();
  if(targetUpdated){
   f.replace(transition(stale.state,'heartbeat',item(1),'one',new Date(1)));
   assert.throws(()=>save(f.store,stale,'release',item(1),'one',options),/Ownership changed/);
  }else{
   save(f.store,stale,'claim',item(2),'peer',options);
   assert.equal(save(f.store,stale,'release',item(1),'one',options).claims[0].session,'peer');
  }
 }
});
test('retry budget cannot be exceeded and unchanged SHA is not assumed safe',()=>{
 const f=fixture();let calls=0;
 const put=f.store.put.bind(f.store);
 f.store.put=(sha,next)=>{calls++;put(sha,transition(f.store.read().state,'claim',item(calls+5),'peer-'+calls));throw Object.assign(Error('CAS'),{status:409});};
 assert.throws(()=>save(f.store,f.store.read(),'claim',item(1),'one',{...options,attempts:2}),/retry limit/);
 assert.equal(calls,2);
 const unchanged=fixture();
 let tries=0;unchanged.store.put=()=>{tries++;throw Object.assign(Error('CAS'),{status:409});};
 assert.throws(()=>save(unchanged.store,unchanged.store.read(),'claim',item(1),'one',options),/unchanged ledger SHA/);
 assert.equal(tries,1);
});
test('empty, invalid or wildcard new scope rejected; legacy wildcard remains a lock',()=>{
 for(const scope of [[],[''],['*'],['../outside'],['a//b']]){
  assert.throws(()=>transition(empty,'claim',item(1,scope),'one'),/Invalid scope/);
 }
 const legacy={...empty,claims:[{...item(1,['*']),updated:new Date().toISOString(),session:'old'}]};
 assert.throws(()=>transition(legacy,'claim',item(2),'two'),/Conflict/);
});
test('malformed or duplicate receipts stop before mutation',()=>{
 for(const receipts of [null,{},[{id:'bad'}],[{id:'a'.repeat(64),request:'b'.repeat(64)},{id:'a'.repeat(64),request:'b'.repeat(64)}]]){
  assert.throws(()=>transition({...empty,receipts},'claim',item(1),'one'),/Invalid ledger/);
 }
});

const dep=(issue,kind='implementation')=>({issue,kind});
const scoped=(n,deps,extra={})=>({...item(n),dependencyBaseline:{[n]:deps},...extra});
test('CAS preserves selected dependency baseline and peer updates',()=>{
 const f=fixture(),stale=f.store.read();
 save(f.store,stale,'claim',scoped(1,[dep(5)]),'one',options);
 const out=save(f.store,stale,'claim',scoped(2,[dep(6,'contract')]),'two',options);
 assert.deepEqual(out.dependencyBaseline,{1:[dep(5)],2:[dep(6,'contract')]});
 const fresh=f.store.read();
 save(f.store,fresh,'release',item(1),'one',options);
 assert.throws(()=>save(f.store,f.store.read(),'claim',scoped(1,[]),'three',options),/not approved/);
 assert.throws(()=>save(f.store,f.store.read(),'claim',item(1),'three',options),/Missing required/);
 const added=save(f.store,f.store.read(),'claim',scoped(1,[dep(5),dep(9)]),'three',options);
 assert.deepEqual(added.dependencyBaseline[1],[dep(5),dep(9)]);
 save(f.store,f.store.read(),'release',item(1),'three',options);
 const approved=save(f.store,f.store.read(),'claim',scoped(1,[dep(9)],{approvedDependencyChanges:[1]}),'four',options);
 assert.deepEqual(approved.dependencyBaseline[1],[dep(9)]);
});
test('stale approval cannot remove newly added peer requirements',()=>{
 const f=fixture({...empty,dependencyBaseline:{1:[dep(5)]}});
 const stale=f.store.read();
 f.replace({...stale.state,revision:'peer',dependencyBaseline:{1:[dep(5),dep(9)]}});
 assert.throws(()=>save(f.store,stale,'claim',scoped(1,[],{approvedDependencyChanges:[1]}),'one',options),/baseline changed/);
 assert.deepEqual(f.store.read().state.dependencyBaseline[1],[dep(5),dep(9)]);
});
test('read-only claim replay proves stable operation and requirements without a write',()=>{
 const f=fixture(),opts={...options,operationId:'same-op'};
 assert.equal(replayClaim(f.store,item(1).code,'one',opts),undefined);
 const out=save(f.store,f.store.read(),'claim',scoped(1,[dep(5)]),'one',opts);
 assert.deepEqual(replayClaim(f.store,item(1).code,'one',opts),out);
 assert.equal(f.writes(),1);
 assert.throws(()=>replayClaim(f.store,item(1).code,'other',opts),/Ownership changed/);
 f.replace({...out,dependencyBaseline:{1:[dep(5),dep(7)]}});
 assert.throws(()=>replayClaim(f.store,item(1).code,'one',opts),/reused/);
 f.replace(out);
 const stale=f.store.read();
 save(f.store,stale,'release',item(1),'one',options);
 assert.throws(()=>replayClaim(f.store,item(1).code,'one',opts),/Ownership changed/);
 assert.throws(()=>save(f.store,stale,'claim',scoped(1,[dep(5)]),'one',opts),/Ownership changed/);
});
