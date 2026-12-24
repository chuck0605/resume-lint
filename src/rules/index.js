// Every rule, in the order they are documented.

import { dateFormat, dateOrder, dateRange } from './dates.js';
import { noNumbers, numberRatio } from './numbers.js';
import { bulletLength, capitalization, duplicate, repeatedOpener, trailingPeriod, whitespace } from './shape.js';
import { contactFormat, contactMissing, empty, structure, summaryLength } from './structure.js';
import { gerundOpener, mixedTense, pastRoleTense, thirdPerson } from './tense.js';
import { buzzword, filler, firstPerson, overusedWord, passiveVoice, repeatedWord, weakOpener } from './wording.js';

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {'error'|'warn'|'info'} severity  Default severity.
 * @property {string} description
 * @property {Array<'json'|'text'|'tex'>} [formats]  Formats the rule applies to. All when omitted.
 * @property {object} [defaults]  Default options.
 * @property {(context: object) => void} run
 */

/** @type {Rule[]} */
export const rules = [
  weakOpener,
  firstPerson,
  thirdPerson,
  gerundOpener,
  pastRoleTense,
  mixedTense,
  passiveVoice,
  buzzword,
  overusedWord,
  filler,
  noNumbers,
  numberRatio,
  bulletLength,
  repeatedOpener,
  duplicate,
  trailingPeriod,
  capitalization,
  whitespace,
  repeatedWord,
  structure,
  contactMissing,
  contactFormat,
  dateFormat,
  dateRange,
  dateOrder,
  empty,
  summaryLength,
];
