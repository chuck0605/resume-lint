// Rules about verb tense. All four read the first word of a bullet through
// the verb list in ../verbs.js and stay silent when the word is not in it.

import { classifyOpener, pastOf } from '../verbs.js';
import { capitalize, isBefore, leadingWords, parseDate } from './helpers.js';

// "Design reviews: presented 3 proposals" opens with a label, not a verb.
const LABEL = /^[^:]{1,40}:\s/;

function opener(bullet) {
  const [first, second] = leadingWords(bullet.text, 2);
  if (LABEL.test(bullet.text.trim())) return { first, kind: 'unknown', base: null };
  return { first, ...classifyOpener(first, second) };
}

function forms(base) {
  const past = pastOf(base);
  return { present: capitalize(base), past: past ? capitalize(past) : null };
}

export const thirdPerson = {
  id: 'third-person',
  severity: 'warn',
  description: 'Bullets use "Manage" or "Managed", not "Manages".',
  run({ doc, report }) {
    for (const bullet of doc.bullets) {
      const { first, kind, base } = opener(bullet);
      if (kind !== 'third') continue;
      const { present, past } = forms(base);
      report({ item: bullet, message: `"${first}" reads like a job description. Use "${present}" or "${past}".` });
    }
  },
};

export const gerundOpener = {
  id: 'gerund-opener',
  severity: 'warn',
  description: 'Bullets open with a plain verb ("Built"), not an -ing form ("Building").',
  run({ doc, report }) {
    for (const bullet of doc.bullets) {
      const { first, kind, base } = opener(bullet);
      if (kind !== 'gerund') continue;
      const { present, past } = forms(base);
      report({ item: bullet, message: `"${first}" is softer than a plain verb. Use "${past}" or "${present}".` });
    }
  },
};

export const pastRoleTense = {
  id: 'past-role-tense',
  severity: 'warn',
  description: 'A role with an end date in the past is written in the past tense.',
  formats: ['json'],
  run({ doc, report, now }) {
    for (const entry of doc.entries) {
      const end = parseDate(entry.endDate);
      if (!end || !isBefore(end, now)) continue;
      for (const bullet of entry.bullets) {
        const { first, kind, base } = opener(bullet);
        if (kind !== 'present') continue;
        const { past } = forms(base);
        report({
          item: bullet,
          message: `"${first}" is present tense, but this role ended ${entry.endDate}. Use "${past}".`,
        });
      }
    }
  },
};

export const mixedTense = {
  id: 'mixed-tense',
  severity: 'info',
  description: 'Bullets under one heading use one tense, unless the role is ongoing.',
  formats: ['text', 'tex'],
  run({ doc, report }) {
    for (const entry of doc.entries) {
      const kinds = entry.bullets.map((bullet) => opener(bullet).kind);
      const past = kinds.filter((kind) => kind === 'past').length;
      const present = kinds.filter((kind) => kind === 'present').length;
      if (past === 0 || present === 0) continue;
      const minority = past >= present ? 'present' : 'past';
      const target = entry.bullets[kinds.indexOf(minority)];
      report({
        item: target,
        message: `"${entry.label}" mixes tenses (${past} past, ${present} present). Fine for a current role, otherwise use past.`,
      });
    }
  },
};
