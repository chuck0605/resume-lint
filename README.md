# resume-lint

A linter for resume wording. It reads your resume the way a spell checker reads an essay and points at the bullets a recruiter would skim past: ones that open with "Responsible for", switch tense halfway through a job, lean on filler, or never mention a number.

It reads [JSON Resume](https://jsonresume.org) files, LaTeX, and Markdown or plain text. It has no dependencies and makes no network calls. Your resume stays on your machine.

```
$ resume-lint resume.json

resume.json

  work[0].highlights[0]  line 22
  Responsible for the inspection of incoming parts on a daily basis
    warn   Opens with "Responsible for". Say what you did, not what you were responsible for.  weak-opener
    note   "on a daily basis" can be "daily".  filler

  work[0].highlights[2]  line 24
  Manage a backlog of 30 open work orders with the shift lead
    warn   "Manage" is present tense, but this role ended 2025-08. Use "Managed".  past-role-tense

  work[0].highlights[3]  line 25
  Utilized various measurement tools in order to check tolerances.
    warn   Ends with a period, but most bullets do not. Pick one style.  trailing-period
    note   "various" adds nothing here. Name them or give a count.  filler
    note   "in order to" can be "to".  filler
    note   "Utilized" is resume-speak. Try "Used".  overused-word

  projects[0].endDate  line 45
  May 2025
    error  "May 2025" is not a date other tools can read. Use YYYY-MM-DD, YYYY-MM, or YYYY.  date-format

2 errors, 10 warnings, 6 notes
```

That is part of the output for [`examples/resume.json`](examples/resume.json).

## Install

You need Node.js 20 or newer.

Run it without installing:

```sh
npx github:chuck0605/resume-lint resume.json
```

Or add it to a project:

```sh
npm install --save-dev github:chuck0605/resume-lint
npx resume-lint resume.json
```

## Usage

```
resume-lint [options] <file ...>

  -f, --format <name>     Output format: stylish (default), json, github
      --input <type>      Treat every file as json, tex, or text
  -c, --config <file>     Config file
      --no-config         Ignore config files
      --max-warnings <n>  Exit with an error when there are more than n warnings
      --quiet             Report errors only
      --no-color          Plain output
      --list-rules        Print every rule and its default level
```

The file type comes from the extension: `.json` is JSON Resume, `.tex` is LaTeX, and anything else is read as Markdown or plain text. Pass `-` to read standard input.

Exit codes: `0` when there are no errors, `1` when there are errors (or more warnings than `--max-warnings` allows), `2` when the tool could not run.

### What it reads

| Format | Bullets come from | Extra checks |
| --- | --- | --- |
| JSON Resume | `highlights` under `work`, `volunteer`, and `projects` | dates, contact details, file structure, tense by end date |
| LaTeX | `\item` lines and `\resumeItem{...}` calls | none |
| Markdown, text | lines that start with `-`, `*`, `•`, or `1.` | none |

In LaTeX and Markdown, list items under headings such as Skills, Coursework, Education, and Awards are skipped, because those are lists of things and the wording rules do not apply to them.

## Rules

There are three levels. An `error` is something that will break for a reader or another tool. A `warn` is wording most resume guides would fix. A `note` is a suggestion.

| Rule | Default | What it checks |
| --- | --- | --- |
| `weak-opener` | warn | Bullets open with what you did, not "Responsible for", "Helped", or "Worked on". |
| `first-person` | warn | Bullets leave out "I", "my", and "we". "Calculus I" is not flagged. |
| `third-person` | warn | "Manage" or "Managed", not "Manages". |
| `gerund-opener` | warn | "Built", not "Building". |
| `past-role-tense` | warn | A role whose end date has passed is written in the past tense. JSON only. |
| `mixed-tense` | note | Bullets under one heading use one tense. LaTeX and text only, where dates are not known. |
| `passive-voice` | note | "was developed" hides who did it. "Was promoted" and "was awarded" are allowed. |
| `buzzword` | warn | "team player", "detail-oriented", and other claims with no evidence behind them. |
| `overused-word` | note | "leveraged", "utilized", "seamless", "robust". |
| `filler` | note | "in order to", "various", "successfully", "etc." |
| `no-numbers` | note | Each job or project has at least one bullet with a number. |
| `number-ratio` | warn | At least 30% of all bullets have a number. |
| `bullet-length` | warn | Between 25 and 200 characters. |
| `repeated-opener` | warn | The same opening verb is used at most twice. |
| `duplicate` | warn | No two bullets say the same thing. |
| `trailing-period` | warn | Bullets all end with a period or none do. |
| `capitalization` | warn | Bullets start with a capital letter. `iOS` and `npm` are allowed. |
| `whitespace` | warn | No doubled spaces or spaces before punctuation. |
| `repeated-word` | warn | "the the". |
| `structure` | error | Sections are lists and bullets are text, as the JSON Resume schema expects. |
| `contact-missing` | warn | There is a name and an email address. |
| `contact-format` | error | The email address is well formed and links start with `https://`. |
| `date-format` | error | Dates are `YYYY-MM-DD`, `YYYY-MM`, or `YYYY`. |
| `date-range` | error | Nothing ends before it starts. |
| `date-order` | warn | Entries run newest first, with current roles on top. |
| `empty` | warn | No blank bullets and no job without a description. |
| `summary-length` | note | The summary is 60 words or fewer. |

`resume-lint --list-rules` prints the same list from the code.

### How it guesses tense

The tense rules look at the first word of a bullet and compare it with a list of about 400 verbs people open resume bullets with. This is a word list, not a grammar, so it has limits:

- A first word that is not in the list is left alone. The tool would rather miss a problem than flag a correct bullet.
- Words that are both a verb and a noun get a second look. "Lead engineer on the fixture project" is a title and is not flagged. "Lead a team of five" is.
- Words spelled the same in both tenses ("Set", "Cut", "Read") are skipped.

If a tense rule gets one of your bullets wrong, turn that rule off or add the bullet to `ignorePaths`.

## Configuration

Put a `.resumelintrc.json` next to your resume or in the folder you run the command from:

```json
{
  "rules": {
    "passive-voice": "off",
    "bullet-length": ["warn", { "max": 180 }],
    "number-ratio": ["warn", { "min": 0.5 }],
    "buzzword": ["error", { "add": ["synergistic"], "ignore": ["guru"] }]
  },
  "ignorePaths": ["volunteer", "work[2].highlights[0]"]
}
```

A rule is set to a level (`"off"`, `"info"`, `"warn"`, `"error"`) or to a level plus options. A misspelled rule name or level stops the run with a message, so a typo cannot silently turn a rule off.

`ignorePaths` silences everything at or under a path in a JSON Resume file. `*` stands for any index, so `work[*].summary` covers every job summary.

| Rule | Options |
| --- | --- |
| `weak-opener`, `buzzword`, `overused-word`, `filler` | `add`: phrases to flag. `ignore`: phrases to allow. |
| `passive-voice` | `ignore`: participles to allow, such as `"deployed"`. |
| `first-person` | `includeProse`: also check summaries. Default `false`. |
| `no-numbers` | `minBullets`: smallest entry to check. Default `2`. |
| `number-ratio` | `min`: share of bullets that need a number. Default `0.3`. `minBullets`: default `4`. |
| `bullet-length` | `min`, `max`: characters. Defaults `25` and `200`. |
| `repeated-opener` | `max`: times a verb may open a bullet. Default `2`. |
| `trailing-period` | `style`: `"consistent"` (default), `"always"`, or `"never"`. |
| `summary-length` | `max`: words. Default `60`. |

## Use it in CI

If your resume lives in a repository, this fails a pull request that breaks it and marks the lines in the diff:

```yaml
name: Resume
on: [push, pull_request]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npx github:chuck0605/resume-lint --format github resume.json
```

## Use it from code

```js
import { readFileSync } from 'node:fs';
import { lint } from 'resume-lint';

const result = lint(readFileSync('resume.json', 'utf8'), {
  format: 'json', // or 'tex', 'text'
  config: { rules: { 'passive-voice': 'off' } },
});

for (const message of result.messages) {
  console.log(message.line, message.severity, message.ruleId, message.message);
}
console.log(result.errorCount, result.warningCount, result.infoCount);
```

Each message has `ruleId`, `severity`, `message`, `path`, `line`, `column`, and `text` (the bullet it is about).

## What it does not do

- It does not check spelling or grammar beyond the rules above.
- It does not score your resume or predict how hiring software will rank it.
- It does not rewrite anything. Every message says what to change and leaves the change to you.
- The word lists are English only.

## Contributing

Issues and pull requests are welcome, especially false positives: a correct bullet that got flagged is a bug.

- Word lists are in [`src/words.js`](src/words.js) and the verb list is in [`src/verbs.js`](src/verbs.js).
- Each rule is a small object in [`src/rules/`](src/rules). A new rule needs an entry in `src/rules/index.js`, a row in the table above, and a test.
- `npm test` runs everything. There is nothing to install first.

## Related

- [ats-check](https://github.com/chuck0605/ats-check) checks the finished PDF: whether software can read the text at all, and in what order.
- [jsonresume-theme-dense](https://github.com/chuck0605/jsonresume-theme-dense) turns a JSON Resume file into a dense one-page resume.

## License

[MIT](LICENSE)

Built with Claude.
