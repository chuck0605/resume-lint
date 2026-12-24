// Rules about the file itself: the right shapes in the right places, working
// contact details, and nothing left empty. These apply to JSON Resume files.

const LIST_SECTIONS = [
  'work', 'volunteer', 'education', 'awards', 'certificates', 'publications', 'skills', 'languages',
  'interests', 'references', 'projects',
];
const STRING_LISTS = { work: ['highlights'], volunteer: ['highlights'], projects: ['highlights', 'keywords', 'roles'], education: ['courses'], skills: ['keywords'], interests: ['keywords'] };
const URL_FIELDS = { work: ['url'], volunteer: ['url'], education: ['url'], certificates: ['url'], publications: ['url'], projects: ['url'] };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function at(doc, path) {
  const position = doc.locate(path);
  return { path, line: position?.line ?? null, column: position?.column ?? null };
}

function isWebLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export const structure = {
  id: 'structure',
  severity: 'error',
  description: 'The file follows the JSON Resume layout: sections are lists, bullets are text.',
  formats: ['json'],
  run({ doc, report }) {
    const raw = doc.raw;
    if (doc.locate('') === null || !isPlainObject(raw) || Object.keys(raw).length === 0) {
      report({ message: 'The file should be a JSON object with sections such as "basics" and "work".' });
      return;
    }
    if (raw.basics !== undefined && !isPlainObject(raw.basics)) {
      report({ ...at(doc, 'basics'), message: '"basics" should be an object.' });
    }
    for (const section of LIST_SECTIONS) {
      const list = raw[section];
      if (list === undefined) continue;
      if (!Array.isArray(list)) {
        report({ ...at(doc, section), message: `"${section}" should be a list.` });
        continue;
      }
      list.forEach((record, index) => {
        const path = `${section}[${index}]`;
        if (!isPlainObject(record)) {
          report({ ...at(doc, path), message: `${path} should be an object.` });
          return;
        }
        for (const field of STRING_LISTS[section] ?? []) {
          const value = record[field];
          if (value === undefined) continue;
          if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
            report({ ...at(doc, `${path}.${field}`), message: `${path}.${field} should be a list of strings.` });
          }
        }
      });
    }
  },
};

export const contactMissing = {
  id: 'contact-missing',
  severity: 'warn',
  description: 'The resume has a name and an email address.',
  formats: ['json'],
  run({ doc, report }) {
    const basics = isPlainObject(doc.raw?.basics) ? doc.raw.basics : {};
    const place = at(doc, 'basics');
    if (typeof basics.name !== 'string' || basics.name.trim() === '') {
      report({ ...place, path: 'basics.name', message: 'No name. Add basics.name.' });
    }
    if (typeof basics.email !== 'string' || basics.email.trim() === '') {
      report({ ...place, path: 'basics.email', message: 'No email address. Add basics.email.' });
    }
  },
};

export const contactFormat = {
  id: 'contact-format',
  severity: 'error',
  description: 'The email address is well formed and every link is a full https:// address.',
  formats: ['json'],
  run({ doc, report }) {
    const raw = doc.raw ?? {};
    const basics = isPlainObject(raw.basics) ? raw.basics : {};

    if (typeof basics.email === 'string' && basics.email.trim() !== '' && !EMAIL.test(basics.email.trim())) {
      report({ ...at(doc, 'basics.email'), text: basics.email, message: `"${basics.email}" is not a valid email address.` });
    }

    const links = [];
    if (typeof basics.url === 'string') links.push(['basics.url', basics.url]);
    if (Array.isArray(basics.profiles)) {
      basics.profiles.forEach((profile, index) => {
        if (isPlainObject(profile) && typeof profile.url === 'string') links.push([`basics.profiles[${index}].url`, profile.url]);
      });
    }
    for (const [section, fields] of Object.entries(URL_FIELDS)) {
      if (!Array.isArray(raw[section])) continue;
      raw[section].forEach((record, index) => {
        if (!isPlainObject(record)) return;
        for (const field of fields) {
          if (typeof record[field] === 'string') links.push([`${section}[${index}].${field}`, record[field]]);
        }
      });
    }
    for (const [path, value] of links) {
      if (value.trim() === '' || isWebLink(value.trim())) continue;
      report({ ...at(doc, path), text: value, message: `"${value}" is not a full link. Start it with https://.` });
    }
  },
};

export const empty = {
  id: 'empty',
  severity: 'warn',
  description: 'No blank bullets, and no job or project without any description.',
  formats: ['json'],
  run({ doc, report }) {
    for (const bullet of doc.bullets) {
      if (bullet.text.trim() === '') report({ item: bullet, message: 'Empty bullet.' });
    }
    for (const entry of doc.entries) {
      if (!['work', 'volunteer', 'projects'].includes(entry.section)) continue;
      const hasText = [...entry.bullets, ...entry.prose].some((item) => item.text.trim() !== '');
      if (!hasText) report({ entry, message: `"${entry.label}" has no bullets and no summary.` });
    }
  },
};

export const summaryLength = {
  id: 'summary-length',
  severity: 'info',
  description: 'The summary at the top stays short.',
  formats: ['json'],
  defaults: { max: 60 },
  run({ doc, options, report }) {
    const summary = doc.prose.find((item) => item.path === 'basics.summary');
    if (!summary) return;
    const words = summary.text.trim().split(/\s+/).filter(Boolean).length;
    if (words > options.max) {
      report({ item: summary, message: `Summary is ${words} words. Try to keep it under ${options.max}.` });
    }
  },
};
