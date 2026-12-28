import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {versionCheckpoint} from './update-notice.mjs';

const source = 'https://github.com/danakm564-collab/kei-github';
const marketplace = 'kei-github-marketplace';
const plugin = 'kei-github@' + marketplace;

function codex(args) {
  try {
    return execFileSync('codex', ['plugin', ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
    });
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('Install Codex CLI with plugin support first.', { cause: error });
    throw error;
  }
}

export function setup(host, ref, run = codex, home = homedir()) {
  if (ref === '--track') ref = 'main'; // Legacy explicitly selected tracking ref.
  else if (/^--track=(stable|beta|alpha)$/.test(ref??'')) ref='release/'+ref.slice(8);
  else if (!/^[0-9a-f]{40}$/.test(ref ?? '')) throw Error('Provide a reviewed 40-character lowercase Git commit SHA.');
  if (host === 'auto') {
    try {
      run(['marketplace', 'list', '--json']);
      host = 'codex';
    } catch (error) {
      if (error.cause?.code !== 'ENOENT') throw error;
      host = 'chatgpt';
    }
  }
  if (host === 'chatgpt') return {
    installed: false, activationVerified: false, autoSync: 'requires-workspace-admin-and-verified-sync', action: 'Admin > Plugins > Add > Import marketplace',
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
    const entry = enabledPlugin(run);
    return { plugin, ref, version: entry.version, installed: true, enabled: true };
  } catch (error) {
    throw Error('Marketplace registered. Check codex plugin list --marketplace ' + marketplace + ' --json. ' + error.message);
  }
}

function enabledPlugin(run) {
  const { installed } = JSON.parse(run(['list', '--marketplace', marketplace, '--json']));
  const entry = installed.find(p => p.pluginId === plugin && p.installed && p.enabled);
  if (!entry) throw Error('Plugin not confirmed enabled');
  return entry;
}

// Codex owns the configured ref. Never change a pin or enable a disabled plugin.
export function sync(run = codex) {
  const { marketplaces } = JSON.parse(run(['marketplace', 'list', '--json']));
  const matches = marketplaces.filter(m => m.name === marketplace);
  const origin = matches[0]?.marketplaceSource;
  if (matches.length !== 1 || origin?.sourceType !== 'git' || origin.source !== source + '.git') {
    throw Error('Expected one Kei marketplace from ' + source + '.git');
  }
  const before = enabledPlugin(run);
  const report = JSON.parse(run(['marketplace', 'upgrade', marketplace, '--json']));
  if (report.errors?.length !== 0 || !report.upgradedRoots?.includes(matches[0].root)) {
    throw Error('Marketplace refresh not confirmed. Check Git access and configured ref.');
  }
  enabledPlugin(run);
  run(['add', plugin]);
  const after = enabledPlugin(run);
  return { plugin, previous: before.version, version: after.version, enabled: true, freshnessVerified: false, configuredRefPreserved: true, ...versionCheckpoint(before.version,after.version) };
}
