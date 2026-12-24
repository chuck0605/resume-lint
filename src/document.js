// Turns a resume in any supported format into one shape the rules can read:
// a list of entries (a job, a project), each with its bullets, plus the
// free-text fields such as a summary.

import { parseWithLocations } from './json-locate.js';

/**
 * @typedef {object} Item
 * @property {'bullet'|'prose'} kind
 * @property {string} text
 * @property {string|null} path    JSON path such as `work[0].highlights[2]`, or null
 * @property {number|null} line    1-based line in the source
 * @property {number|null} column  1-based column in the source
 * @property {Entry|null} entry
 *
 * @typedef {object} Entry
 * @property {string} section
 * @property {string} label
 * @property {string|null} path
 * @property {number|null} line
 * @property {string|null} startDate
 * @property {string|null} endDate
 * @property {boolean} dated   true when the format carries dates for this entry
 * @property {Item[]} bullets
 * @property {Item[]} prose
 *
 * @typedef {object} ResumeDocument
 * @property {'json'|'text'|'tex'} format
 * @property {Entry[]} entries
 * @property {Item[]} bullets
 * @property {Item[]} prose
 * @property {object|null} raw        the parsed JSON, when the format is JSON
 * @property {(path: string) => ({line: number, column: number}|null)} locate
 */

function finish(format, entries, looseProse, raw, locate) {
  const bullets = entries.flatMap((entry) => entry.bullets);
  const prose = [...looseProse, ...entries.flatMap((entry) => entry.prose)];
  return { format, entries, bullets, prose, raw, locate };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  return typeof value === 'string' ? value : '';
}

function joinLabel(...parts) {
  return parts.map((part) => text(part).trim()).filter(Boolean).join(', ');
}

// Which JSON Resume sections hold entries, and where their text lives.
const JSON_SECTIONS = [
  { key: 'work', label: (e) => joinLabel(e.position, e.name), bullets: 'highlights', prose: ['summary', 'description'] },
  { key: 'volunteer', label: (e) => joinLabel(e.position, e.organization), bullets: 'highlights', prose: ['summary'] },
  { key: 'projects', label: (e) => joinLabel(e.name), bullets: 'highlights', prose: ['description'] },
  { key: 'education', label: (e) => joinLabel(e.studyType, e.area, e.institution), bullets: null, prose: [] },
  { key: 'awards', label: (e) => joinLabel(e.title), bullets: null, prose: ['summary'], date: 'date' },
  { key: 'certificates', label: (e) => joinLabel(e.name), bullets: null, prose: [], date: 'date' },
  { key: 'publications', label: (e) => joinLabel(e.name), bullets: null, prose: ['summary'], date: 'releaseDate' },
];

/**
 * Build a document from JSON Resume source text (https://jsonresume.org/schema).
 * Throws JsonSyntaxError when the text is not valid JSON.
 *
 * @param {string} source
 * @returns {ResumeDocument}
 */
export function documentFromJson(source) {
  const { value, locations } = parseWithLocations(source);
  const locate = (path) => locations.get(path) ?? null;
  const raw = isPlainObject(value) ? value : {};
  const entries = [];
  const looseProse = [];

  const makeItem = (kind, path, entry) => {
    const at = locate(path);
    return { kind, text: '', path, line: at?.line ?? null, column: at?.column ?? null, entry };
  };

  if (isPlainObject(raw.basics) && typeof raw.basics.summary === 'string') {
    const item = makeItem('prose', 'basics.summary', null);
    item.text = raw.basics.summary;
    looseProse.push(item);
  }

  for (const section of JSON_SECTIONS) {
    const list = raw[section.key];
    if (!Array.isArray(list)) continue;
    list.forEach((record, index) => {
      if (!isPlainObject(record)) return;
      const path = `${section.key}[${index}]`;
      const entry = {
        section: section.key,
        label: section.label(record) || `${section.key} ${index + 1}`,
        path,
        line: locate(path)?.line ?? null,
        startDate: typeof record.startDate === 'string' ? record.startDate : null,
        endDate: typeof record.endDate === 'string' ? record.endDate : null,
        dateField: section.date ?? null,
        dated: true,
        bullets: [],
        prose: [],
        record,
      };
      if (section.bullets && Array.isArray(record[section.bullets])) {
        record[section.bullets].forEach((bullet, n) => {
          if (typeof bullet !== 'string') return;
          const item = makeItem('bullet', `${path}.${section.bullets}[${n}]`, entry);
          item.text = bullet;
          entry.bullets.push(item);
        });
      }
      for (const field of section.prose) {
        if (typeof record[field] !== 'string') continue;
        const item = makeItem('prose', `${path}.${field}`, entry);
        item.text = record[field];
        entry.prose.push(item);
      }
      entries.push(entry);
    });
  }

  return finish('json', entries, looseProse, raw, locate);
}

