// Output formats for the command line: readable text, JSON, and GitHub
// Actions annotations.

const LABEL = { error: 'error', warn: 'warn ', info: 'note ' };
const COLOR = { error: 31, warn: 33, info: 36 };

function painter(useColor) {
  const wrap = (code) => (text) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : text);
  return { dim: wrap(2), bold: wrap(1), underline: wrap(4), severity: (level) => wrap(COLOR[level]) };
}

function excerpt(text, limit = 96) {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `${flat.slice(0, limit - 1)}\u2026` : flat;
}

function count(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** One-line summary such as "2 errors, 5 warnings, 3 notes". */
export function summarize(results) {
  const errors = results.reduce((sum, r) => sum + r.errorCount, 0);
  const warnings = results.reduce((sum, r) => sum + r.warningCount, 0);
  const notes = results.reduce((sum, r) => sum + r.infoCount, 0);
  return { errors, warnings, notes, text: `${count(errors, 'error')}, ${count(warnings, 'warning')}, ${count(notes, 'note')}` };
}

/**
 * Human-readable report. Messages about the same bullet are grouped under
 * that bullet so its text prints once.
 *
 * @param {Array<{filePath: string} & import('./linter.js').LintResult>} results
 * @param {{ color?: boolean }} [options]
 */
export function formatStylish(results, { color = false } = {}) {
  const paint = painter(color);
  const out = [];

  for (const result of results) {
    if (result.messages.length === 0) continue;
    out.push('', paint.underline(result.filePath));

    const groups = new Map();
    for (const message of result.messages) {
      const key = `${message.path ?? ''}|${message.line ?? ''}|${message.text ?? ''}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(message);
    }

    for (const group of groups.values()) {
      const [first] = group;
      const place = [first.path, first.line === null ? null : `line ${first.line}`].filter(Boolean).join('  ');
      out.push('');
      out.push(`  ${paint.bold(place || 'whole resume')}`);
      if (first.text) out.push(`  ${paint.dim(excerpt(first.text))}`);
      for (const message of group) {
        out.push(`    ${paint.severity(message.severity)(LABEL[message.severity])}  ${message.message}  ${paint.dim(message.ruleId)}`);
      }
    }
  }

  const total = summarize(results);
  const problems = total.errors + total.warnings + total.notes;
  out.push('');
  if (problems === 0) {
    const bullets = results.reduce((sum, r) => sum + r.bulletCount, 0);
    out.push(`No problems found in ${count(bullets, 'bullet')}.`);
  } else {
    out.push(paint.bold(total.text));
  }
  out.push('');
  return out.join('\n');
}

/** Machine-readable report: one object per file. */
export function formatJson(results) {
  return `${JSON.stringify(results, null, 2)}\n`;
}

function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function escapeProperty(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/**
 * GitHub Actions workflow commands, so problems show up as annotations on
 * the file in a pull request.
 */
export function formatGithub(results) {
  const command = { error: 'error', warn: 'warning', info: 'notice' };
  const lines = [];
  for (const result of results) {
    for (const message of result.messages) {
      const properties = [`file=${escapeProperty(result.filePath)}`];
      if (message.line !== null) properties.push(`line=${message.line}`);
      if (message.column !== null) properties.push(`col=${message.column}`);
      properties.push(`title=${escapeProperty(`resume-lint (${message.ruleId})`)}`);
      lines.push(`::${command[message.severity]} ${properties.join(',')}::${escapeData(message.message)}`);
    }
  }
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

export const formatters = { stylish: formatStylish, json: formatJson, github: formatGithub };
