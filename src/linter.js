// Runs the rules over a parsed resume and collects what they report.

import { pathMatcher, resolveConfig } from './config.js';
import { parseResume } from './document.js';
import { rules } from './rules/index.js';

const SEVERITY_ORDER = { error: 0, warn: 1, info: 2 };

/**
 * @typedef {object} LintMessage
 * @property {string} ruleId
 * @property {'error'|'warn'|'info'} severity
 * @property {string} message
 * @property {string|null} path    JSON path the message is about, when there is one
 * @property {number|null} line    1-based line in the source
 * @property {number|null} column  1-based column in the source
 * @property {string|null} text    the bullet or field the message is about
 *
 * @typedef {object} LintResult
 * @property {LintMessage[]} messages
 * @property {number} errorCount
 * @property {number} warningCount
 * @property {number} infoCount
 * @property {number} bulletCount
 */

/**
 * Lint an already parsed resume.
 *
 * @param {import('./document.js').ResumeDocument} doc
 * @param {object} [config]    See README, "Configuration".
 * @param {{ now?: Date }} [settings]  `now` decides which roles count as past. Defaults to today.
 * @returns {LintResult}
 */
export function lintDocument(doc, config = {}, settings = {}) {
  const resolved = resolveConfig(config);
  const now = settings.now ?? new Date();
  const ignored = resolved.ignorePaths.map(pathMatcher);
  const messages = [];

  for (const rule of rules) {
    const { severity, options } = resolved.rules[rule.id];
    if (severity === 'off') continue;
    if (rule.formats && !rule.formats.includes(doc.format)) continue;

    const report = ({ item, entry, message, ...place }) => {
      const source = item ?? entry ?? null;
      messages.push({
        ruleId: rule.id,
        severity,
        message,
        path: place.path ?? source?.path ?? null,
        line: place.line ?? source?.line ?? null,
        column: place.column ?? source?.column ?? null,
        text: place.text ?? (item ? item.text : entry ? entry.label : null),
      });
    };

    rule.run({ doc, options, now, report });
  }

  const kept = messages.filter((message) => !ignored.some((matches) => matches(message.path)));
  kept.sort(
    (a, b) =>
      (a.line ?? Infinity) - (b.line ?? Infinity) ||
      (a.column ?? 0) - (b.column ?? 0) ||
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.ruleId.localeCompare(b.ruleId),
  );

  return {
    messages: kept,
    errorCount: kept.filter((message) => message.severity === 'error').length,
    warningCount: kept.filter((message) => message.severity === 'warn').length,
    infoCount: kept.filter((message) => message.severity === 'info').length,
    bulletCount: doc.bullets.length,
  };
}

/**
 * Lint resume source text.
 *
 * @param {string} source
 * @param {object} [options]
 * @param {'json'|'text'|'tex'} [options.format='json']
 * @param {object} [options.config]
 * @param {Date} [options.now]
 * @returns {LintResult}
 */
export function lint(source, { format = 'json', config = {}, now } = {}) {
  return lintDocument(parseResume(source, format), config, { now });
}
