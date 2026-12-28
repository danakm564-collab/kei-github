import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, sync } from '../lib/hosts.mjs';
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

test('auto distinguishes missing Codex from configuration errors', () => {
  const absent = () => { throw Error('missing', {cause: {code:'ENOENT'}}); };
  assert.equal(setup('auto','--track',absent).installed, false);
  assert.equal(setup('chatgpt','--track')['Branch, tag, or commit'], 'main');
  assert.throws(() => setup('auto','--track',() => { throw Error('broken config'); }), /broken config/);
});

const origin = { sourceType: 'git', source: 'https://github.com/danakm564-collab/kei-github.git' };
const list = { marketplaces: [{ name: market, root: '/fixture', marketplaceSource: origin }] };
const active = version => ({ installed: [{ pluginId: id, installed: true, enabled: true, version }] });
const refreshed = { errors: [], upgradedRoots: ['/fixture'] };

test('refresh only Kei and verify the resulting version', () => {
  const responses = [list, active('1'), refreshed, active('1'), {}, active('2')];
  const calls = [];
  const result = sync(args => { calls.push(args); return JSON.stringify(responses.shift()); });
  assert.equal(result.version,'2');
  assert.equal(result.hubSync.status,'pending-host-action');
  assert.equal(result.hubSync.previous,'1');assert.equal(result.hubSync.current,'2');
  assert.deepEqual(calls[2], ['marketplace','upgrade',market,'--json']);
  assert.deepEqual(calls[4], ['add',id]);
});

test('stop on wrong origin, disabled plugin or failed update', () => {
  for (const responses of [
    [{ marketplaces: [{ name: market, marketplaceSource: { ...origin, source:'other' } }] }],
    [list, { installed: [{...active('1').installed[0],enabled:false}] }],
    [list, active('1'), { errors:['offline'] }]
  ]) {
    const calls = [];
    assert.throws(() => sync(args => { calls.push(args); return JSON.stringify(responses.shift()); }));
    assert.equal(calls.some(args => args[0] === 'add'), false);
  }
});

test('channel tracking prints supported workspace action without claiming installation',()=>{
  const never=()=>assert.fail('unexpected host mutation');
  for(const channel of ['stable','beta','alpha']){
    const report=setup('chatgpt','--track='+channel,never);
    assert.equal(report['Branch, tag, or commit'],'release/'+channel);
    assert.equal(report.installed,false);
    assert.equal(report.activationVerified,false);
  }
  assert.throws(()=>setup('chatgpt','--track=other',never),/SHA/);
});
