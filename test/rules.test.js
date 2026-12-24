import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lint } from '../src/index.js';
import { hasNumber } from '../src/rules/numbers.js';

const NOW = new Date(2026, 0, 15);

// Lint a list of bullets as one Markdown entry and return the messages for one rule.
function bulletMessages(ruleId, bullets, options) {
  const source = ['Role, Company', ...bullets.map((bullet) => `- ${bullet}`)].join('\n');
  const config = options ? { rules: { [ruleId]: options } } : {};
  return lint(source, { format: 'text', config, now: NOW }).messages.filter((m) => m.ruleId === ruleId);
}

function jsonMessages(ruleId, resume, options) {
  const config = options ? { rules: { [ruleId]: options } } : {};
  return lint(JSON.stringify(resume, null, 2), { format: 'json', config, now: NOW }).messages.filter(
    (m) => m.ruleId === ruleId,
  );
}

const flagged = (ruleId, bullet, options) => bulletMessages(ruleId, [bullet], options).length > 0;

test('weak-opener flags job-description phrasing and passes real verbs', () => {
  for (const bullet of [
    'Responsible for inspecting incoming parts',
    'Helped the team ship a release',
    'Worked on the labeling station',
    'Duties included closing the shop',
    'The team shipped a release',
    'Experience with Python and SQL',
  ]) {
    assert.ok(flagged('weak-opener', bullet), bullet);
  }
  for (const bullet of ['Inspected 200 incoming parts a week', 'Helpdesk tickets closed: 40 a week', 'Theorized a new mount']) {
    assert.ok(!flagged('weak-opener', bullet), bullet);
  }
  const [message] = bulletMessages('weak-opener', ['RESPONSIBLE FOR inspecting parts']);
  assert.match(message.message, /Opens with "RESPONSIBLE FOR"/);
  assert.ok(flagged('weak-opener', 'Was the main contact for 3 vendors'));
  assert.ok(!flagged('weak-opener', 'Was selected as 1 of 12 research fellows'));
});

test('weak-opener takes extra phrases and exceptions from options', () => {
  assert.ok(flagged('weak-opener', 'Handled returns', ['warn', { add: ['handled'] }]));
  assert.ok(!flagged('weak-opener', 'Helped 40 students pass', ['warn', { ignore: ['helped'] }]));
});

test('first-person flags pronouns but not Roman numerals or abbreviations', () => {
  for (const bullet of ['I built a parser', 'Built a parser where I led testing', 'Improved my team\'s build', 'Shipped what we promised', "I've led 3 teams"]) {
    assert.ok(flagged('first-person', bullet), bullet);
  }
  for (const bullet of [
    'Tutored 12 students in Calculus I',
    'Tutored students in Physics I and II',
    'Completed Phase I trials on time',
    'Earned a B.S. in ME with honors',
    'Wired the I/O board for 4 sensors',
    'Sold to the US market',
  ]) {
    assert.ok(!flagged('first-person', bullet), bullet);
  }
});

test('third-person and gerund-opener name both better forms', () => {
  const [third] = bulletMessages('third-person', ['Manages a backlog of 30 orders']);
  assert.match(third.message, /Use "Manage" or "Managed"/);
  const [gerund] = bulletMessages('gerund-opener', ['Planning 3 events a term']);
  assert.match(gerund.message, /Use "Planned" or "Plan"/);
  assert.ok(!flagged('gerund-opener', 'Engineering intern on the tooling team'));
  assert.ok(!flagged('third-person', 'Results doubled within a month'));
});

test('past-role-tense flags present tense only in roles that have ended', () => {
  const resume = {
    work: [
      { name: 'Past', position: 'Intern', startDate: '2024-05', endDate: '2024-08', highlights: ['Manage a backlog', 'Built a jig', 'Lead engineer on the fixture project'] },
      { name: 'Current', position: 'Assistant', startDate: '2025-01', highlights: ['Manage a backlog'] },
      { name: 'Planned end', position: 'Tutor', startDate: '2025-09', endDate: '2026-05', highlights: ['Tutor 6 students'] },
      { name: 'Same month', position: 'Tutor', startDate: '2025-09', endDate: '2026-01', highlights: ['Tutor 6 students'] },
    ],
  };
  const messages = jsonMessages('past-role-tense', resume);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].path, 'work[0].highlights[0]');
  assert.match(messages[0].message, /ended 2024-08\. Use "Managed"/);
});

