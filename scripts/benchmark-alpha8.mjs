// Reproducible synthetic queues; measure serialized JSON with o200k_base, not chat usage.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {performance} from 'node:perf_hooks';
import {plan} from '../lib/plan.mjs';
import {runTask} from '../lib/tasks.mjs';
import {compactResult,projectIndex,resolveIndexedCode} from '../lib/efficiency.mjs';
import {save} from '../lib/ledger.mjs';
const {encode}=createRequire(import.meta.url)('gpt-tokenizer/encoding/o200k_base');
const baseline=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('Provide verified alpha.7 checkout');
const a7=await import(pathToFileURL(join(baseline,'lib/plan.mjs')));
const a7Tasks=await import(pathToFileURL(join(baseline,'lib/tasks.mjs')));
const tokens=x=>encode(typeof x==='string'?x:JSON.stringify(x)).length;
const issue=n=>({number:n,title:'[EX-'+String(n).padStart(3,'0')+'] Task',state:'open',labels:['ready'],assignees:[],body:'Scope: src/'+n});
const empty={schema:1,revision:'baseline',claims:[]};
const queues=[];
for(const count of [50,250,1000]){
 const input={issues:Array.from({length:count},(_,i)=>issue(i+1)),ledger:empty};
 const start=performance.now(),old=a7.plan(input),oldMs=performance.now()-start;
 const startNew=performance.now(),next=plan(input),newMs=performance.now()-startNew;
 queues.push({count,oldTokens:tokens(old),newTokens:tokens(compactResult('plan',next)),oldMs:+oldMs.toFixed(2),newMs:+newMs.toFixed(2),eligible:next.rows.filter(r=>r.eligible).length});
}
const claims=Array.from({length:100},(_,i)=>({code:'EX-'+String(i+1).padStart(3,'0'),issue:i+1,scope:['src/'+(i+1)],session:'session-'+i,updated:'2026-01-01T00:00:00.000Z'}));
const ledger={...empty,claims};let state=ledger;
const oldHeartbeat=a7Tasks.transition(ledger,'heartbeat',{code:'EX-001'},'session-0');
const afterHeartbeat=save({put(sha,next){state=next},read(){return {sha:state.revision,state}}},{sha:ledger.revision,state:ledger},'heartbeat',{code:'EX-001'},'session-0',{operationId:'bench'});
function claimCalls(indexed){
 const home=mkdtempSync(join(tmpdir(),'kei-bench-')); let state=empty,count=0;
 const repo='example/repo0', root='repos/'+repo, info={id:1,full_name:repo,has_issues:true,permissions:{push:true},owner:{type:'User',id:123}};
 const request=(ep,d,method)=>{count++;if(ep==='user')return {id:123,login:'example'}; if(ep===root)return info;if(ep.startsWith('search/issues?'))return {total_count:1,items:[issue(1)]};if(ep===root+'/issues/1')return issue(1);if(ep===root+'/contents/.kei/claims.json?ref=kei%2Fclaims')return {sha:state.revision,content:Buffer.from(JSON.stringify(state)).toString('base64')};if(ep===root+'/contents/.kei/claims.json'&&method==='PUT'){if(d.sha!==state.revision)throw Error('CAS');state=JSON.parse(Buffer.from(d.content,'base64'));return {}}throw Error(ep)};
 try{if(indexed)projectIndex(['set','EX',repo],request,{home});count=0;runTask(indexed?['claim','EX-001']:['claim',repo,'EX-001'],{request,home});return count}finally{rmSync(home,{recursive:true,force:true})}
}

function calls(n,old){
 const home=mkdtempSync(join(tmpdir(),'kei-bench-'));let count=0;
 const repos=Array.from({length:n},(_,i)=>({id:i+1,full_name:'example/repo'+i,has_issues:true,permissions:{push:true}}));
 const request=endpoint=>{count++;if(endpoint==='user')return {id:123,login:'example'};if(endpoint.startsWith('user/repos'))return repos;if(endpoint==='repos/example/repo0')return repos[0];if(endpoint.startsWith('search/issues'))return {total_count:decodeURIComponent(endpoint).includes('repo:example/repo0 ')?1:0,items:decodeURIComponent(endpoint).includes('repo:example/repo0 ')?[issue(1)]:[]};throw Error(endpoint)};
 try{if(old)a7Tasks.resolveCode('EX-001',request);else{projectIndex(['set','EX','example/repo0'],request,{home});count=0;resolveIndexedCode('EX-001',request,{home});}return count}finally{rmSync(home,{recursive:true,force:true})}
}
console.log(JSON.stringify({measurement:'actual token counts on synthetic fixtures; simulated API; local timings',tokenizer:'o200k_base gpt-tokenizer@4.1.2',core:{old:tokens(readFileSync(join(baseline,'skills/kei-github/SKILL.md'),'utf8')),new:tokens(readFileSync(new URL('../skills/kei-github/SKILL.md',import.meta.url),'utf8'))},queues,heartbeat:{old:tokens(oldHeartbeat),new:tokens(compactResult('heartbeat',afterHeartbeat,{code:'EX-001'}))},lookup:[30,90].map(n=>({repos:n,old:calls(n,true),indexed:calls(n,false)})),claimCalls:{indexed:claimCalls(true),explicit:claimCalls(false)}},null,2));
