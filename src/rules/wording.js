// Rules about word choice: how a bullet opens and which words it leans on.

import {
  BUZZWORDS,
  FILLER,
  IRREGULAR_PARTICIPLES,
  NON_VERB_OPENERS,
  OVERUSED_WORDS,
  PASSIVE_EXCEPTIONS,
  WEAK_OPENERS,
} from '../words.js';
import { capitalize, findPhrases, leadingWords, startsWithPhrase, wordList } from './helpers.js';

export const weakOpener = {
  id: 'weak-opener',
  severity: 'warn',
  description: 'Bullets should open with what you did, not with "Responsible for" or "Helped".',
  run({ doc, options, report }) {
    const phrases = [...wordList(WEAK_OPENERS, options)].sort((a, b) => b[0].length - a[0].length);
    for (const bullet of doc.bullets) {
      const text = bullet.text.trim();
      const hit = phrases.find(([phrase]) => startsWithPhrase(text, phrase));
      if (hit) {
        const [phrase, advice] = hit;
        const shown = text.slice(0, phrase.length);
        report({ item: bullet, message: `Opens with "${shown}". ${advice ?? 'Start with the verb for what you did.'}` });
        continue;
      }
      const [first, second] = leadingWords(text, 2);
      const word = (first ?? '').toLowerCase().replace(/[^a-z]/g, '');
      if (!NON_VERB_OPENERS.has(word)) continue;
      // "Was promoted to shift lead" is fine: being picked is the point.
      const next = (second ?? '').toLowerCase().replace(/[^a-z]/g, '');
      if ((word === 'was' || word === 'were') && PASSIVE_EXCEPTIONS.has(next)) continue;
      report({ item: bullet, message: `Opens with "${first}". Start with the verb for what you did.` });
    }
  },
};

const PRONOUN = /(?<![\w'\u2019-])(I(?:['\u2019](?:m|ve|d|ll))?|[Mm]y|[Mm]e|[Ww]e|[Oo]ur|[Mm]yself|[Oo]urselves)(?![\w-])/g;

// "I" is also a Roman numeral ("Calculus I", "Phase I and II"). Count it as a
// pronoun only where the words around it read like a sentence.
function isPronounI(text, index, length) {
  if (length > 1) return true;
  const before = text.slice(0, index).trimEnd();
  const after = text.slice(index + 1);
  const previous = /(\S+)$/.exec(before)?.[1] ?? '';
  const next = /^\s+(\S+)/.exec(after)?.[1] ?? '';
  if (!next) return false;
  if (/^(?:and|or|&|,|-|\u2013)/i.test(next)) return false;
  if (/^[A-Z]/.test(previous) && !/[.;:!?]$/.test(previous)) return false;
  return /^[a-z]/.test(next);
}

export const firstPerson = {
  id: 'first-person',
  severity: 'warn',
  description: 'Bullets leave out "I", "my", and "we".',
  defaults: { includeProse: false },
  run({ doc, options, report }) {
    const items = options.includeProse ? [...doc.bullets, ...doc.prose] : doc.bullets;
    for (const item of items) {
      PRONOUN.lastIndex = 0;
      for (let match = PRONOUN.exec(item.text); match; match = PRONOUN.exec(item.text)) {
        const word = match[1];
        if (word.startsWith('I') && !isPronounI(item.text, match.index, word.length)) continue;
        report({ item, message: `Drop "${word}". Resume bullets leave the subject out.` });
        break;
      }
    }
  },
};

function phraseRule({ id, severity, description, defaults, message }) {
  return {
    id,
    severity,
    description,
    run({ doc, options, report }) {
      const phrases = wordList(defaults, options);
      for (const item of [...doc.bullets, ...doc.prose]) {
        for (const { found, detail } of findPhrases(item.text, phrases)) {
          report({ item, message: message(found, detail) });
        }
      }
    },
  };
}

export const buzzword = phraseRule({
  id: 'buzzword',
  severity: 'warn',
  description: 'Self-descriptions like "team player" claim a trait instead of showing it.',
  defaults: BUZZWORDS,
  message: (found) => `"${found}" is a claim, not evidence. Show it with something you did.`,
});

export const overusedWord = phraseRule({
  id: 'overused-word',
  severity: 'info',
  description: 'Inflated words like "leveraged" and "seamless" read as generated. Plain words do better.',
  defaults: OVERUSED_WORDS,
  message: (found, suggestion) => {
    if (!suggestion) return `"${found}" is filler. Cut it or say what happened.`;
    const replacement = /^[A-Z]/.test(found) ? capitalize(suggestion) : suggestion;
    return `"${found}" is resume-speak. Try "${replacement}".`;
  },
});

export const filler = {
  id: 'filler',
  severity: 'info',
  description: 'Phrases that take up room without adding information.',
  run({ doc, options, report }) {
    const merged = new Map(FILLER);
    const add = options.add ?? [];
    for (const [phrase, to] of Array.isArray(add) ? add.map((p) => [p, null]) : Object.entries(add)) {
      merged.set(String(phrase).toLowerCase(), to ? { to } : { advice: 'Cut it or name the specific thing.' });
    }
    for (const phrase of options.ignore ?? []) merged.delete(String(phrase).toLowerCase());

    for (const item of [...doc.bullets, ...doc.prose]) {
      for (const { found, index, detail } of findPhrases(item.text, merged)) {
        // weak-opener already covers "Responsible for" at the start of a bullet.
        const leading = item.text.length - item.text.trimStart().length;
        if (item.kind === 'bullet' && index === leading && found.toLowerCase() === 'responsible for') continue;
        report({
          item,
          message: detail.to ? `"${found}" can be "${detail.to}".` : `"${found}" adds nothing here. ${detail.advice}`,
        });
      }
    }
  },
};

const PARTICIPLE = `(?:[a-z]+ed|${IRREGULAR_PARTICIPLES.join('|')})`;
const PASSIVE = new RegExp(`\\b(was|were|is|are|been|being)\\s+(?:[a-z]+ly\\s+)?(${PARTICIPLE})\\b`, 'i');

export const passiveVoice = {
  id: 'passive-voice',
  severity: 'info',
  description: 'Passive phrasing hides who did the work.',
  run({ doc, options, report }) {
    const allowed = new Set([...PASSIVE_EXCEPTIONS, ...(options.ignore ?? []).map((w) => String(w).toLowerCase())]);
    for (const bullet of doc.bullets) {
      const match = PASSIVE.exec(bullet.text);
      if (!match || allowed.has(match[2].toLowerCase())) continue;
      report({ item: bullet, message: `"${match[0]}" is passive. Start with the verb and say who did it.` });
    }
  },
};

const REPEAT = /\b([A-Za-z]+)\s+\1\b/i;

export const repeatedWord = {
  id: 'repeated-word',
  severity: 'warn',
  description: 'The same word twice in a row is almost always a typo.',
  run({ doc, report }) {
    for (const item of [...doc.bullets, ...doc.prose]) {
      const match = REPEAT.exec(item.text);
      if (match) report({ item, message: `"${match[0]}" repeats a word.` });
    }
  },
};
