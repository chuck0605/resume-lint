#!/usr/bin/env node
// Command line entry point. All the logic lives in ../src; this file only
// reads arguments and files, picks an output format, and sets the exit code.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  ConfigError,
  JsonSyntaxError,
  formatFromFileName,
  formatters,
  lint,
  rules,
  summarize,
} from '../src/index.js';

const CONFIG_NAME = '.resumelintrc.json';

const HELP = `Usage: resume-lint [options] <file ...>

Checks the wording of a resume. Reads JSON Resume (.json), LaTeX (.tex),
and plain text or Markdown (anything else). Use "-" to read standard input.

Options:
  -f, --format <name>     Output format: stylish (default), json, github
      --input <type>      Treat every file as json, tex, or text
  -c, --config <file>     Config file (default: ${CONFIG_NAME} next to the resume,
                          then in the current folder)
      --no-config         Ignore config files
      --max-warnings <n>  Exit with an error when there are more than n warnings
      --quiet             Report errors only
      --no-color          Plain output
      --list-rules        Print every rule and its default level
  -v, --version           Print the version
  -h, --help              Print this message

Exit codes: 0 clean, 1 problems found, 2 could not run.
`;

class UsageError extends Error {}

function parseArgs(argv) {
  const options = { files: [], format: 'stylish', input: null, config: null, useConfig: true, maxWarnings: null, quiet: false, color: null };
  const takeValue = (flag, index) => {
    const value = argv[index + 1];
    if (value === undefined) throw new UsageError(`${flag} needs a value.`);
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '-v':
      case '--version':
        options.version = true;
        break;
      case '--list-rules':
        options.listRules = true;
        break;
      case '-f':
      case '--format':
        options.format = takeValue(arg, i++);
        break;
      case '--input':
        options.input = takeValue(arg, i++);
        break;
      case '-c':
      case '--config':
        options.config = takeValue(arg, i++);
        break;
      case '--no-config':
        options.useConfig = false;
        break;
      case '--max-warnings': {
        const value = Number(takeValue(arg, i++));
        if (!Number.isInteger(value) || value < 0) throw new UsageError('--max-warnings needs a whole number.');
        options.maxWarnings = value;
        break;
      }
      case '--quiet':
        options.quiet = true;
        break;
      case '--no-color':
        options.color = false;
        break;
      case '--color':
        options.color = true;
        break;
      default:
        if (arg.startsWith('-') && arg !== '-') throw new UsageError(`Unknown option ${arg}.`);
        options.files.push(arg);
    }
  }
  if (!Object.hasOwn(formatters, options.format)) {
    throw new UsageError(`Unknown format "${options.format}". Use stylish, json, or github.`);
  }
  if (options.input !== null && !['json', 'tex', 'text'].includes(options.input)) {
    throw new UsageError(`Unknown input type "${options.input}". Use json, tex, or text.`);
  }
  return options;
}

function readJsonFile(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new ConfigError(`Could not read config ${path}: ${error.message}`);
  }
}

function loadConfig(options, filePath) {
  if (!options.useConfig) return {};
  if (options.config) return readJsonFile(resolve(options.config));
  const candidates = [];
  if (filePath !== '-') candidates.push(join(dirname(resolve(filePath)), CONFIG_NAME));
  candidates.push(join(process.cwd(), CONFIG_NAME));
  const found = candidates.find((candidate) => existsSync(candidate));
  return found ? readJsonFile(found) : {};
}

function listRules() {
  const width = Math.max(...rules.map((rule) => rule.id.length));
  return `${rules.map((rule) => `${rule.id.padEnd(width)}  ${rule.severity.padEnd(5)}  ${rule.description}`).join('\n')}\n`;
}

function main(argv) {
  const options = parseArgs(argv);
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    const pkg = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'));
    process.stdout.write(`${pkg.version}\n`);
    return 0;
  }
  if (options.listRules) {
    process.stdout.write(listRules());
    return 0;
  }
  if (options.files.length === 0) throw new UsageError('No file given. Try: resume-lint resume.json');

  const results = options.files.map((filePath) => {
    let source;
    try {
      source = readFileSync(filePath === '-' ? 0 : filePath, 'utf8');
    } catch (error) {
      throw new UsageError(`Could not read ${filePath}: ${error.code === 'ENOENT' ? 'no such file' : error.message}`);
    }
    const format = options.input ?? (filePath === '-' ? 'json' : formatFromFileName(filePath));
    let result;
    try {
      result = lint(source, { format, config: loadConfig(options, filePath) });
    } catch (error) {
      if (error instanceof JsonSyntaxError) throw new UsageError(`${filePath} is not valid JSON: ${error.message}`);
      throw error;
    }
    if (options.quiet) {
      result.messages = result.messages.filter((message) => message.severity === 'error');
      result.warningCount = 0;
      result.infoCount = 0;
    }
    return { filePath: filePath === '-' ? '<stdin>' : filePath, ...result };
  });

  const useColor = options.color ?? (process.stdout.isTTY === true && !process.env.NO_COLOR);
  process.stdout.write(formatters[options.format](results, { color: useColor }));

  const total = summarize(results);
  if (total.errors > 0) return 1;
  if (options.maxWarnings !== null && total.warnings > options.maxWarnings) {
    process.stderr.write(`Found ${total.warnings} warnings, more than the ${options.maxWarnings} allowed by --max-warnings.\n`);
    return 1;
  }
  return 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (error instanceof UsageError || error instanceof ConfigError) {
    process.stderr.write(`resume-lint: ${error.message}\n`);
    process.exitCode = 2;
  } else {
    throw error;
  }
}