test('mixed-tense notes a heading that mixes tenses when no dates are known', () => {
  assert.equal(bulletMessages('mixed-tense', ['Built a jig', 'Manage a backlog', 'Wrote a guide']).length, 1);
  assert.equal(bulletMessages('mixed-tense', ['Built a jig', 'Wrote a guide']).length, 0);
  assert.equal(bulletMessages('mixed-tense', ['Build jigs', 'Manage a backlog']).length, 0);
  // A bullet that opens with a label is not a sentence, so its first word is not a verb.
  assert.equal(bulletMessages('mixed-tense', ['Built a jig', 'Design reviews: presented 3 proposals']).length, 0);
});

test('passive-voice flags hidden actors and allows being chosen', () => {
  assert.ok(flagged('passive-voice', 'The fixture was designed to hold 4 parts'));
  assert.ok(flagged('passive-voice', 'Reports were quickly written each week'));
  assert.ok(!flagged('passive-voice', 'Was promoted to shift lead after 3 months'));
  assert.ok(!flagged('passive-voice', 'Was awarded the Dean\'s scholarship'));
  assert.ok(!flagged('passive-voice', 'Designed a fixture that holds 4 parts'));
});

test('buzzword, overused-word, and filler report the phrase they found', () => {
  assert.match(bulletMessages('buzzword', ['Team player with a strong work ethic'])[0].message, /"Team player"/);
  assert.equal(bulletMessages('buzzword', ['Team player with a strong work ethic']).length, 2);
  assert.match(bulletMessages('overused-word', ['Leveraged Python to parse logs'])[0].message, /Try "Used"/);
  assert.match(bulletMessages('overused-word', ['Built a robust parser'])[0].message, /"robust" is filler/);
  assert.match(bulletMessages('filler', ['Wrote scripts in order to parse logs'])[0].message, /can be "to"/);
  assert.match(bulletMessages('filler', ['Used various tools'])[0].message, /Name them or give a count/);
  // Whole words only.
  assert.ok(!flagged('filler', 'Measured delivery times across 3 sites'));
  assert.ok(!flagged('overused-word', 'Built a robustness test'));
});

test('filler reports "etc." once and leaves an opening "Responsible for" to weak-opener', () => {
  assert.equal(bulletMessages('filler', ['Fixed printers, routers, etc.']).length, 1);
  assert.equal(bulletMessages('filler', ['Responsible for the shop']).length, 0);
  assert.equal(bulletMessages('filler', ['Was the person responsible for the shop']).length, 1);
});

test('hasNumber counts quantities and ignores names and years', () => {
  for (const text of ['Cut setup time by 64%', 'Saved $5k', 'Trained two interns', 'Ran 40 cycles', 'Made it 10x faster', 'Doubled output']) {
    assert.ok(hasNumber(text), text);
  }
  for (const text of ['Printed parts on the 3D printers', 'Moved the API to IPv6', 'Sold to B2B buyers', 'Interned in 2024', 'Wrote the ES6 build', 'Built a parser']) {
    assert.ok(!hasNumber(text), text);
  }
});

test('no-numbers and number-ratio look at entries and the whole resume', () => {
  assert.equal(bulletMessages('no-numbers', ['Built a jig', 'Wrote a guide']).length, 1);
  assert.equal(bulletMessages('no-numbers', ['Built a jig', 'Wrote a guide for 30 members']).length, 0);
  assert.equal(bulletMessages('no-numbers', ['Built a jig']).length, 0);

  const few = ['Built a jig', 'Wrote a guide', 'Fixed a printer', 'Ran 40 cycles', 'Led a club'];
  const [ratio] = bulletMessages('number-ratio', few);
  assert.match(ratio.message, /1 of 5 bullets has a number \(20%\)\. The target is 30%\./);
  assert.equal(ratio.line, null);
  assert.equal(bulletMessages('number-ratio', few, ['warn', { min: 0.2 }]).length, 0);
  assert.equal(bulletMessages('number-ratio', few.slice(0, 3)).length, 0);
});

