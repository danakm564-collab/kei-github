import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
const marker = '.kei-install.json';
function entries(dir, base = dir) {
  if (!fs.lstatSync(dir).isDirectory() || fs.lstatSync(dir).isSymbolicLink()) throw Error('Expected a non-symlink directory');
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) throw Error('Symlinks are not permitted');
    if (e.isDirectory()) return entries(p, base);
    if (!e.isFile()) throw Error('Unsupported file type');
    return [path.relative(base,p).split(path.sep).join('/')];
  }).sort();
}
function digest(dir, ignoreMarker = false) {
  const hash = createHash('sha256');
  for (const p of entries(dir)) {
    if (ignoreMarker && p === marker) continue;
    const bytes = fs.readFileSync(path.join(dir,p));
    hash.update(JSON.stringify([p,bytes.length,createHash('sha256').update(bytes).digest('hex')]));
  }
  return hash.digest('hex');
}
function exists(p) { try { fs.lstatSync(p); return true; } catch(e) { if(e.code==='ENOENT') return false; throw e; } }
function ensureDir(p) {
  if (exists(p)) {
    const st = fs.lstatSync(p);
    if (!st.isDirectory() || st.isSymbolicLink()) throw Error('Unsafe directory: '+p);
    return;
  }
  const parent = path.dirname(p);
  if (parent !== p) ensureDir(parent);
  fs.mkdirSync(p, {mode:0o700});
}
function managed(dir) {
  // Verify every tree entry before opening metadata; do not follow symlinks.
  const hash = digest(dir,true);
  const meta = JSON.parse(fs.readFileSync(path.join(dir,marker),'utf8'));
  if (meta.name !== 'kei-github' || typeof meta.version !== 'string' || meta.digest !== hash) throw Error('Existing installation is unmanaged or modified; refusing to overwrite');
  return meta;
}
function prepare(dir, source, version) {
  if (entries(source).includes(marker)) throw Error('Unexpected installation metadata in source');
  const skill = fs.readFileSync(path.join(source,'SKILL.md'),'utf8');
  if (!/^---\r?\nname: kei-github\r?\n/.test(skill)) throw Error('Invalid Kei GitHub bundle');
  const hash = digest(source);
  fs.cpSync(source,dir,{recursive:true,errorOnExist:true,force:false});
  if (digest(dir) !== hash) throw Error('Copied bundle failed integrity check');
  fs.writeFileSync(path.join(dir,marker),JSON.stringify({name:'kei-github',version,digest:hash})+'\n',{flag:'wx'});
  return managed(dir);
}
export function operate({home,action,source,version,expected,guard}) {
  const base=path.resolve(home,'.agents'), skills=path.join(base,'skills'), target=path.join(skills,'kei-github');
  const state=path.join(base,'kei-github-manager'), previous=path.join(state,'previous');
  if (action==='doctor') {
    // Check existing ancestors without creating or traversing unexpected links.
    for (const p of [base,skills,state]) if(exists(p) && (!fs.lstatSync(p).isDirectory() || fs.lstatSync(p).isSymbolicLink())) throw Error('Unsafe directory: '+p);
    return {installed:exists(target)?managed(target):null,rollback:exists(previous)?managed(previous):null,target};
  }
  if (!['install','update','rollback','uninstall'].includes(action)) throw Error('Unknown install action');
  ensureDir(base); ensureDir(skills); ensureDir(state);
  const lock=path.join(state,'lock');
  try { fs.mkdirSync(lock); } catch(e) { if(e.code==='EEXIST') throw Error('Another installer is active (or interrupted); inspect its lock before retrying'); throw e; }
  const stage=path.join(state,'stage-'+randomUUID());
  const old=path.join(state,'old-'+randomUUID());
  try {
    if(action==='install') {
      if(exists(target)) {
        const current=managed(target);
        if(current.version===version && current.digest===digest(source)) return {...current,unchanged:true};
        throw Error('Already installed. Review the version with doctor and use update to change it.');
      }
      if(exists(previous)) throw Error('Already installed or rollback state exists; inspect with doctor');
      const meta=prepare(stage,source,version);
      fs.renameSync(stage,target);
      return meta;
    }
    if (!exists(target)) throw Error('Not installed');
    const cur=managed(target);
    if(guard) guard();
    if(expected && (cur.version!==expected.version || cur.digest!==expected.digest)) throw Error('Installation changed during OTA; recheck before retry');
    if(action==='uninstall') {
      if(exists(previous)) managed(previous);
      fs.renameSync(target,old);
      // Keep current and previous on failure, never remove arbitrary files.
      try { if(exists(previous)) fs.rmSync(previous,{recursive:true}); fs.rmSync(old,{recursive:true}); }
      catch(e) { if(exists(old)) fs.renameSync(old,target); throw e; }
      return {uninstalled:cur.version};
    }
    if(action==='rollback') {
      if(!exists(previous)) throw Error('No previous installation available');
      const prev=managed(previous);
      fs.renameSync(target,old);
      try { fs.renameSync(previous,target); } catch(e) { fs.renameSync(old,target); throw e; }
      try { fs.renameSync(old,previous); }
      catch(e) { fs.renameSync(target,previous); fs.renameSync(old,target); throw e; }
      return prev;
    }
    if (cur.version===version) {
      if(cur.digest!==digest(source)) throw Error('Same version has different contents; refusing replacement');
      return {...cur,unchanged:true};
    }
    if(exists(previous)) managed(previous);
    const next=prepare(stage,source,version);
    const older=path.join(state,'older-'+randomUUID());
    if(exists(previous)) fs.renameSync(previous,older);
    try {
      fs.renameSync(target,previous);
      try { fs.renameSync(stage,target); }
      catch(e) { fs.renameSync(previous,target); throw e; }
    } catch(e) { if(exists(older)) fs.renameSync(older,previous); throw e; }
    if(exists(older)) fs.rmSync(older,{recursive:true});
    return next;
  } finally { if(exists(stage)) fs.rmSync(stage,{recursive:true}); fs.rmdirSync(lock); }
}
