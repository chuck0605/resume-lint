// A small JSON parser that also records where each value starts in the source.
//
// JSON.parse throws away positions, and a linter that cannot point at a line
// is hard to act on. This parser returns the same value JSON.parse would,
// plus a map from a path like `work[0].highlights[2]` to its line and column.

export class JsonSyntaxError extends Error {
  constructor(message, line, column) {
    super(`${message} at line ${line}, column ${column}`);
    this.name = 'JsonSyntaxError';
    this.line = line;
    this.column = column;
  }
}

const WHITESPACE = new Set([' ', '\t', '\n', '\r']);
const ESCAPES = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const MAX_DEPTH = 200;

/**
 * Parse JSON text and record the source position of every value.
 *
 * @param {string} source
 * @returns {{ value: unknown, locations: Map<string, {line: number, column: number}> }}
 *   Lines and columns are 1-based. For strings the column points at the first
 *   character inside the quotes.
 */
export function parseWithLocations(source) {
  const text = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const lineStarts = [0];
  for (let k = 0; k < text.length; k++) {
    if (text[k] === '\n') lineStarts.push(k + 1);
  }
  const locations = new Map();
  let i = 0;

  function positionOf(index) {
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (lineStarts[mid] <= index) low = mid;
      else high = mid - 1;
    }
    return { line: low + 1, column: index - lineStarts[low] + 1 };
  }

  function fail(message, at = i) {
    const { line, column } = positionOf(Math.min(at, text.length));
    throw new JsonSyntaxError(message, line, column);
  }

  function skipWhitespace() {
    while (i < text.length && WHITESPACE.has(text[i])) i++;
  }

  function parseString() {
    // Caller guarantees text[i] is the opening quote.
    i++;
    let out = '';
    for (;;) {
      if (i >= text.length) fail('Unterminated string');
      const ch = text[i];
      if (ch === '"') {
        i++;
        return out;
      }
      if (ch === '\\') {
        const next = text[i + 1];
        if (next === 'u') {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('Invalid \\u escape');
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (next !== undefined && Object.hasOwn(ESCAPES, next)) {
          out += ESCAPES[next];
          i += 2;
        } else {
          fail('Invalid escape sequence');
        }
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) fail('Control character inside a string (use \\n for a line break)');
      out += ch;
      i++;
    }
  }

  function parseValue(path, depth = 0) {
    skipWhitespace();
    if (i >= text.length) fail('Unexpected end of file');
    // A resume is a few levels deep. Thousands of levels is a broken or hostile file.
    if (depth > MAX_DEPTH) fail('Nested too deeply');
    const start = i;
    const ch = text[i];

    if (ch === '{') {
      locations.set(path, positionOf(start));
      i++;
      const obj = {};
      skipWhitespace();
      if (text[i] === '}') {
        i++;
        return obj;
      }
      for (;;) {
        skipWhitespace();
        if (text[i] !== '"') fail('Expected a property name in double quotes');
        const key = parseString();
        skipWhitespace();
        if (text[i] !== ':') fail('Expected ":" after a property name');
        i++;
        const value = parseValue(path === '' ? key : `${path}.${key}`, depth + 1);
        // defineProperty so a key named "__proto__" becomes plain data.
        Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
        skipWhitespace();
        if (text[i] === ',') {
          const comma = i;
          i++;
          skipWhitespace();
          if (text[i] === '}') fail('Trailing comma before "}"', comma);
          continue;
        }
        if (text[i] === '}') {
          i++;
          return obj;
        }
        fail('Expected "," or "}"');
      }
    }

    if (ch === '[') {
      locations.set(path, positionOf(start));
      i++;
      const arr = [];
      skipWhitespace();
      if (text[i] === ']') {
        i++;
        return arr;
      }
      for (;;) {
        arr.push(parseValue(`${path}[${arr.length}]`, depth + 1));
        skipWhitespace();
        if (text[i] === ',') {
          const comma = i;
          i++;
          skipWhitespace();
          if (text[i] === ']') fail('Trailing comma before "]"', comma);
          continue;
        }
        if (text[i] === ']') {
          i++;
          return arr;
        }
        fail('Expected "," or "]"');
      }
    }

    if (ch === '"') {
      locations.set(path, positionOf(start + 1));
      return parseString();
    }

    locations.set(path, positionOf(start));
    if (text.startsWith('true', i)) {
      i += 4;
      return true;
    }
    if (text.startsWith('false', i)) {
      i += 5;
      return false;
    }
    if (text.startsWith('null', i)) {
      i += 4;
      return null;
    }
    NUMBER.lastIndex = i;
    const match = NUMBER.exec(text);
    if (match) {
      i += match[0].length;
      return Number(match[0]);
    }
    return fail(`Unexpected character ${JSON.stringify(ch)}`);
  }

  const value = parseValue('');
  skipWhitespace();
  if (i < text.length) fail('Unexpected content after the end of the JSON value');
  return { value, locations };
}