test('bullet-length flags both ends and honors options', () => {
  assert.ok(flagged('bullet-length', 'Fixed bugs'));
  assert.ok(flagged('bullet-length', `Built ${'a very long description of work '.repeat(8)}`));
  assert.ok(!flagged('bullet-length', 'Built a drill fixture that cut setup time from 14 minutes to 5'));
  assert.ok(!flagged('bullet-length', 'Fixed bugs', ['warn', { min: 5 }]));
});

test('repeated-opener reports a verb used more often than allowed', () => {
  const messages = bulletMessages('repeated-opener', ['Designed a lift', 'Designed a mount', 'Designed a test plan', 'Built a frame']);
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /"Designed" opens 3 bullets/);
  assert.equal(bulletMessages('repeated-opener', ['Designed a lift', 'Designed a mount']).length, 0);
});

test('duplicate ignores case and punctuation', () => {
  const messages = bulletMessages('duplicate', ['Built a drill fixture for the shop.', 'Wrote a guide', 'built a drill fixture, for the shop']);
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /Same text as line 2/);
});

test('trailing-period asks for one style', () => {
  const mixed = ['Built a jig.', 'Wrote a guide', 'Ran 40 tests'];
  const messages = bulletMessages('trailing-period', mixed);
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /Ends with a period, but most bullets do not/);
  assert.equal(bulletMessages('trailing-period', ['Built a jig.', 'Wrote a guide.']).length, 0);
  assert.equal(bulletMessages('trailing-period', mixed, ['warn', { style: 'always' }]).length, 2);
  assert.equal(bulletMessages('trailing-period', mixed, ['warn', { style: 'never' }]).length, 1);
});

test('capitalization allows names that start lowercase', () => {
  assert.ok(flagged('capitalization', 'built a jig for the shop'));
  assert.ok(!flagged('capitalization', 'iOS app with 2,000 installs'));
  assert.ok(!flagged('capitalization', 'npm package with 300 weekly downloads'));
  assert.ok(!flagged('capitalization', '40 load cycles without a failure'));
});

test('whitespace and repeated-word catch typos', () => {
  assert.match(bulletMessages('whitespace', ['Built  a jig'])[0].message, /Two spaces/);
  assert.match(bulletMessages('whitespace', ['Built a jig , then tested it'])[0].message, /Space before ","/);
  assert.equal(bulletMessages('whitespace', ['Built a jig, then tested it: it held.']).length, 0);
  assert.match(bulletMessages('repeated-word', ['Built the the jig'])[0].message, /"the the"/);
  assert.equal(bulletMessages('repeated-word', ['Built the jig, then the stand']).length, 0);
});

test('date rules catch unreadable, reversed, and out-of-order dates', () => {
  const resume = {
    work: [
      { name: 'Old', position: 'A', startDate: '2022-01', endDate: '2022-06', highlights: ['Built a jig'] },
      { name: 'New', position: 'B', startDate: '2024-01', endDate: 'Present', highlights: ['Built a jig'] },
      { name: 'Backwards', position: 'C', startDate: '2023-05', endDate: '2023-01', highlights: ['Built a jig'] },
      { name: 'Coarse', position: 'D', startDate: '2021-06', endDate: '2021', highlights: ['Built a jig'] },
    ],
    education: [{ institution: 'State', startDate: '2020-13' }],
    awards: [{ title: 'Prize', date: '2024-02-30' }],
  };
  const format = jsonMessages('date-format', resume);
  assert.deepEqual(format.map((m) => m.path), ['work[1].endDate', 'education[0].startDate', 'awards[0].date']);
  assert.match(format[0].message, /"Present" is not a date/);

  const range = jsonMessages('date-range', resume);
  assert.deepEqual(range.map((m) => m.path), ['work[2]']);

  const order = jsonMessages('date-order', resume);
  assert.equal(order.length, 1);
  assert.equal(order[0].path, 'work[1]');
});