// In plain text and LaTeX every list item looks like a bullet. Items under
// these headings are lists of things (skills, courses), not accomplishments,
// so the wording rules do not apply to them.
const LIST_SECTION = /skill|coursework|courses|language|interest|certif|reference|contact|education|award|honou?r/i;

function isListSection(section) {
  return section !== null && LIST_SECTION.test(section);
}

const BULLET = /^(\s*)(?:[-*+\u2022\u00b7\u25aa\u25e6\u2023\u2013\u2014]|\d{1,2}[.)])\s+(\S.*?)\s*$/;
const MARKDOWN_HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/;
const CAPS_HEADING = /^[A-Z][A-Z &/,-]{2,39}$/;

function newEntry(section, label, line) {
  return {
    section: section ?? 'resume',
    label,
    path: null,
    line,
    startDate: null,
    endDate: null,
    dateField: null,
    dated: false,
    bullets: [],
    prose: [],
    record: null,
  };
}

/**
 * Build a document from plain text or Markdown. Lines that start with a
 * bullet marker are bullets. The nearest line above a run of bullets is
 * treated as the heading for that entry.
 *
 * @param {string} source
 * @returns {ResumeDocument}
 */
export function documentFromText(source) {
  const lines = source.replace(/^\ufeff/, '').split(/\r?\n/);
  const entries = [];
  let section = null;
  let sectionLine = null;
  let entry = null;
  let lastBullet = null;

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    if (rawLine.trim() === '') {
      lastBullet = null;
      return;
    }
    const heading = MARKDOWN_HEADING.exec(rawLine);
    if (heading || CAPS_HEADING.test(rawLine.trim())) {
      section = (heading ? heading[1] : rawLine.trim()).replace(/[*_`]/g, '');
      sectionLine = lineNumber;
      entry = null;
      lastBullet = null;
      return;
    }
    const bullet = BULLET.exec(rawLine);
    if (bullet) {
      if (isListSection(section)) return;
      if (!entry) {
        entry = newEntry(section, section ?? 'Bullets', sectionLine ?? lineNumber);
        entries.push(entry);
      }
      lastBullet = {
        kind: 'bullet',
        text: bullet[2],
        path: null,
        line: lineNumber,
        column: rawLine.indexOf(bullet[2]) + 1,
        entry,
      };
      entry.bullets.push(lastBullet);
      return;
    }
    if (lastBullet && /^\s{2,}\S/.test(rawLine)) {
      // An indented line under a bullet is the rest of a wrapped bullet.
      lastBullet.text += ` ${rawLine.trim()}`;
      return;
    }
    entry = newEntry(section, rawLine.trim().replace(/[*_`]/g, '').slice(0, 80), lineNumber);
    entries.push(entry);
    lastBullet = null;
  });

  return finish('text', entries.filter((e) => e.bullets.length > 0), [], null, () => null);
}

/**
 * Strip LaTeX markup from a fragment and return the words a reader sees.
 * Handles the commands that show up inside resume bullets. It is not a
 * LaTeX interpreter.
 *
 * @param {string} input
 * @returns {string}
 */
