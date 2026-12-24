// Verb data used to guess the tense of a bullet from its first word.
//
// This is a word list, not a grammar. It recognizes the verbs people open
// resume bullets with and stays quiet about anything it does not know, so a
// wrong guess is always "said nothing" and never "flagged a correct bullet".
//
// Notation in the list below:
//   word        regular verb (past tense is formed by rule)
//   word>past   irregular, or a verb that doubles its last letter
//   word*       also common as a noun or adjective ("Design lead", "Project
//               manager"), so it needs a second look before it counts as a verb

const VERB_LIST = `
achieve acquire adapt add address adjust administer adopt advance advise advocate align allocate
analyze answer apply appoint appraise approve arrange assemble assess assign assist attain
audit* author* automate balance* begin>began benchmark* boost brief* bring>brought budget*
build>built calculate calibrate capture catalog* chair* champion* change* chart* check*
choose>chose clarify classify clean* clear* close* coach* code* collaborate collect combine
communicate compare compile complete compose compute conceive conceptualize condense conduct
configure connect consolidate construct consult contact* contribute control*>controlled convert
convey convince coordinate correct* counsel* craft* create cultivate customize debug>debugged
decrease define delegate deliver demonstrate deploy derive design* detect determine develop devise
diagnose direct* discover dispatch distribute diversify document* double* draft* draw>drew
drive>drove earn edit educate elevate eliminate enable encourage enforce engage engineer*
enhance enlist ensure establish estimate evaluate examine exceed execute expand expedite
experiment* explain explore extend extract fabricate facilitate file* fill finalize find>found fix*
forge form* formalize formulate foster fund* gain gather generate give>gave grow>grew guide*
halve handle head* help hire hold>held host* identify illustrate implement improve improvise
increase influence* inform initiate innovate inspect inspire install institute instruct integrate
interpret interview* introduce invent investigate iterate join judge* keep>kept launch* lead*>led
learn lecture* lift* link* list* lobby* localize locate log*>logged lower* maintain make>made
manage manufacture map*>mapped market* master* maximize measure* mediate meet>met mentor* merge
migrate minimize mobilize model* moderate* modernize modify monitor* motivate navigate negotiate
network* obtain onboard open* operate optimize orchestrate order* organize originate outline*
outperform overcome>overcame overhaul* oversee>oversaw own* partner* pay>paid perform persuade
pilot* pioneer* pitch* plan*>planned position* prepare present* preside prevent print* prioritize
process* procure produce program*>programmed project* promote propose prototype* prove provide
publish purchase* pursue qualify quantify raise rank* reach rebuild>rebuilt receive recommend
reconcile record* recover recruit redesign* reduce refactor refine reform regulate reinforce
release* remodel reorganize repair* replace report* represent research* resolve respond restore
restructure retain retrieve revamp reverse* review* revise revitalize rewrite>rewrote route*
run*>ran save scale* scan>scanned schedule* scope* screen* script* secure* select sell>sold
send>sent serve shape* share* ship*>shipped showcase* simplify simulate sketch* slash solder solve
sort source* speak>spoke spearhead specify spend>spent sponsor* stabilize staff* standardize start*
steer stimulate streamline strengthen structure* study* submit>submitted succeed summarize
supervise supply* support* surpass survey* sustain synthesize systematize tabulate tailor
take>took target* teach>taught test* track* trade* train* transfer*>transferred transform
translate transport* treat trim*>trimmed triple* troubleshoot>troubleshot tune* tutor* uncover
undertake>undertook unify unite update* upgrade* use* utilize validate verify visualize
volunteer* weld* win>won wire* withdraw>withdrew work* write>wrote yield*
`;

// Same spelling in present and past, so the first word alone says nothing.
const AMBIGUOUS = new Set([
  'bid', 'broadcast', 'cast', 'cost', 'cut', 'fit', 'forecast', 'hit', 'input', 'let', 'offset',
  'output', 'put', 'quit', 'read', 'reset', 'set', 'shut', 'split', 'spread',
]);

// Words ending in "ed" that are not past-tense verbs.
const NOT_PAST = new Set([
  'bleed', 'breed', 'embed', 'exceed', 'feed', 'hundred', 'indeed', 'need', 'proceed', 'seed',
  'speed', 'succeed', 'weed',
]);

