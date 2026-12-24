import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../lib/mcp.mjs';
import { repoStatus } from '../lib/github.mjs';
const fake={identity:()=>({login:'example'}),repositories:()=>({items:[]}),repoStatus:repo=>({repository:repo,sha:'example'})};
function rpc(handle,method,params={},id=1){return handle({jsonrpc:'2.0',id,method,params});}
function ready(api=fake){const h=handler(api);assert.equal(rpc(h,'initialize',{protocolVersion:'2025-11-25'}).result.protocolVersion,'2025-11-25');assert.equal(h({jsonrpc:'2.0',method:'notifications/initialized'}),undefined);return h;}
test('MCP lifecycle enforces initialization and advertises only three read tools',()=>{
 const h=handler(fake);assert.equal(rpc(h,'tools/list').error.code,-32000);
 const r=ready();const ts=rpc(r,'tools/list').result.tools;assert.equal(ts.length,3);assert.ok(ts.every(t=>t.annotations.readOnlyHint));
});
test('MCP read tool invocation and explicit repo selection',()=>{
 const h=ready();const response=rpc(h,'tools/call',{name:'get_repository_status',arguments:{repository:'owner/repo'}});
 assert.equal(JSON.parse(response.result.content[0].text).repository,'owner/repo');
 assert.equal(rpc(h,'tools/call',{name:'get_repository_status',arguments:{}}).error.code,-32602);
 assert.equal(rpc(h,'tools/call',{name:'merge',arguments:{}}).error.code,-32602);
});
test('API errors never disclose underlying sensitive details',()=>{
 const h=ready({...fake,identity:()=>{throw Error('sensitive-value');}});
 const result=rpc(h,'tools/call',{name:'get_identity'}).result;
 assert.equal(result.isError,true);assert.ok(!JSON.stringify(result).includes('sensitive-value'));
});
test('repo adapter rejects path/argument injection before network',()=>{
 for(const s of ['--help','owner/../other','https://github.com/a/b','owner/..','owner/a?foo=bar']) assert.throws(()=>repoStatus(s),/exact owner/);
});
