import assert from 'node:assert/strict';
import { test } from 'node:test';

import { classifyOpener, knownVerbs, pastOf } from '../src/verbs.js';

const kind = (first, second) => classifyOpener(first, second).kind;

test('recognizes tense from the first word', () => {
  assert.equal(kind('Managed', 'a'), 'past');
  assert.equal(kind('Manage', 'a'), 'present');
  assert.equal(kind('Manages', 'a'), 'third');
  assert.equal(kind('Managing', 'a'), 'gerund');
  assert.equal(kind('Built', 'a'), 'past');
  assert.equal(kind('Led', 'a'), 'past');
  assert.equal(kind('Wrote', 'the'), 'past');
});

test('treats unknown words ending in -ed as past tense', () => {
  assert.equal(kind('Architected', 'a'), 'past');
  assert.equal(kind('Co-led', 'a'), 'past');
  assert.equal(kind('Embed', 'a'), 'unknown');
});

test('does not mistake a job title for a verb', () => {
  assert.equal(kind('Lead', 'engineer'), 'unknown');
  assert.equal(kind('Design', 'lead'), 'unknown');
  assert.equal(kind('Research', 'assistant'), 'unknown');
  assert.equal(kind('Engineering', 'intern'), 'unknown');
  assert.equal(kind('Research', 'on'), 'unknown');
  assert.equal(kind('Marketing', 'campaigns'), 'unknown');
  assert.equal(kind('Projects', 'included'), 'unknown');
});

test('still sees the verb when a noun-like word takes an object', () => {
  assert.equal(kind('Lead', 'a'), 'present');
  assert.equal(kind('Design', 'and'), 'present');
  assert.equal(kind('Leads', 'a'), 'third');
  assert.equal(kind('Engineering', 'a'), 'gerund');
  assert.equal(kind('Planning', '3'), 'gerund');
});

test('stays out of words that look the same in both tenses', () => {
  for (const word of ['Set', 'Cut', 'Put', 'Read']) assert.equal(kind(word, 'up'), 'ambiguous');
});

test('ignores prepositions and participles that end in -ing', () => {
  assert.equal(kind('During', 'the'), 'unknown');
  assert.equal(kind('Using', 'Python,'), 'unknown');
  assert.equal(kind('Including', 'a'), 'unknown');
});

test('forms the past tense, including doubled letters and irregular verbs', () => {
  const expected = {
    plan: 'planned', ship: 'shipped', debug: 'debugged', control: 'controlled', submit: 'submitted',
    study: 'studied', deploy: 'deployed', analyze: 'analyzed', halve: 'halved', lead: 'led',
    build: 'built', write: 'wrote', run: 'ran', teach: 'taught', troubleshoot: 'troubleshot',
    benchmark: 'benchmarked', edit: 'edited', develop: 'developed', budget: 'budgeted',
  };
  for (const [base, past] of Object.entries(expected)) assert.equal(pastOf(base), past, base);
  assert.equal(pastOf('notaverb'), null);
});

test('the verb list has no repeats and only lowercase words', () => {
  const verbs = knownVerbs();
  assert.equal(new Set(verbs).size, verbs.length);
  for (const verb of verbs) assert.match(verb, /^[a-z]+$/);
  assert.ok(verbs.length > 300);
});
