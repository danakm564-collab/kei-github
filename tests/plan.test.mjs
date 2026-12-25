import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from '../lib/plan.mjs';
import {completed,select,save,transition} from '../lib/tasks.mjs';
test('queue checks including cycles, held work, missing dependencies and overlap',()=>{

 const task=(n,dep='',path='src/'+n)=>({number:n,title:'[EX-'+String(n).padStart(3,'0')+'] Work',labels:['ready'],assignees:[],state:'open',body:'Scope: '+path+(dep?'\nDepends-on: '+dep:'')});
 const claim={code:'EX-001',issue:1,scope:['src/1'],session:'A',updated:'2025-01-01T00:00:00Z'};
 const run=(issues,claims=[])=>plan({issues,ledger:{schema:1,revision:'sample',claims}});
 const a=task(1),b=task(2,'#1'),done={...a,state:'closed',state_reason:'completed'};
 const no=(issues,c)=>assert.deepEqual(run(issues,c).checkFirst,[]);
 assert.equal(run([a,task(2)]).checkFirst.length,2);
 assert.equal(run([a,b]).checkFirst.length,1);
 no([a,b],[claim]);
 no([done,b],[claim]);
 assert.deepEqual(run([done,b]).checkFirst,['EX-002']);
 no([{...done,state_reason:'not_planned'},b]);
 no([{...done,state_reason:null},b]);
 no([b]);
 no([task(2,'bad')]);
 no([task(2,'','../x')]);
 no([task(2,'','src/1/a')],[claim]);
 assert.equal(run([task(2,'','src/10')],[claim]).checkFirst.length,1);
 assert.equal(run([a,task(2,'','src/1/a')]).checkFirst.length,1);
 no([{...a,labels:['ready','hold']}]);
 no([{...a,body:a.body+'\nSTOP'}]);
 no([{...a,assignees:[{}]}]);
 assert.equal(run([task(1,'#2'),b]).cycles.length,2);
 assert.throws(()=>run([a,{...a,number:9}]));
 assert.throws(()=>run([a],[{...claim,scope:[]}]));
 assert.throws(()=>run([a],[claim,claim]));
 assert.equal(run([a,b,task(3,'#1')]).inspectDependencies[0].waiting,2);
});
test('closed alone cannot override a live prerequisite claim',()=>{
 const i={title:'[EX-002] test',number:2,state:'open',assignees:[],labels:['ready'],body:'Scope: ui\nDepends-on: #1'};
 assert.throws(()=>select([i],[{issue:1,scope:['db']}],null,()=>true));
 assert.equal(select([i],[],null,()=>true).issue,2);
 assert.equal(completed({state:'closed'}),false);
 assert.equal(completed({state:'closed',state_reason:'completed'}),true);
 for(const body of ['STOP',' Depends-on: #1','Depends-on: broken'])
  assert.throws(()=>select([{...i,body}],[],null,()=>true));
});
test('unrelated concurrent update preserves my confirmed claim, drift does not',()=>{
 const snapshot={sha:'0',state:{schema:1,revision:'a',claims:[]}};
 const mine={code:'EX-001',issue:1,scope:['ui'],deps:[]};
 let state;
 const store={put(_,s){state=transition(s,'claim',{code:'EX-002',issue:2,scope:['db']},'B')},read(){return {state}}};
 assert.equal(save(store,snapshot,'claim',mine,'A').claims.length,2);
 for(const scope of [['ui/a'],['api']]){
  store.read=()=>{state.claims[scope[0]==='api'?0:1].scope=scope;return {state}};
  assert.throws(()=>save(store,snapshot,'claim',mine,'A'),/Concurrent/);
 }
});
