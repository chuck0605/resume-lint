import assert from 'node:assert/strict';
import { test } from 'node:test';

import { JsonSyntaxError, parseWithLocations } from '../src/json-locate.js';

const SAMPLES = [
  '{}',
  '[]',
  '"text"',
  '42',
  '-0.5e3',
  'true',
  'null',
  '{"a":1,"b":[true,false,null],"c":{"d":"e"}}',
  '{\n  "name": "Ada \\"the first\\" L.",\n  "tags": ["a\\nb", "\\u00e9\\u2014", "tab\\there"],\n  "n": [1, 2.5, -3, 1e2]\n}',
  '  [ { "deep": [ [ [ "x" ] ] ] } ]  ',
];

test('returns the same value as JSON.parse', () => {
  for (const sample of SAMPLES) {
    assert.deepEqual(parseWithLocations(sample).value, JSON.parse(sample), sample);
  }
});

test('records the line and column of each value', () => {
  const source = '{\n  "work": [\n    {\n      "highlights": [\n        "First",\n        "Second"\n      ]\n    }\n  ]\n}';
  const { locations } = parseWithLocations(source);
  assert.deepEqual(locations.get(''), { line: 1, column: 1 });
  assert.deepEqual(locations.get('work'), { line: 2, column: 11 });
  assert.deepEqual(locations.get('work[0]'), { line: 3, column: 5 });
  // For strings the column is the first character inside the quotes.
  assert.deepEqual(locations.get('work[0].highlights[0]'), { line: 5, column: 10 });
  assert.deepEqual(locations.get('work[0].highlights[1]'), { line: 6, column: 10 });
});

test('handles Windows line endings and a byte order mark', () => {
  const { value, locations } = parseWithLocations('\ufeff{\r\n  "a": "b"\r\n}');
  assert.deepEqual(value, { a: 'b' });
  assert.equal(locations.get('a').line, 2);
});

test('reports where invalid JSON goes wrong', () => {
  const cases = [
    ['{"a": 1,}', /Trailing comma/, 1],
    ['[1, 2,]', /Trailing comma/, 1],
    ['{"a": "unterminated', /Unterminated string/, 1],
    ['{\n  "a": tru\n}', /Unexpected character/, 2],
    ['{"a" 1}', /Expected ":"/, 1],
    ['{a: 1}', /property name in double quotes/, 1],
    ['{"a": 1} extra', /after the end/, 1],
    ['{"a": "line\nbreak"}', /Control character/, 1],
    ['{"a": "\\x"}', /Invalid escape/, 1],
    ['', /Unexpected end of file/, 1],
  ];
  for (const [source, pattern, line] of cases) {
    assert.throws(
      () => parseWithLocations(source),
      (error) => error instanceof JsonSyntaxError && pattern.test(error.message) && error.line === line,
      source,
    );
  }
});

test('treats a "__proto__" key as plain data', () => {
  const { value } = parseWithLocations('{"__proto__": {"polluted": true}}');
  assert.equal({}.polluted, undefined);
  assert.equal(Object.getPrototypeOf(value), Object.prototype);
  assert.deepEqual(Object.keys(value), ['__proto__']);
});

test('refuses absurdly deep nesting with a clear error', () => {
  const deep = '['.repeat(5000) + ']'.repeat(5000);
  assert.throws(() => parseWithLocations(deep), (error) => error instanceof JsonSyntaxError && /Nested too deeply/.test(error.message));
  const fine = '['.repeat(50) + ']'.repeat(50);
  assert.doesNotThrow(() => parseWithLocations(fine));
});
