import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const source = 'https://github.com/danakm564-collab/kei-github';
const marketplace = 'kei-github-marketplace';
const plugin = 'kei-github@' + marketplace;

function codex(args) {
  try {
    return execFileSync('codex', ['plugin', ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
    });
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('Install Codex CLI with plugin support first.');
    throw error;
  }
}

export function setup(host, ref, run = codex, home = homedir()) {
  if (!/^[0-9a-f]{40}$/.test(ref ?? '')) throw Error('Provide a reviewed 40-character lowercase Git commit SHA.');
  if (host === 'chatgpt') return {
    installed: false, action: 'Admin > Plugins > Add > Import marketplace',
    source, path: '', 'Branch, tag, or commit': ref,
    next: 'Review import results and access policy, then install Kei GitHub from Plugins.'
  };
  if (host !== 'codex') throw Error('Expected codex or chatgpt');
  if (existsSync(join(home, '.agents', 'skills', 'kei-github'))) {
    throw Error('Standalone skill detected. Review it before switching to the plugin.');
  }
  const { marketplaces } = JSON.parse(run(['marketplace', 'list', '--json']));
  if (!Array.isArray(marketplaces)) throw Error('Unsupported Codex marketplace list format');
  if (marketplaces.some(m => m.name === marketplace)) {
    throw Error('Marketplace already configured. Inspect with codex plugin list --marketplace ' + marketplace + ' --json before changing it.');
  }
  run(['marketplace', 'add', source + '.git', '--ref', ref]);
  try {
    run(['add', plugin]);
    const { installed } = JSON.parse(run(['list', '--marketplace', marketplace, '--json']));
    const entry = installed.find(p => p.pluginId === plugin && p.installed && p.enabled);
    if (!entry) throw Error('Plugin not confirmed enabled');
    return { plugin, ref, version: entry.version, installed: true, enabled: true };
  } catch (error) {
    throw Error('Marketplace registered. Check codex plugin list --marketplace ' + marketplace + ' --json. ' + error.message);
  }
}
