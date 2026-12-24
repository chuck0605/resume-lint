import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { rules } from '../src/index.js';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

// The README is the documentation. These checks keep it from drifting away from the code.

test('the README rule table lists every rule with its default level', () => {
  const label = { error: 'error', warn: 'warn', info: 'note' };
  for (const rule of rules) {
    const row = new RegExp(`^\\| \`${rule.id}\` \\| ${label[rule.severity]} \\|`, 'm');
    assert.match(readme, row, `README is missing or mislabels the rule "${rule.id}"`);
  }
  const rows = readme.match(/^\| `[a-z-]+` \| (?:error|warn|note) \|/gm) ?? [];
  assert.equal(rows.length, rules.length, 'README lists a rule that no longer exists');
});

test('the README states the real defaults', () => {
  const defaults = Object.fromEntries(rules.map((rule) => [rule.id, rule.defaults ?? {}]));
  assert.deepEqual(defaults['bullet-length'], { min: 25, max: 200 });
  assert.match(readme, /Between 25 and 200 characters/);
  assert.equal(defaults['number-ratio'].min, 0.3);
  assert.match(readme, /At least 30% of all bullets/);
  assert.equal(defaults['summary-length'].max, 60);
  assert.match(readme, /60 words or fewer/);
  assert.equal(defaults['repeated-opener'].max, 2);
  assert.match(readme, /used at most twice/);
});

test('the config example in the README is accepted as written', async () => {
  const { resolveConfig } = await import('../src/config.js');
  const blocks = [...readme.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => JSON.parse(match[1]));
  assert.ok(blocks.length >= 1);
  for (const block of blocks) assert.doesNotThrow(() => resolveConfig(block));
});
