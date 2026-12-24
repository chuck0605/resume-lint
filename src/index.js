// Public API.
//
//   import { lint } from 'resume-lint';
//   const result = lint(fs.readFileSync('resume.json', 'utf8'));
//   for (const m of result.messages) console.log(m.line, m.severity, m.message);

export { lint, lintDocument } from './linter.js';
export { parseResume, documentFromJson, documentFromText, documentFromTex, formatFromFileName, detex } from './document.js';
export { resolveConfig, ConfigError, SEVERITIES } from './config.js';
export { JsonSyntaxError } from './json-locate.js';
export { formatters, formatStylish, formatJson, formatGithub, summarize } from './formatters.js';
export { rules } from './rules/index.js';