test('date-order accepts newest first with the current role on top', () => {
  const resume = {
    work: [
      { name: 'Now', startDate: '2025-01', highlights: ['Build jigs'] },
      { name: 'Then', startDate: '2024-05', endDate: '2024-08', highlights: ['Built a jig'] },
      { name: 'Before', startDate: '2023-05', endDate: '2023-08', highlights: ['Built a jig'] },
    ],
  };
  assert.equal(jsonMessages('date-order', resume).length, 0);
});

test('contact rules check the name, email, and links', () => {
  assert.deepEqual(jsonMessages('contact-missing', { basics: {} }).map((m) => m.path), ['basics.name', 'basics.email']);
  assert.equal(jsonMessages('contact-missing', { basics: { name: 'A', email: 'a@b.co' } }).length, 0);

  const resume = {
    basics: { name: 'A', email: 'not-an-email', url: 'example.com', profiles: [{ network: 'X', url: 'https://x.example/a' }, { network: 'Y', url: 'www.y.example' }] },
    projects: [{ name: 'P', url: 'ftp://files.example/p' }],
  };
  assert.deepEqual(jsonMessages('contact-format', resume).map((m) => m.path), ['basics.email', 'basics.url', 'basics.profiles[1].url', 'projects[0].url']);
});

test('structure reports the wrong shape instead of throwing', () => {
  assert.match(jsonMessages('structure', [])[0].message, /should be a JSON object/);
  const messages = jsonMessages('structure', { basics: [], work: {}, projects: [{ highlights: 'one' }, 'two'], skills: [{ keywords: [1] }] });
  assert.deepEqual(messages.map((m) => m.path), ['basics', 'work', 'projects[0].highlights', 'projects[1]', 'skills[0].keywords']);
});

test('empty and summary-length cover blank and oversized fields', () => {
  const resume = {
    basics: { summary: Array.from({ length: 70 }, () => 'word').join(' ') },
    work: [{ name: 'Acme', position: 'Intern', highlights: ['  ', 'Built a jig'] }, { name: 'Blank', position: 'Intern' }],
    education: [{ institution: 'State' }],
  };
  assert.deepEqual(jsonMessages('empty', resume).map((m) => m.path), ['work[0].highlights[0]', 'work[1]']);
  assert.match(jsonMessages('summary-length', resume)[0].message, /Summary is 70 words/);
  assert.equal(jsonMessages('summary-length', resume, ['info', { max: 80 }]).length, 0);
});

test('a clean resume produces no messages', () => {
  const resume = {
    basics: { name: 'Alex Rivera', email: 'alex@example.com', url: 'https://alex.example.com', summary: 'Builds fixtures and test rigs.' },
    work: [
      { name: 'Makerspace', position: 'Shop Assistant', startDate: '2025-09', highlights: ['Train 12 new members a month on the laser cutter', 'Keep 6 printers running with weekly maintenance'] },
      { name: 'Northwind', position: 'Intern', startDate: '2025-05', endDate: '2025-08', highlights: ['Redesigned a drill fixture, cutting setup time from 14 minutes to 5', 'Inspected 200 incoming parts a week against drawings'] },
    ],
    education: [{ institution: 'State University', area: 'Mechanical Engineering', studyType: 'B.S.', startDate: '2024-08', endDate: '2028-05' }],
  };
  const result = lint(JSON.stringify(resume, null, 2), { now: NOW });
  assert.deepEqual(result.messages, []);
  assert.equal(result.bulletCount, 4);
});

test('messages come back in file order', () => {
  const source = '- Helped with stuff\n- Built  a jig\n- Responsible for the shop';
  const lines = lint(source, { format: 'text', now: NOW }).messages.map((m) => m.line ?? Infinity);
  assert.deepEqual(lines, [...lines].sort((a, b) => a - b));
});
