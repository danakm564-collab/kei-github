import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../lib/hosts.mjs';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sha = 'a'.repeat(40);
const market = 'kei-github-marketplace';
const id = 'kei-github@' + market;
function fixture(t, responses) {
  const home = mkdtempSync(join(tmpdir(), 'kei-host-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const calls = [];
  const run = args => {
    calls.push(args);
    return JSON.stringify(responses.shift());
  };
  return { home, calls, install: () => setup('codex', sha, run, home) };
}

test('pin the marketplace and verify the enabled plugin', t => {
  const { calls, install } = fixture(t, [{ marketplaces: [] }, {}, {}, {
    installed: [{ pluginId: id, installed: true, enabled: true, version: '1' }]
  }]);
  assert.equal(install().version, '1');
  assert.deepEqual(calls, [
    ['marketplace', 'list', '--json'],
    ['marketplace', 'add', 'https://github.com/danakm564-collab/kei-github.git', '--ref', sha],
    ['add', id], ['list', '--marketplace', market, '--json']
  ]);
});

test('refuse an existing marketplace or standalone skill', t => {
  const { home, calls, install } = fixture(t, [{ marketplaces: [{ name: market }] }]);
  assert.throws(install, /already configured/);
  mkdirSync(join(home, '.agents/skills/kei-github'), { recursive: true });
  assert.throws(install, /Standalone/);
  assert.equal(calls.length, 1);
});

test('do not report success when activation is unverified', t => {
  const { install } = fixture(t, [{ marketplaces: [] }, {}, {}, { installed: [] }]);
  assert.throws(install, /Marketplace registered.*not confirmed/);
});

test('ChatGPT provides admin settings only and invalid refs never run commands', () => {
  const never = () => assert.fail('unexpected process');
  const info = setup('chatgpt', sha, never);
  assert.equal(info.installed, false);
  assert.equal(info.path, '');
  assert.equal(info['Branch, tag, or commit'], sha);
  assert.equal(info.source, 'https://github.com/danakm564-collab/kei-github');
  for (const ref of [undefined, 'main', '--help', sha + ';']) {
    assert.throws(() => setup('codex', ref, never), /SHA/);
  }
});
