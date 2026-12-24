// Reads and checks user configuration. A config looks like:
//
//   {
//     "rules": {
//       "passive-voice": "off",
//       "bullet-length": ["warn", { "max": 180 }],
//       "buzzword": ["error", { "add": ["synergistic"], "ignore": ["guru"] }]
//     },
//     "ignorePaths": ["volunteer", "work[2].highlights[0]"]
//   }

import { rules } from './rules/index.js';

export const SEVERITIES = ['off', 'info', 'warn', 'error'];

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Turn a user config into a complete one: every rule gets a severity and options.
 * Throws ConfigError for unknown rules, bad severities, and wrong shapes, so a
 * typo in a config file fails loudly instead of silently doing nothing.
 *
 * @param {object} [config]
 * @returns {{ rules: Record<string, {severity: string, options: object}>, ignorePaths: string[] }}
 */
export function resolveConfig(config = {}) {
  if (!isPlainObject(config)) throw new ConfigError('The config should be a JSON object.');
  const unknownKeys = Object.keys(config).filter((key) => !['rules', 'ignorePaths', '$schema'].includes(key));
  if (unknownKeys.length > 0) {
    throw new ConfigError(`Unknown config key "${unknownKeys[0]}". Expected "rules" or "ignorePaths".`);
  }
  const userRules = config.rules ?? {};
  if (!isPlainObject(userRules)) throw new ConfigError('"rules" should be an object of rule name to setting.');
  const known = new Map(rules.map((rule) => [rule.id, rule]));
  for (const id of Object.keys(userRules)) {
    if (!known.has(id)) {
      throw new ConfigError(`Unknown rule "${id}". Run resume-lint --list-rules to see the names.`);
    }
  }

  const resolved = {};
  for (const rule of rules) {
    const setting = userRules[rule.id];
    let severity = rule.severity;
    let options = {};
    if (typeof setting === 'string') {
      severity = setting;
    } else if (Array.isArray(setting)) {
      [severity, options = {}] = setting;
    } else if (setting !== undefined) {
      throw new ConfigError(`Rule "${rule.id}" should be a severity or [severity, options].`);
    }
    if (!SEVERITIES.includes(severity)) {
      throw new ConfigError(`Rule "${rule.id}" has severity "${severity}". Use one of: ${SEVERITIES.join(', ')}.`);
    }
    if (!isPlainObject(options)) throw new ConfigError(`Options for rule "${rule.id}" should be an object.`);
    resolved[rule.id] = { severity, options: { ...(rule.defaults ?? {}), ...options } };
  }

  const ignorePaths = config.ignorePaths ?? [];
  if (!Array.isArray(ignorePaths) || ignorePaths.some((entry) => typeof entry !== 'string')) {
    throw new ConfigError('"ignorePaths" should be a list of strings.');
  }
  return { rules: resolved, ignorePaths };
}

/**
 * Compile an ignore pattern. A pattern matches a path that equals it or sits
 * under it, and `*` stands for any index or name:
 *   "volunteer"           every path in the volunteer section
 *   "work[1]"             the second job and everything in it
 *   "work[*].summary"     the summary of every job
 */
export function pathMatcher(pattern) {
  const body = pattern
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^.\\[\\]]*');
  const expression = new RegExp(`^${body}(?:$|[.\\[])`);
  return (path) => typeof path === 'string' && expression.test(path);
}