// When one of these follows the first word, the first word is part of a title
// ("Lead engineer", "Research assistant"), not a verb.
const ROLE_NOUNS = new Set([
  'administrator', 'adviser', 'advisor', 'ambassador', 'analyst', 'architect', 'assistant',
  'associate', 'author', 'captain', 'chair', 'club', 'co-founder', 'cofounder', 'committee',
  'consultant', 'contributor', 'coordinator', 'counselor', 'department', 'designer', 'developer',
  'director', 'division', 'editor', 'engineer', 'fellow', 'founder', 'group', 'instructor', 'intern',
  'lab', 'laboratory', 'lead', 'leader', 'liaison', 'machinist', 'maintainer', 'manager', 'mechanic',
  'member', 'mentor', 'officer', 'operator', 'organizer', 'owner', 'president', 'professor',
  'programmer', 'rep', 'representative', 'researcher', 'scientist', 'secretary', 'specialist',
  'student', 'supervisor', 'teacher', 'team', 'technician', 'tester', 'treasurer', 'tutor',
  'volunteer', 'writer',
]);

const PREPOSITIONS = new Set([
  'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'onto', 'to', 'toward', 'towards',
  'with', 'within',
]);

// Words that start a noun phrase, so the word before them is acting as a verb
// ("Engineering a new fixture") and not as a noun ("Engineering intern").
const DETERMINERS = new Set([
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'our', 'its', 'their', 'his', 'her',
  'all', 'each', 'every', 'both', 'new', 'several', 'multiple', 'two', 'three', 'four', 'five',
  'six', 'seven', 'eight', 'nine', 'ten',
]);

function regularPast(base) {
  if (base.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  return `${base}ed`;
}

function thirdPerson(base) {
  if (/(?:s|x|z|ch|sh|o)$/.test(base)) return `${base}es`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

const pastByBase = new Map();
const baseByPast = new Map();
const baseByThird = new Map();
const baseByNounishThird = new Map();
const nounish = new Set();

for (const token of VERB_LIST.split(/\s+/).filter(Boolean)) {
  const [head, explicitPast] = token.split('>');
  const isNounish = head.endsWith('*');
  const base = isNounish ? head.slice(0, -1) : head;
  const past = explicitPast ?? regularPast(base);
  pastByBase.set(base, past);
  baseByPast.set(past, base);
  if (isNounish) {
    nounish.add(base);
    baseByNounishThird.set(thirdPerson(base), base);
  } else {
    baseByThird.set(thirdPerson(base), base);
  }
}

/** Past tense of a verb in the list, or null if the verb is not known. */
export function pastOf(base) {
  return pastByBase.get(base.toLowerCase()) ?? null;
}

/** Every base verb in the list. Exposed for tests and documentation. */
export function knownVerbs() {
  return [...pastByBase.keys()];
}

function clean(word) {
  return (word ?? '').toLowerCase().replace(/^[^a-z]+|[^a-z-]+$/g, '');
}

function startsNounPhrase(cleanedNext, rawNext) {
  return DETERMINERS.has(cleanedNext) || /^\$?\d/.test(rawNext ?? '');
}

function gerundBase(word) {
  if (!word.endsWith('ing') || word.length < 5) return null;
  const stem = word.slice(0, -3);
  const candidates = [stem, `${stem}e`];
  if (stem.length > 2 && stem.at(-1) === stem.at(-2)) candidates.push(stem.slice(0, -1));
  return candidates.find((candidate) => pastByBase.has(candidate)) ?? null;
}

/**
 * Classify the opening word of a bullet.
 *
 * @param {string} firstWord
 * @param {string} [secondWord]  Used to tell "Lead engineer" from "Lead a team".
 * @returns {{ kind: 'past'|'present'|'third'|'gerund'|'ambiguous'|'unknown', base: string|null }}
 */
export function classifyOpener(firstWord, secondWord) {
  const word = clean(firstWord);
  const next = clean(secondWord);
  const unknown = { kind: 'unknown', base: null };
  if (!word) return unknown;

  if (AMBIGUOUS.has(word)) return { kind: 'ambiguous', base: word };

  if (baseByPast.has(word)) return { kind: 'past', base: baseByPast.get(word) };

  if (pastByBase.has(word)) {
    if (ROLE_NOUNS.has(next)) return unknown;
    if (nounish.has(word) && PREPOSITIONS.has(next)) return unknown;
    return { kind: 'present', base: word };
  }

  if (baseByThird.has(word)) return { kind: 'third', base: baseByThird.get(word) };

  // "Leads a team" is a verb, "Leads generated" is a noun. Only the first is safe to call.
  if (baseByNounishThird.has(word) && startsNounPhrase(next, secondWord)) {
    return { kind: 'third', base: baseByNounishThird.get(word) };
  }

  const base = gerundBase(word);
  if (base) {
    if (ROLE_NOUNS.has(next)) return unknown;
    // "Marketing campaigns" is a noun phrase, "Marketing the launch" is a verb.
    if (nounish.has(base) && !startsNounPhrase(next, secondWord)) return unknown;
    return { kind: 'gerund', base };
  }

  if (word.endsWith('ed') && word.length > 4 && !NOT_PAST.has(word)) return { kind: 'past', base: null };

  return unknown;
}
