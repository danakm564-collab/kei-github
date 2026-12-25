import test from 'node:test';
import assert from 'node:assert/strict';
import {recover} from '../lib/recover.mjs';

const sha='a'.repeat(40);
function fixture(age=1){
 const entry={code:'EX-001',issue:8,session:'one',scope:['web'],updated:new Date(Date.now()-age*60000).toISOString()};
 const peer={...entry,code:'EX-002',issue:10,session:'two',scope:['api']};
 const initial={schema:1,revision:'old',claims:[entry,peer],custom:true};
 let state=structuredClone(initial);
 const writes=[];
 const params={repo:'example/project',info:{owner:{type:'User',id:1},full_name:'example/project',permissions:{push:true}},
  code:entry.code,args:['one',sha,'--confirm-stopped','--approve-release'],
  request:k=>k==='user'?{id:1,login:'example'}:{number:8,title:'[EX-001] Example'},
  store:{read:()=>({state:structuredClone(state),sha}),put:(s,next)=>{writes.push(s);state=next}}};
 return {params,initial,writes,state:()=>state};
}
test('preview reads only and reports expected ledger SHA',()=>{
 const f=fixture();f.params.args=[];
 const result=recover(f.params);
 assert.equal(result.preview,true);assert.equal(result.ledgerSha,sha);assert.equal(f.writes.length,0);
});
for(const age of [1,120,180])test('exact release at '+age+' minutes preserves peers and metadata',()=>{
 const f=fixture(age);const r=recover(f.params);
 assert.equal(r.released,true);assert.equal(r.workStarted,false);
 assert.deepEqual(f.writes,[sha]);assert.notEqual(r.revision,'old');
 assert.deepEqual(f.state(),{...f.initial,revision:r.revision,claims:f.initial.claims.slice(1)});
 assert.throws(()=>recover(f.params),/No matching/);assert.equal(f.writes.length,1);
});
test('no implicit permission even after two hours',()=>{
 for(const mutate of [p=>p.args.pop(),p=>p.args.splice(2,1),p=>p.args[3]='--force',p=>p.info.owner.id=2,
    p=>p.info.permissions.push=false,p=>p.args[0]='two',p=>p.args[1]='b'.repeat(40),
    p=>p.info.full_name='example/other',p=>p.code='EX-003',p=>p.code='bad',
    p=>p.request=k=>k==='user'?{id:1,login:'example'}:{number:8,title:'[EX-002] shifted'}]){
  const f=fixture(180);mutate(f.params);assert.throws(()=>recover(f.params));assert.equal(f.writes.length,0);
 }
});
test('organization recovery verifies active owner and both identities',()=>{
 for(const patch of [{role:'member'},{state:'pending'},{organization:{id:3}},{user:{id:3}},{}]){
  const f=fixture(),p=f.params,original=p.request;
  p.info.owner={type:'Organization',login:'example',id:2};
  p.request=k=>k==='user/memberships/orgs/example'?{state:'active',role:'admin',organization:{id:2},user:{id:1},...patch}:original(k);
  if(Object.keys(patch).length){assert.throws(()=>recover(p));assert.equal(f.writes.length,0)}
  else assert.equal(recover(p).released,true);
 }
});
test('CAS conflict, uncertain write and changed readback never retry',()=>{
 for(const kind of ['409','timeout','peer changed']){
  const f=fixture(),p=f.params,put=p.store.put;
  let attempts=0;
  p.store.put=(s,next)=>{
   attempts++;
   if(kind==='409')throw Error('conflict');
   put(s,next);
   if(kind==='timeout')throw Error('timeout');
   p.store.read=()=>({state:{...next,revision:'another'},sha});
  };
  assert.throws(()=>recover(p),/unconfirmed/);assert.equal(attempts,1);
 }
});
