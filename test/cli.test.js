import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const bin = join(here, '..', 'bin', 'resume-lint.js');
const fixture = (name) => join(here, 'fixtures', name);

function run(args, { input, cwd = here } = {}) {
  const result = spawnSync(process.execPath, [bin, ...args], { input, cwd, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test('exits 0 and says so when the resume is clean', () => {
  const { status, stdout } = run([fixture('clean.json')]);
  assert.equal(status, 0);
  assert.match(stdout, /No problems found in 2 bullets\./);
});

test('exits 1 and lists problems under the bullet they belong to', () => {
  const { status, stdout } = run([fixture('messy.json')]);
  assert.equal(status, 1);
  assert.match(stdout, /work\[0\]\.highlights\[0\] {2}line 10/);
  assert.match(stdout, /warn {3}Opens with "Responsible for"/);
  assert.match(stdout, /error {2}"alexrivera\.example\.com" is not a full link/);
  assert.match(stdout, /1 error, 2 warnings, 0 notes/);
});

test('prints JSON that round-trips', () => {
  const { status, stdout } = run(['--format', 'json', fixture('messy.json')]);
  assert.equal(status, 1);
  const [result] = JSON.parse(stdout);
  assert.equal(result.errorCount, 1);
  assert.equal(result.warningCount, 2);
  assert.deepEqual(Object.keys(result.messages[0]), ['ruleId', 'severity', 'message', 'path', 'line', 'column', 'text']);
});

test('prints GitHub annotations with line numbers', () => {
  const { stdout } = run(['-f', 'github', fixture('messy.json')]);
  const lines = stdout.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines.some((line) => /^::error file=.*messy\.json,line=2,col=\d+,title=resume-lint \(contact-format\)::/.test(line)));
  assert.ok(lines.some((line) => /^::warning file=.*,line=10,col=10,title=resume-lint \(weak-opener\)::Opens with/.test(line)));
});

test('--quiet keeps errors only', () => {
  const { status, stdout } = run(['--quiet', fixture('messy.json')]);
  assert.equal(status, 1);
  assert.doesNotMatch(stdout, /weak-opener/);
  assert.match(stdout, /1 error, 0 warnings, 0 notes/);
});

test('--max-warnings turns too many warnings into a failure', () => {
  const args = ['--config', fixture('with-config/.resumelintrc.json'), fixture('messy.json')];
  assert.equal(run(args).status, 0);
  assert.equal(run(['--max-warnings', '5', ...args]).status, 0);
  const strict = run(['--max-warnings', '0', ...args]);
  assert.equal(strict.status, 1);
  assert.match(strict.stderr, /more than the 0 allowed/);
});

test('picks up a config file next to the resume, unless told not to', () => {
  const withConfig = run([fixture('with-config/resume.json')]);
  assert.equal(withConfig.status, 0);
  assert.doesNotMatch(withConfig.stdout, /weak-opener/);
  assert.match(withConfig.stdout, /0 errors, 2 warnings/);

  const without = run(['--no-config', fixture('with-config/resume.json')]);
  assert.equal(without.status, 1);
  assert.match(without.stdout, /weak-opener/);
});

test('reads standard input', () => {
  const json = run(['-'], { input: '{"basics":{"name":"A","email":"a@b.co"},"work":[{"name":"X","highlights":["Helped with the launch of 3 products"]}]}' });
  assert.equal(json.status, 0);
  assert.match(json.stdout, /<stdin>/);
  assert.match(json.stdout, /Opens with "Helped"/);

  const text = run(['--input', 'text', '-'], { input: '- Responsible for the shop\n' });
  assert.match(text.stdout, /line 1/);
});

test('lints several files in one run', () => {
  const { status, stdout } = run([fixture('clean.json'), fixture('messy.json')]);
  assert.equal(status, 1);
  assert.doesNotMatch(stdout, /clean\.json/);
  assert.match(stdout, /messy\.json/);
});

test('exits 2 with a plain message when it cannot run', () => {
  const cases = [
    [[fixture('broken.json')], /is not valid JSON: Trailing comma before "}" at line 2, column 36/],
    [[fixture('missing.json')], /Could not read .*missing\.json: no such file/],
    [[], /No file given/],
    [['--format', 'xml', fixture('clean.json')], /Unknown format "xml"/],
    [['--frobnicate'], /Unknown option --frobnicate/],
    [['--max-warnings', 'many', fixture('clean.json')], /needs a whole number/],
    [['--config'], /--config needs a value/],
    [['--config', fixture('broken.json'), fixture('clean.json')], /Could not read config/],
  ];
  for (const [args, pattern] of cases) {
    const { status, stderr, stdout } = run(args);
    assert.equal(status, 2, args.join(' '));
    assert.match(stderr, pattern);
    assert.equal(stdout, '');
  }
});

test('--help, --version, and --list-rules print and exit 0', () => {
  assert.match(run(['--help']).stdout, /^Usage: resume-lint/);
  assert.match(run(['--version']).stdout, /^\d+\.\d+\.\d+\n$/);
  const list = run(['--list-rules']);
  assert.equal(list.status, 0);
  assert.match(list.stdout, /^weak-opener\s+warn\s+/m);
});
