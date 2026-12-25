import { readFileSync, writeFileSync, mkdirSync, readdirSync, lstatSync, cpSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const canonical = join(root, 'skills', 'kei-github');
const packageRoot = join(root, 'plugins', 'kei-github');
const copy = join(packageRoot, 'skills', 'kei-github');
const pkg = JSON.parse(readFileSync(join(root, 'package.json')));
const manifest = {
  '$schema': 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
  name: 'kei-github',
  version: pkg.version,
  description: 'GitHub engineering coordination, repository audit and verified handoff.',
  extensions: { 'com.openai': {
    onboardingSkill: './skills/kei-github/SKILL.md',
    interface: {
      displayName: 'Kei GitHub',
      shortDescription: 'Coordinate GitHub projects',
      logo: './skills/kei-github/assets/icon.svg',
      composerIcon: './skills/kei-github/assets/icon.svg',
      longDescription: 'Use your authorized GitHub connection to select projects, check evidence, plan work and coordinate engineering tasks.',
      developerName: 'Kei GitHub contributors',
      category: 'Developer Tools',
      capabilities: ['Read'],
      defaultPrompt: ['Show my authorized GitHub repositories without changing anything.']
    }
  } }
};
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name);
    if (e.isSymbolicLink()) throw Error('Symlinks not allowed in package');
    if (e.isDirectory()) return files(p);
    if (!e.isFile()) throw Error('Unsupported package file');
    return [p];
  });
}
if (!process.argv.includes('--check')) {
  mkdirSync(copy, { recursive: true });
  cpSync(canonical, copy, { recursive: true, force: true });
  writeFileSync(join(packageRoot, 'plugin.json'), manifestText);
}
const src = files(canonical).map(p => relative(canonical, p)).sort();
const dst = files(copy).map(p => relative(copy, p)).sort();
if (JSON.stringify(src) !== JSON.stringify(dst) || src.some(p => !readFileSync(join(canonical,p)).equals(readFileSync(join(copy,p))))) throw Error('Generated plugin skill differs from canonical source; rebuild and remove stale files manually');
if (readFileSync(join(packageRoot, 'plugin.json'), 'utf8') !== manifestText) throw Error('Plugin manifest out of date');
const market = JSON.parse(readFileSync(join(root, '.agents/plugins/marketplace.json')));
const entry = market.plugins?.[0];
if (market.plugins.length !== 1 || entry.name !== manifest.name || entry.source.source !== 'local' || resolve(root, entry.source.path) !== resolve(packageRoot)) throw Error('Marketplace entry invalid');
const allowed = ['plugin.json', ...src.map(p => join('skills','kei-github',p))].sort();
if (JSON.stringify(files(packageRoot).map(p => relative(packageRoot,p)).sort()) !== JSON.stringify(allowed)) throw Error('Unexpected plugin package files');
console.log('Plugin manifest, marketplace and canonical skill bytes verified.');
