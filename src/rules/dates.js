// Rules about dates. These apply to JSON Resume files, where dates are fields.

import { dateRank, parseDate } from './helpers.js';

const DATED_SECTIONS = ['work', 'volunteer', 'education', 'projects'];

function dateFields(entry) {
  if (entry.dateField) return [entry.dateField];
  return ['startDate', 'endDate'];
}

export const dateFormat = {
  id: 'date-format',
  severity: 'error',
  description: 'Dates are written YYYY-MM-DD, YYYY-MM, or YYYY, as the JSON Resume schema requires.',
  formats: ['json'],
  run({ doc, report }) {
    for (const entry of doc.entries) {
      for (const field of dateFields(entry)) {
        const value = entry.record?.[field];
        if (value === undefined || value === null || value === '') continue;
        if (typeof value === 'string' && parseDate(value)) continue;
        const path = `${entry.path}.${field}`;
        const at = doc.locate(path);
        report({
          path,
          line: at?.line ?? null,
          column: at?.column ?? null,
          text: String(value),
          message: `${JSON.stringify(value)} is not a date other tools can read. Use YYYY-MM-DD, YYYY-MM, or YYYY.`,
        });
      }
    }
  },
};

export const dateRange = {
  id: 'date-range',
  severity: 'error',
  description: 'An entry does not end before it starts.',
  formats: ['json'],
  run({ doc, report }) {
    for (const entry of doc.entries) {
      const start = parseDate(entry.startDate);
      const end = parseDate(entry.endDate);
      if (!start || !end) continue;
      // Compare at the coarser of the two precisions, so 2024-06 to 2024 is fine.
      const startKey = start.year * 100 + (start.month ?? 1);
      const endKey = end.year * 100 + (end.month ?? 12);
      const sameMonth = start.month !== null && end.month !== null && startKey === endKey;
      const bad = endKey < startKey || (sameMonth && start.day !== null && end.day !== null && end.day < start.day);
      if (!bad) continue;
      report({ entry, message: `Ends (${entry.endDate}) before it starts (${entry.startDate}).` });
    }
  },
};

export const dateOrder = {
  id: 'date-order',
  severity: 'warn',
  description: 'Entries in a section run newest first.',
  formats: ['json'],
  run({ doc, report }) {
    for (const section of DATED_SECTIONS) {
      const entries = doc.entries.filter((entry) => entry.section === section);
      // An entry with no end date is ongoing and sorts above everything else.
      const rank = (entry) => {
        const end = parseDate(entry.endDate);
        const start = parseDate(entry.startDate);
        if (!end && !start) return null;
        return [end ? dateRank(end) : Infinity, start ? dateRank(start) : 0];
      };
      let previous = null;
      for (const entry of entries) {
        const current = rank(entry);
        if (current === null) continue;
        if (previous && (current[0] > previous[0] || (current[0] === previous[0] && current[1] > previous[1]))) {
          report({ entry, message: `"${entry.label}" is more recent than the entry above it. List the newest first.` });
          break;
        }
        previous = current;
      }
    }
  },
};