export function detex(input) {
  let s = input;
  s = s.replace(/\\\\(?:\[[^\]]*\])?/g, ' ');
  s = s.replace(/(?<!\\)\$([^$]*?)(?<!\\)\$/g, '$1');
  s = s.replace(/\\href\s*\{[^{}]*\}\s*\{([^{}]*)\}/g, '$1');
  s = s.replace(/\\url\s*\{([^{}]*)\}/g, '$1');
  for (let pass = 0; pass < 8; pass++) {
    const next = s.replace(/\\[a-zA-Z]+\*?\s*\{([^{}]*)\}/g, '$1');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\\([&%$#_{}])/g, '$1');
  s = s.replace(/\\[a-zA-Z]+\*?/g, ' ');
  s = s.replace(/[{}]/g, '');
  s = s.replace(/~/g, ' ').replace(/---/g, '\u2014').replace(/--/g, '\u2013').replace(/``|''/g, '"');
  return s.replace(/\s+/g, ' ').trim();
}

// Read a balanced {...} group that starts at or after `from`. Returns the
// content without the outer braces and the index just past the closing brace.
function readGroup(source, from) {
  let i = from;
  while (i < source.length && /\s/.test(source[i])) i++;
  if (source[i] !== '{') return null;
  let depth = 0;
  for (let k = i; k < source.length; k++) {
    if (source[k] === '\\') {
      k++;
      continue;
    }
    if (source[k] === '{') depth++;
    else if (source[k] === '}') {
      depth--;
      if (depth === 0) return { content: source.slice(i + 1, k), end: k + 1 };
    }
  }
  return null;
}

const TEX_TOKEN = /\\(section|subsection|resumeSubheading|resumeSubSubheading|resumeProjectHeading|cventry|resumeItem|item)(?![a-zA-Z])\*?/g;
const TEX_ITEM_END = /\\(?:item|resumeItem|end|begin|section|subsection|resumeSubheading|resumeSubSubheading|resumeProjectHeading|resumeItemListEnd|resumeSubHeadingListEnd|cventry)(?![a-zA-Z])|\n[ \t]*\n/g;
const TEX_HEADING_ARGS = { resumeSubheading: 4, resumeSubSubheading: 2, resumeProjectHeading: 2, cventry: 6 };

/**
 * Build a document from LaTeX source. Bullets are `\item` lines and
 * `\resumeItem{...}` calls, the two forms common resume templates use.
 *
 * @param {string} source
 * @returns {ResumeDocument}
 */
export function documentFromTex(source) {
  // Blank out comments but keep every character position, so line numbers hold.
  const clean = source.replace(/(?<!\\)%[^\n]*/g, (comment) => ' '.repeat(comment.length));
  const lineStarts = [0];
  for (let k = 0; k < clean.length; k++) if (clean[k] === '\n') lineStarts.push(k + 1);
  const positionOf = (index) => {
    let line = 0;
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= index) line++;
    return { line: line + 1, column: index - lineStarts[line] + 1 };
  };

  const entries = [];
  let section = null;
  let entry = null;

  TEX_TOKEN.lastIndex = 0;
  for (let match = TEX_TOKEN.exec(clean); match; match = TEX_TOKEN.exec(clean)) {
    const name = match[1];
    const after = match.index + match[0].length;
    const at = positionOf(match.index);

    if (name === 'section' || name === 'subsection') {
      const group = readGroup(clean, after);
      if (group) {
        section = detex(group.content);
        entry = null;
        TEX_TOKEN.lastIndex = group.end;
      }
      continue;
    }

    if (name in TEX_HEADING_ARGS) {
      const parts = [];
      let cursor = after;
      for (let n = 0; n < TEX_HEADING_ARGS[name]; n++) {
        const group = readGroup(clean, cursor);
        if (!group) break;
        parts.push(detex(group.content));
        cursor = group.end;
      }
      entry = newEntry(section, parts.filter(Boolean).slice(0, 2).join(', ').slice(0, 80) || section || 'Entry', at.line);
      entries.push(entry);
      TEX_TOKEN.lastIndex = cursor;
      continue;
    }

    let content;
    let contentStart;
    if (name === 'resumeItem') {
      const group = readGroup(clean, after);
      if (!group) continue;
      content = group.content;
      contentStart = clean.indexOf('{', after) + 1;
      TEX_TOKEN.lastIndex = group.end;
    } else {
      // \item[label] text, running to the next item or the end of the list.
      let start = after;
      const label = /^\s*\[[^\]]*\]/.exec(clean.slice(start));
      if (label) start += label[0].length;
      TEX_ITEM_END.lastIndex = start;
      const end = TEX_ITEM_END.exec(clean);
      const stop = end ? end.index : clean.length;
      content = clean.slice(start, stop);
      contentStart = start + (content.length - content.trimStart().length);
      TEX_TOKEN.lastIndex = stop;
    }

    const bulletText = detex(content);
    if (!bulletText || isListSection(section)) continue;
    if (!entry) {
      entry = newEntry(section, section ?? 'Bullets', at.line);
      entries.push(entry);
    }
    const where = positionOf(contentStart);
    entry.bullets.push({ kind: 'bullet', text: bulletText, path: null, line: where.line, column: where.column, entry });
  }

  return finish('tex', entries.filter((e) => e.bullets.length > 0), [], null, () => null);
}

/**
 * Pick a parser from a file name.
 * @param {string} fileName
 * @returns {'json'|'text'|'tex'}
 */
export function formatFromFileName(fileName) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.tex')) return 'tex';
  return 'text';
}

/**
 * @param {string} source
 * @param {'json'|'text'|'tex'} format
 * @returns {ResumeDocument}
 */
export function parseResume(source, format) {
  if (format === 'json') return documentFromJson(source);
  if (format === 'tex') return documentFromTex(source);
  return documentFromText(source);
}
