#!/usr/bin/env node
import {delta} from '../lib/delta.mjs';
import {recoveryUsage} from '../lib/recover.mjs';
import {runTask} from '../lib/tasks.mjs';
import {ota,readOtaPolicy,setOtaPolicy,verifyBundle} from '../lib/ota.mjs';
import {runContext} from '../lib/context.mjs';
import { verifyRegistry, connection } from '../lib/verify.mjs';
import { spawnSync } from 'node:child_process';
import { setup, sync } from '../lib/hosts.mjs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { operate } from '../lib/install.mjs';
import { identity,login,repositories,repoStatus } from '../lib/github.mjs';
import { serve } from '../lib/mcp.mjs';
import { versionCheckpoint } from '../lib/update-notice.mjs';
const root=new URL('../',import.meta.url);
const pkg=JSON.parse(readFileSync(new URL('package.json',root)));
const args=process.argv.slice(2);
const pretty=args[0]==='--pretty';
if(pretty) args.shift();
const [action='help',arg,...extra]=args;
try {
  const autoUpdate=['install','update'].includes(action)&&arg!==undefined;
  if(autoUpdate&&!/^--auto-update=(stable|beta|alpha)$/.test(arg)) throw Error('Use --auto-update=stable|beta|alpha');
  if(action==='delta' ? extra.length!==1 : !['task','ota','context'].includes(action) && (extra.length || (arg && !autoUpdate && !['status','auto','codex','chatgpt','verify'].includes(action)))) throw Error('Unexpected arguments');
  let result;
  switch(action) {
    case 'help': case '--help':
      console.log('kei-github [--pretty] delta BASE_SHA HEAD_SHA | task init|list|plan|status|next|claim|heartbeat|release owner/repo [CODE] [SESSION] [--full] [--operation ID] | task index list|set PREFIX OWNER/REPO|remove PREFIX | {auto|codex|chatgpt} {SHA|--track=stable|--track=beta|--track=alpha|--track} | ota status|enable CHANNEL|disable|check [CHANNEL]|refresh [CHANNEL] | context schema|route|hub|files|pack|decode|select|budget|snapshot|delta | sync | start | verify [VERSION] | install [--auto-update=CHANNEL] | update [--auto-update=CHANNEL] | rollback | doctor | uninstall | login | whoami | repos | status owner/repo | mcp | --version');
      console.log('kei-github '+recoveryUsage);
      break;
    case 'delta': result=delta(arg,extra[0]); break;
    case 'task': result=runTask(args.slice(1)); break;
    case 'ota': {
      if(extra.length>1||(!['enable','check','refresh'].includes(arg)&&extra.length)||arg==='enable'&&!extra.length) throw Error('Invalid OTA arguments');
      result=await ota({action:arg??'status',channel:extra[0],pkg}); break;
    }
    case 'context': result=runContext(args.slice(1)); break;
    case '--version': console.log(pkg.version); break;
    case 'sync': result=sync(); break;
    case 'start': {
      const installed=operate({home:homedir(),action:'doctor'}).installed;
      if(installed){
        const report=await ota({action:'start',pkg});
        console.error(JSON.stringify(report));
      } else { const report=sync(); if(report.hubSync) console.error(JSON.stringify(report)); }
      const child=spawnSync('codex', [], {stdio:'inherit'});
      if (child.error) throw child.error;
      process.exitCode=child.status ?? 1;
      break;
    }
    case 'auto': case 'codex': case 'chatgpt': result=setup(action,arg); break;
    case 'verify': {
      const candidate={...pkg,version:arg??pkg.version};
      result=await verifyBundle(candidate,verifyRegistry(candidate));break;
    }
    case 'install': case 'update': case 'rollback': case 'doctor': case 'uninstall': {
      const previous=['update','rollback'].includes(action)?operate({home:homedir(),action:'doctor'}).installed:null;
      const npmDistribution=process.env.npm_command==='exec'||fileURLToPath(root).split(/[\\/]/).includes('node_modules');
      const identityCheck=['install','update'].includes(action) && npmDistribution
        ? await verifyBundle(pkg,verifyRegistry(pkg),fileURLToPath(new URL('skills/kei-github',root))) : null;
      if(['rollback','uninstall'].includes(action)&&readOtaPolicy(homedir()).enabled) setOtaPolicy(homedir(),false);
      result=operate({home:homedir(),action,source:fileURLToPath(new URL('skills/kei-github',root)),version:pkg.version,expected:previous??undefined});
      if (autoUpdate) {
        try { result={...result,otaPolicy:setOtaPolicy(homedir(),true,arg.slice('--auto-update='.length))}; }
        catch(e){ throw Error('Skill install/update completed, but OTA opt-in failed: '+e.message+'. Inspect doctor and ota status before retrying.'); }
      }
      if (['update','rollback'].includes(action)) result={...result,...versionCheckpoint(previous?.version,result.version)};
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
  if(result!==undefined) console.log(JSON.stringify(result,null,pretty?2:0));
} catch(e) { console.error('Kei GitHub:',e.message); process.exitCode=1; }
