// Rules about numbers: a bullet with a count or a measurement is easier to
// believe than one without.

import { NUMBER_WORDS } from '../words.js';
import { plural } from './helpers.js';

/**
 * True when a bullet contains a quantity. Digits that are part of a name
 * ("3D", "IPv6", "B2B") or a year do not count.
 */
export function hasNumber(text) {
  const stripped = text
    .replace(/\b[234]D\b/gi, ' ')
    .replace(/\b[A-Za-z]+\d+[A-Za-z0-9]*\b/g, ' ')
    .replace(/\b(?:19|20)\d\d\b/g, ' ');
  if (/[%$\u20ac\u00a3]/.test(stripped) || /\d/.test(stripped)) return true;
  return stripped.toLowerCase().split(/[^a-z]+/).some((word) => NUMBER_WORDS.has(word));
}

export const noNumbers = {
  id: 'no-numbers',
  severity: 'info',
  description: 'Each job or project has at least one bullet with a number in it.',
  defaults: { minBullets: 2 },
  run({ doc, options, report }) {
    for (const entry of doc.entries) {
      const count = entry.bullets.length;
      if (count < options.minBullets) continue;
      if (entry.bullets.some((bullet) => hasNumber(bullet.text))) continue;
      report({
        entry,
        message: `None of the ${count} bullets under "${entry.label}" has a number. Add how many, how much, or how fast.`,
      });
    }
  },
};

export const numberRatio = {
  id: 'number-ratio',
  severity: 'warn',
  description: 'A share of all bullets include a number.',
  defaults: { min: 0.3, minBullets: 4 },
  run({ doc, options, report }) {
    const total = doc.bullets.length;
    if (total < options.minBullets) return;
    const withNumber = doc.bullets.filter((bullet) => hasNumber(bullet.text)).length;
    if (withNumber / total >= options.min) return;
    const percent = Math.round((withNumber / total) * 100);
    const target = Math.round(options.min * 100);
    report({
      message: `${withNumber} of ${total} ${plural(total, 'bullet')} ${plural(withNumber, 'has', 'have')} a number (${percent}%). The target is ${target}%.`,
    });
  },
};
