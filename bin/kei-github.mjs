#!/usr/bin/env node
import {runTask} from '../lib/tasks.mjs';
import { verifyRegistry, connection } from '../lib/verify.mjs';
import { spawnSync } from 'node:child_process';
import { setup, sync } from '../lib/hosts.mjs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { operate } from '../lib/install.mjs';
import { identity,login,repositories,repoStatus } from '../lib/github.mjs';
import { serve } from '../lib/mcp.mjs';
const root=new URL('../',import.meta.url);
const pkg=JSON.parse(readFileSync(new URL('package.json',root)));
const [action='help',arg,...extra]=process.argv.slice(2);
try {
  if(action!=='task' && (extra.length || (arg && !['status','auto','codex','chatgpt'].includes(action)))) throw Error('Unexpected arguments');
  let result;
  switch(action) {
    case 'help': case '--help':
      console.log('kei-github task init|list|next|claim|heartbeat|release owner/repo [CODE] [SESSION] | {auto|codex|chatgpt} {SHA|--track} | sync | start | verify | install | update | rollback | doctor | uninstall | login | whoami | repos | status owner/repo | mcp | --version');
      break;
    case 'task': result=runTask(process.argv.slice(3)); break;
    case '--version': console.log(pkg.version); break;
    case 'sync': result=sync(); break;
    case 'start': {
      sync();
      const child=spawnSync('codex', [], {stdio:'inherit'});
      if (child.error) throw child.error;
      process.exitCode=child.status ?? 1;
      break;
    }
    case 'auto': case 'codex': case 'chatgpt': result=setup(action,arg); break;
    case 'verify': result=verifyRegistry(pkg); break;
    case 'install': case 'update': case 'rollback': case 'doctor': case 'uninstall': {
      const identityCheck=['install','update'].includes(action) && process.env.npm_command==='exec'
        ? verifyRegistry(pkg) : null;
      result=operate({home:homedir(),action,source:fileURLToPath(new URL('skills/kei-github',root)),version:pkg.version});
      if (['install','update','doctor'].includes(action)) {
        result={...result,scope:'local-user',registryCheck:identityCheck,connection:connection()};
      }
      break;
    }
    case 'mcp': serve(pkg.version); break;
    case 'login': result=login(); break;
    case 'whoami': result=identity(); break;
    case 'repos': result=repositories(); break;
    case 'status': result=repoStatus(arg); break;
    default: throw Error('Unknown command; use --help');
  }
  if(result!==undefined) console.log(JSON.stringify(result,null,2));
} catch(e) { console.error('Kei GitHub:',e.message); process.exitCode=1; }
