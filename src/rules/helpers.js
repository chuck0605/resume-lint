// Small text helpers shared by the rules.

export function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Find a word or phrase in text, matching whole words only and ignoring case.
 * Returns the matched text as it appears in the source and where it starts, or null.
 */
export function findPhrase(text, phrase) {
  const pattern = new RegExp(`(?<![\\w-])${escapeRegExp(phrase)}(?![\\w-])`, 'i');
  const match = pattern.exec(text);
  return match ? { found: match[0], index: match.index } : null;
}

/**
 * Find every listed phrase in a piece of text. When one hit sits inside a
 * longer one ("etc" inside "etc."), only the longer is kept. Hits come back
 * in reading order.
 *
 * @param {string} text
 * @param {Iterable<[string, unknown]>} phrases  phrase and whatever detail goes with it
 * @returns {Array<{found: string, index: number, detail: unknown}>}
 */
export function findPhrases(text, phrases) {
  const longestFirst = [...phrases].sort((a, b) => b[0].length - a[0].length);
  const hits = [];
  for (const [phrase, detail] of longestFirst) {
    const hit = findPhrase(text, phrase);
    if (!hit) continue;
    const end = hit.index + hit.found.length;
    if (hits.some((other) => hit.index >= other.index && end <= other.index + other.found.length)) continue;
    hits.push({ ...hit, detail });
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** True when `text` starts with `phrase` as whole words, ignoring case. */
export function startsWithPhrase(text, phrase) {
  if (text.length < phrase.length) return false;
  if (text.slice(0, phrase.length).toLowerCase() !== phrase) return false;
  const next = text[phrase.length];
  return next === undefined || !/[\w-]/.test(next);
}

/** The first `count` whitespace-separated words of a bullet. */
export function leadingWords(text, count = 2) {
  return text.trim().split(/\s+/).slice(0, count);
}

export function capitalize(word) {
  return word ? word[0].toUpperCase() + word.slice(1) : word;
}

export function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

/**
 * Apply a rule's `add` and `ignore` options to one of the default word lists.
 * `add` may be a list of phrases or an object of phrase to suggestion.
 */
export function wordList(defaults, options = {}) {
  const merged = new Map(defaults instanceof Map ? defaults : [...defaults].map((word) => [word, null]));
  const add = options.add ?? [];
  if (Array.isArray(add)) {
    for (const phrase of add) merged.set(String(phrase).toLowerCase(), null);
  } else {
    for (const [phrase, suggestion] of Object.entries(add)) merged.set(phrase.toLowerCase(), suggestion);
  }
  for (const phrase of options.ignore ?? []) merged.delete(String(phrase).toLowerCase());
  return merged;
}

const DATE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/**
 * Parse a JSON Resume date: YYYY, YYYY-MM, or YYYY-MM-DD.
 * Returns null when the text is not one of those or names a day that does not exist.
 */
export function parseDate(value) {
  if (typeof value !== 'string') return null;
  const match = DATE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] === undefined ? null : Number(match[2]);
  const day = match[3] === undefined ? null : Number(match[3]);
  if (month !== null && (month < 1 || month > 12)) return null;
  if (day !== null) {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day < 1 || day > daysInMonth) return null;
  }
  return { year, month, day };
}

/**
 * A number that orders dates, placing a coarse date at the end of its period.
 * "2024" sorts after "2024-06" because a role that ended "in 2024" may have
 * run through December.
 */
export function dateRank(date) {
  return date.year * 10000 + (date.month ?? 12) * 100 + (date.day ?? 31);
}

/** True when a date is strictly before the given moment, at the date's own precision. */
export function isBefore(date, now) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  if (date.year !== year) return date.year < year;
  if (date.month === null) return false;
  if (date.month !== month) return date.month < month;
  if (date.day === null) return false;
  return date.day < day;
}
