import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatGithub, formatJson, formatStylish, summarize } from '../src/formatters.js';

const result = {
  filePath: 'my resume, v2.json',
  messages: [
    { ruleId: 'weak-opener', severity: 'warn', message: 'Opens with "Helped".', path: 'work[0].highlights[0]', line: 4, column: 9, text: 'Helped out' },
    { ruleId: 'filler', severity: 'info', message: '50% of\nthis', path: 'work[0].highlights[0]', line: 4, column: 9, text: 'Helped out' },
    { ruleId: 'number-ratio', severity: 'warn', message: 'Too few numbers.', path: null, line: null, column: null, text: null },
  ],
  errorCount: 0,
  warningCount: 2,
  infoCount: 1,
  bulletCount: 1,
};

test('summarize counts across files and handles plurals', () => {
  assert.equal(summarize([result, result]).text, '0 errors, 4 warnings, 2 notes');
  assert.equal(summarize([{ errorCount: 1, warningCount: 1, infoCount: 1 }]).text, '1 error, 1 warning, 1 note');
});

test('stylish groups messages for the same bullet and labels whole-resume messages', () => {
  const output = formatStylish([result]);
  assert.equal(output.match(/Helped out/g).length, 1);
  assert.match(output, /whole resume\n {4}warn {3}Too few numbers\./);
  assert.doesNotMatch(output, /\u001b\[/);
  assert.match(formatStylish([result], { color: true }), /\u001b\[33mwarn /);
});

test('stylish truncates a long bullet in the heading', () => {
  const long = { ...result, messages: [{ ...result.messages[0], text: 'x'.repeat(300) }] };
  const line = formatStylish([long]).split('\n').find((l) => l.includes('xxx'));
  assert.ok(line.trim().length <= 96);
  assert.ok(line.endsWith('\u2026'));
});

test('github output escapes characters that would break the command', () => {
  const lines = formatGithub([result]).trim().split('\n');
  assert.equal(lines[0], '::warning file=my resume%2C v2.json,line=4,col=9,title=resume-lint (weak-opener)::Opens with "Helped".');
  assert.equal(lines[1], '::notice file=my resume%2C v2.json,line=4,col=9,title=resume-lint (filler)::50%25 of%0Athis');
  assert.equal(lines[2], '::warning file=my resume%2C v2.json,title=resume-lint (number-ratio)::Too few numbers.');
  assert.equal(formatGithub([{ ...result, messages: [] }]), '');
});

test('json output is valid JSON', () => {
  assert.deepEqual(JSON.parse(formatJson([result])), [result]);
});
