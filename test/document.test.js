import assert from 'node:assert/strict';
import { test } from 'node:test';

import { detex, documentFromJson, documentFromTex, documentFromText, formatFromFileName } from '../src/document.js';

test('reads entries, bullets, and positions from JSON Resume', () => {
  const source = JSON.stringify(
    {
      basics: { name: 'A', summary: 'Short summary.' },
      work: [{ name: 'Acme', position: 'Intern', startDate: '2020-05', endDate: '2020-08', summary: 'Summer role.', highlights: ['Built a jig', 'Ran 40 tests'] }],
      projects: [{ name: 'Lift', description: 'A lift.', highlights: ['Designed the frame'] }],
      education: [{ institution: 'State', area: 'ME', studyType: 'BS' }],
    },
    null,
    2,
  );
  const doc = documentFromJson(source);
  assert.equal(doc.format, 'json');
  assert.deepEqual(doc.entries.map((e) => [e.section, e.label]), [
    ['work', 'Intern, Acme'],
    ['projects', 'Lift'],
    ['education', 'BS, ME, State'],
  ]);
  assert.deepEqual(doc.bullets.map((b) => b.path), ['work[0].highlights[0]', 'work[0].highlights[1]', 'projects[0].highlights[0]']);
  assert.deepEqual(doc.prose.map((p) => p.path), ['basics.summary', 'work[0].summary', 'projects[0].description']);
  const lines = source.split('\n');
  for (const bullet of doc.bullets) {
    assert.ok(lines[bullet.line - 1].includes(bullet.text), `line ${bullet.line} holds "${bullet.text}"`);
  }
  assert.equal(doc.entries[0].endDate, '2020-08');
});

test('skips values of the wrong type instead of crashing', () => {
  const doc = documentFromJson('{"work": [{"name": "Acme", "highlights": "not a list"}, "oops"], "projects": {}}');
  assert.equal(doc.entries.length, 1);
  assert.equal(doc.bullets.length, 0);
});

test('reads bullets, headings, and wrapped lines from Markdown', () => {
  const doc = documentFromText(
    ['## Experience', '', '### Intern, Acme', '', '- Built a jig that', '  cut setup time', '* Ran 40 tests', '', 'Volunteer, Food Bank', '• Sorted donations', '', '## Skills', '- CAD: SolidWorks'].join('\n'),
  );
  assert.deepEqual(doc.entries.map((e) => e.label), ['Intern, Acme', 'Volunteer, Food Bank']);
  assert.deepEqual(doc.bullets.map((b) => b.text), ['Built a jig that cut setup time', 'Ran 40 tests', 'Sorted donations']);
  assert.deepEqual(doc.bullets.map((b) => b.line), [5, 7, 10]);
  assert.equal(doc.bullets[0].column, 3);
  assert.equal(doc.entries[0].line, 3);
});

test('treats an all-caps line as a section heading in plain text', () => {
  const doc = documentFromText('WORK EXPERIENCE\nAcme, Intern\n- Built a jig\n\nTECHNICAL SKILLS\n- Python, C++');
  assert.equal(doc.bullets.length, 1);
  assert.equal(doc.entries[0].section, 'WORK EXPERIENCE');
});

test('reads \\resumeItem and \\item bullets from LaTeX', () => {
  const source = [
    '\\section{Experience}',
    '\\resumeSubheading{Acme}{Raleigh}{Intern}{2020}',
    '  \\resumeItemListStart',
    '    \\resumeItem{Built a \\textbf{jig} that cut setup by 64\\%} % a comment',
    '    \\resumeItem{Saved \\$5k and \\$2k}',
    '  \\resumeItemListEnd',
    '\\section{Projects}',
    '\\begin{itemize}',
    '  \\item Wrote a \\href{https://example.com}{parser}',
    '    that spans two lines',
    '  \\item[--] Second item',
    '\\end{itemize}',
    '\\section{Technical Skills}',
    '\\begin{itemize} \\item Python, C++ \\end{itemize}',
    '% \\item Commented out',
  ].join('\n');
  const doc = documentFromTex(source);
  assert.deepEqual(doc.bullets.map((b) => b.text), [
    'Built a jig that cut setup by 64%',
    'Saved $5k and $2k',
    'Wrote a parser that spans two lines',
    'Second item',
  ]);
  assert.deepEqual(doc.bullets.map((b) => b.line), [4, 5, 9, 11]);
  assert.deepEqual(doc.entries.map((e) => e.label), ['Acme, Raleigh', 'Projects']);
});

test('detex keeps the words and drops the markup', () => {
  assert.equal(detex('\\textbf{Bold} and \\emph{\\textit{nested}} text'), 'Bold and nested text');
  assert.equal(detex('R\\&D budget of \\$5,000 at 10\\% over'), 'R&D budget of $5,000 at 10% over');
  assert.equal(detex('May 2024 -- Aug 2024'), 'May 2024 \u2013 Aug 2024');
  assert.equal(detex('ran in $O(n)$ time~\\small'), 'ran in O(n) time');
  assert.equal(detex('\\href{https://x.y}{link text}'), 'link text');
});

test('picks a parser from the file name', () => {
  assert.equal(formatFromFileName('resume.json'), 'json');
  assert.equal(formatFromFileName('CV.TEX'), 'tex');
  assert.equal(formatFromFileName('resume.md'), 'text');
  assert.equal(formatFromFileName('notes'), 'text');
});
