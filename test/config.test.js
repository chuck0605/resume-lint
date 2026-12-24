import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ConfigError, pathMatcher, resolveConfig } from '../src/config.js';
import { lint, rules } from '../src/index.js';

test('every rule has an id, a default level, and a description', () => {
  const ids = rules.map((rule) => rule.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const rule of rules) {
    assert.match(rule.id, /^[a-z]+(?:-[a-z]+)*$/);
    assert.ok(['error', 'warn', 'info'].includes(rule.severity), rule.id);
    assert.ok(rule.description.length > 10, rule.id);
    assert.equal(typeof rule.run, 'function');
  }
});

test('an empty config gives every rule its default', () => {
  const resolved = resolveConfig();
  assert.deepEqual(Object.keys(resolved.rules), rules.map((rule) => rule.id));
  assert.equal(resolved.rules['weak-opener'].severity, 'warn');
  assert.deepEqual(resolved.rules['bullet-length'].options, { min: 25, max: 200 });
});

test('a rule can be turned off, raised, or given options', () => {
  const resolved = resolveConfig({ rules: { 'passive-voice': 'off', filler: 'error', 'bullet-length': ['info', { max: 150 }] } });
  assert.equal(resolved.rules['passive-voice'].severity, 'off');
  assert.equal(resolved.rules.filler.severity, 'error');
  assert.deepEqual(resolved.rules['bullet-length'], { severity: 'info', options: { min: 25, max: 150 } });
});

test('mistakes in a config are reported, not ignored', () => {
  assert.throws(() => resolveConfig({ rules: { 'weak-openers': 'off' } }), ConfigError);
  assert.throws(() => resolveConfig({ rules: { filler: 'loud' } }), /severity "loud"/);
  assert.throws(() => resolveConfig({ rules: { filler: 3 } }), ConfigError);
  assert.throws(() => resolveConfig({ rules: { filler: ['warn', 'oops'] } }), ConfigError);
  assert.throws(() => resolveConfig({ rule: {} }), /Unknown config key "rule"/);
  assert.throws(() => resolveConfig({ ignorePaths: 'work' }), ConfigError);
  assert.throws(() => resolveConfig([]), ConfigError);
});

test('ignore patterns match a path and everything under it', () => {
  assert.ok(pathMatcher('volunteer')('volunteer[0].highlights[1]'));
  assert.ok(pathMatcher('work[1]')('work[1].highlights[0]'));
  assert.ok(pathMatcher('work[1]')('work[1]'));
  assert.ok(!pathMatcher('work[1]')('work[10].highlights[0]'));
  assert.ok(pathMatcher('work[*].summary')('work[3].summary'));
  assert.ok(!pathMatcher('work[*].summary')('work[3].highlights[0]'));
  assert.ok(!pathMatcher('work')('workshop'));
  assert.ok(!pathMatcher('work')(null));
});

test('settings change what lint reports', () => {
  const source = JSON.stringify({
    basics: { name: 'A', email: 'a@b.co' },
    work: [{ name: 'Acme', highlights: ['Responsible for the shop floor layout'] }],
    volunteer: [{ organization: 'Food Bank', highlights: ['Responsible for sorting donations'] }],
  });
  const ids = (config) => lint(source, { config }).messages.filter((m) => m.ruleId === 'weak-opener');
  assert.equal(ids({}).length, 2);
  assert.equal(ids({ ignorePaths: ['volunteer'] }).length, 1);
  assert.equal(ids({ rules: { 'weak-opener': 'off' } }).length, 0);
  assert.equal(ids({ rules: { 'weak-opener': 'error' } })[0].severity, 'error');
});
