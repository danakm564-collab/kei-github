import { createInterface } from 'node:readline';
import { identity,repositories,repoStatus } from './github.mjs';
const empty={type:'object',properties:{},additionalProperties:false};
const readOnly={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:true};
const tools=[
  {name:'get_identity',description:'Return the authenticated GitHub login and ID, never the credential.',inputSchema:empty,annotations:readOnly},
  {name:'list_repositories',description:'List up to 30 recently updated repositories accessible to the authenticated GitHub account.',inputSchema:empty,annotations:readOnly},
  {name:'get_repository_status',description:'Read default branch, head SHA and repository permissions for an explicit owner/repository.',inputSchema:{type:'object',properties:{repository:{type:'string',description:'Exact owner/repository'}},required:['repository'],additionalProperties:false},annotations:readOnly}
];
const supported=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
export function handler(api={identity,repositories,repoStatus},version='0.0.0') {
  let negotiated=false,ready=false;
  return (m)=>{
    const id=m?.id, response=(result)=>({jsonrpc:'2.0',id,result}), error=(code,message)=>({jsonrpc:'2.0',id:id??null,error:{code,message}});
    if(!m||Array.isArray(m)||m.jsonrpc!=='2.0'||typeof m.method!=='string') return error(-32600,'Invalid request');
    if(m.method==='notifications/initialized'&&id===undefined){ready=negotiated;return;}
    if(id===undefined) return;
    if(typeof id!=='number'&&typeof id!=='string') return error(-32600,'Invalid request ID');
    if(m.method==='initialize'){
      if(negotiated||typeof m.params?.protocolVersion!=='string') return error(-32602,'Invalid initialization');
      negotiated=true;
      return response({protocolVersion:supported.includes(m.params.protocolVersion)?m.params.protocolVersion:supported[0],capabilities:{tools:{}},serverInfo:{name:'kei-github-local',version}});
    }
    if(m.method==='ping') return response({});
    if(!ready) return error(-32000,'Server not initialized');
    if(m.method==='tools/list') return response({tools});
    if(m.method!=='tools/call') return error(-32601,'Method not found');
    const name=m.params?.name,args=m.params?.arguments??{};
    if(!tools.some(t=>t.name===name)||!args||typeof args!=='object'||Array.isArray(args)) return error(-32602,'Unknown tool or invalid arguments');
    const keys=Object.keys(args);
    if(name==='get_repository_status' ? keys.length!==1||typeof args.repository!=='string' : keys.length!==0) return error(-32602,'Invalid tool arguments');
    try {
      const value=name==='get_identity'?api.identity():name==='list_repositories'?api.repositories():api.repoStatus(args.repository);
      return response({content:[{type:'text',text:JSON.stringify(value)}]});
    } catch {return response({isError:true,content:[{type:'text',text:'GitHub read failed. Verify the selected account, repository, access and connection.'}]});}
  };
}
export function serve(version) {
  const handle=handler(undefined,version);
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
  lines.on('line',(line)=>{
    let result;
    try { if(line.length>65536) throw Error('Request too large'); result=handle(JSON.parse(line)); }
    catch { result={jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON request'}}; }
    if(result) process.stdout.write(JSON.stringify(result)+'\n');
  });
}
