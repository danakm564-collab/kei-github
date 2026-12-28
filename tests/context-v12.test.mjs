import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {encodeKCP,decodeKCP,packContext,routeContext,contextSession,hubContext} from '../lib/context.mjs';
const sha='a'.repeat(40),tree='b'.repeat(40),repo='example/project',hub='example/hub';
const record={repo,task:'EX-001',issue:1,status:'review',source:'https://github.com/example/project/issues/1#issuecomment-2',base:sha,head:'c'.repeat(40),dependencies:['contract:#12'],approvals:['owner approval limited to PR creation only'],evidence:['commit and CI evidence'],tests:['unit: passed','integration: not run'],scope:['src/ui'],gate:'HOLD',blockers:['integration pending'],next:'review',summary:'Implementation tested; integration pending.',notes:'Historical detail. '.repeat(1000)};
const blob=s=>{const b=Buffer.from(s);return {size:b.length,sha:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),content:b.toString('base64'),encoding:'base64',type:'file'}};
test('compact protocol is round-trip exact for critical fields and notes',()=>{
  const encoded=encodeKCP(record);
  assert.deepEqual(decodeKCP(encoded),record);
  assert.ok(encoded.startsWith('KCP/1 {"R":"example/project","T":"EX-001","I":1,"S":"REV"'));
  for(const r of [{...record,base:'aabb'},{...record,source:'note without source'},{...record,unknown:'x'},{...record,status:'done'},{...record,scope:['../secrets']}])assert.throws(()=>encodeKCP(r));
  assert.throws(()=>decodeKCP(encoded.replace('KCP/1','KCP/2')));
  assert.throws(()=>decodeKCP(encoded.replace('"I":1','"I":1,"I":1')),/canonical/);
});
test('deduplicate exact records; preserve critical fields and conflicts; archive is reversible',()=>{
  const second={...record,status:'blocked'},packed=packContext([record,record,second]),full=packContext([record,record,second],{full:true});
  assert.equal(packed.originalCount,3);assert.equal(packed.uniqueCount,2);
  assert.equal(packed.verified,false);assert.equal(packed.archiveRequired,true);
  const {notes,...core}=record;assert.deepEqual(decodeKCP(packed.snapshot[0].record),core);
  assert.equal(packed.snapshot[0].detail.source,record.source);assert.ok(packed.snapshot[0].detail.omitted);
  assert.deepEqual(full.archive.map(decodeKCP),[record,record,second]);
  assert.ok(JSON.stringify(packed).length<JSON.stringify([record,record,second]).length/10);
});
test('adaptive workflow retains mandatory live checks; status and review are read-only',()=>{
  assert.equal(routeContext('status').path,'fast');assert.equal(routeContext('status').readOnly,true);
  assert.equal(routeContext('review').readOnly,true);
  for(const mode of ['task','simple','cross-repo','recovery','release']){
    const r=routeContext(mode);for(const x of ['identity','permission','claims','base','checks','approval'])assert.ok(r.live.includes(x));
  }
  assert.equal(routeContext('cross-repo').path,'deep');assert.throws(()=>routeContext('unknown'));
});
function fixture({privateRepo=true,stale=false,missing=false,badMapping=false}={}){
  const calls=[],docs={'PROJECTS.md':'| [example/project](https://github.com/example/project) |','DECISIONS.md':'owner scope','ARCHITECTURE.md':'contracts','DEPLOYMENT.md':'approval'};
  const sources=Object.fromEntries(Object.entries(docs).map(([k,v])=>[k,blob(v).sha]));
  const index={schema:1,protocol:'KCP/1',snapshot:'.kei/snapshot.json',projects:{project:badMapping?'example/other':repo}};
  const snapshot={schema:1,sources,facts:[{source:'DECISIONS.md',summary:'owner scope'}]};
  const files={...docs,'.kei/index.json':JSON.stringify(index),'.kei/snapshot.json':JSON.stringify(snapshot)};
  const request=(endpoint)=>{
    calls.push(endpoint);
    if(endpoint==='user')return {id:5,login:'example'};
    if(endpoint==='repos/'+hub)return {id:10,full_name:hub,private:privateRepo,default_branch:'main',permissions:{pull:true}};
    if(endpoint.endsWith('/branches/main'))return {commit:{sha,commit:{tree:{sha:tree}}}};
    if(endpoint.endsWith('/git/trees/'+tree))return {sha:tree,truncated:false,tree:Object.entries(sources).map(([path,sha])=>({path,type:'blob',sha:stale&&path==='DECISIONS.md'?'d'.repeat(40):sha}))};
    const p=endpoint.split('/contents/')[1]?.split('?')[0];
    if(p&&files[p]!==undefined){if(missing&&p==='.kei/index.json')return null;return {...blob(files[p]),path:p}}
    assert.fail('unexpected '+endpoint);
  };
  return {calls,request};
}
test('immutable context reader deduplicates same identity/repo/SHA/path, not a different SHA',()=>{
  const {request,calls}=fixture(),s=contextSession(hub,request);
  assert.equal(s.read('PROJECTS.md').content,s.read('PROJECTS.md').content);
  assert.equal(calls.filter(c=>c.includes('/contents/')).length,1);
  s.read('PROJECTS.md','c'.repeat(40));assert.equal(calls.filter(c=>c.includes('/contents/')).length,2);
  assert.throws(()=>s.read('../README.md'));assert.throws(()=>s.read('PROJECTS.md','main'));
  assert.equal(s.cacheSize(),2);
});
test('private hub loads only selected project and snapshot, marks all facts advisory',()=>{
  const {request,calls}=fixture(),r=hubContext(hub,'project',request);
  assert.equal(r.mode,'compact');assert.equal(r.project,repo);assert.equal(r.liveChecksRequired,true);
  assert.equal(r.advisoryOnly,true);assert.equal(calls.filter(c=>c.includes('/contents/')).length,3);
  assert.equal(calls.some(c=>c.includes('/contents/DECISIONS.md')),false);
});
test('legacy fallback for missing or stale snapshots and incorrect mapping; refuse public hub',()=>{
  for(const opts of [{missing:true},{stale:true},{badMapping:true}]){
    const r=hubContext(hub,'project',fixture(opts).request);
    assert.equal(r.mode,'legacy');assert.ok(r.legacyPaths.includes('DECISIONS.md'));
  }
  assert.throws(()=>hubContext(hub,'project',fixture({privateRepo:false}).request),/private/);
});
test('corrupted file response fails closed',()=>{
  const {request}=fixture();
  const broken=(ep,...args)=>{const r=request(ep,...args);return ep.includes('/contents/')?{...r,sha:'a'.repeat(40)}:r};
  assert.throws(()=>contextSession(hub,broken).read('PROJECTS.md'),/integrity/);
});
test('KCP schema matches encoded fields; branch-independent fixture',async()=>{
  const {kcpSchema}=await import('../lib/context.mjs');
  const s=kcpSchema();
  assert.equal(s.protocol,'KCP/1');
  assert.equal(s.fields.head,'H');assert.equal(s.statuses.review,'REV');
});
