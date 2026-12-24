// Rules about the shape of bullets: length, punctuation, spacing, and repeats.

import { capitalize, leadingWords } from './helpers.js';

function where(item) {
  if (item.line !== null) return `line ${item.line}`;
  return item.path ?? 'an earlier bullet';
}

export const bulletLength = {
  id: 'bullet-length',
  severity: 'warn',
  description: 'Bullets are long enough to say something and short enough to stay under two lines.',
  defaults: { min: 25, max: 200 },
  run({ doc, options, report }) {
    for (const bullet of doc.bullets) {
      const length = bullet.text.trim().length;
      if (length === 0) continue;
      if (length > options.max) {
        report({
          item: bullet,
          message: `${length} characters. Over ${options.max} usually runs past two lines. Split it or cut.`,
        });
      } else if (length < options.min) {
        report({ item: bullet, message: `Only ${length} characters. Add what you did and what came of it.` });
      }
    }
  },
};

export const trailingPeriod = {
  id: 'trailing-period',
  severity: 'warn',
  description: 'Bullets either all end with a period or none do.',
  defaults: { style: 'consistent' },
  run({ doc, options, report }) {
    const bullets = doc.bullets.filter((bullet) => bullet.text.trim() !== '');
    if (bullets.length < 2) return;
    const hasPeriod = (bullet) => /\.["'\u201d\u2019)]?$/.test(bullet.text.trim());
    const withPeriod = bullets.filter(hasPeriod).length;
    let wantPeriod;
    if (options.style === 'always') wantPeriod = true;
    else if (options.style === 'never') wantPeriod = false;
    else wantPeriod = withPeriod > bullets.length - withPeriod;
    if (options.style === 'consistent' && (withPeriod === 0 || withPeriod === bullets.length)) return;

    for (const bullet of bullets) {
      if (hasPeriod(bullet) === wantPeriod) continue;
      let message;
      if (options.style === 'consistent') {
        message = wantPeriod
          ? 'No period at the end, but most bullets have one. Pick one style.'
          : 'Ends with a period, but most bullets do not. Pick one style.';
      } else {
        message = wantPeriod ? 'Add a period at the end.' : 'Remove the period at the end.';
      }
      report({ item: bullet, message });
    }
  },
};

export const whitespace = {
  id: 'whitespace',
  severity: 'warn',
  description: 'No doubled spaces, stray spaces before punctuation, or padding at either end.',
  run({ doc, report }) {
    for (const item of [...doc.bullets, ...doc.prose]) {
      const text = item.text;
      if (text.trim() === '') continue;
      if (/^\s/.test(text)) report({ item, message: 'Space at the start.' });
      if (/\s$/.test(text)) report({ item, message: 'Space at the end.' });
      if (/\S {2,}\S/.test(text)) report({ item, message: 'Two spaces in a row.' });
      const before = /\S\s+([,;:.!?])(?:\s|$)/.exec(text);
      if (before) report({ item, message: `Space before "${before[1]}".` });
    }
  },
};

export const capitalization = {
  id: 'capitalization',
  severity: 'warn',
  description: 'Bullets start with a capital letter.',
  run({ doc, report }) {
    for (const bullet of doc.bullets) {
      const [first] = leadingWords(bullet.text, 1);
      if (!first || !/^[a-z]/.test(first)) continue;
      // Names that are written with a lowercase first letter: iOS, macOS, eBay, npm.
      if (/[A-Z]/.test(first) || /^(?:npm|git|curl|grep|sed|awk)\b/.test(first)) continue;
      report({ item: bullet, message: `Starts with a lowercase letter. Use "${capitalize(first)}".` });
    }
  },
};

export const repeatedOpener = {
  id: 'repeated-opener',
  severity: 'warn',
  description: 'The same opening verb is not used over and over.',
  defaults: { max: 2 },
  run({ doc, options, report }) {
    const byWord = new Map();
    for (const bullet of doc.bullets) {
      const [first] = leadingWords(bullet.text, 1);
      const key = (first ?? '').toLowerCase().replace(/[^a-z-]/g, '');
      if (key.length < 3) continue;
      if (!byWord.has(key)) byWord.set(key, []);
      byWord.get(key).push(bullet);
    }
    for (const [word, bullets] of byWord) {
      if (bullets.length <= options.max) continue;
      report({
        item: bullets[options.max],
        message: `"${capitalize(word)}" opens ${bullets.length} bullets. Vary the verb.`,
      });
    }
  },
};

export const duplicate = {
  id: 'duplicate',
  severity: 'warn',
  description: 'No two bullets say the same thing.',
  run({ doc, report }) {
    const seen = new Map();
    for (const bullet of doc.bullets) {
      const key = bullet.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (key.length < 12) continue;
      const earlier = seen.get(key);
      if (earlier) report({ item: bullet, message: `Same text as ${where(earlier)}.` });
      else seen.set(key, bullet);
    }
  },
};
