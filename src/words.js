// Word lists behind the wording rules. Every list is a default: each rule
// takes `add` and `ignore` options, so a user can tune them without forking.
//
// A value is the suggested replacement. `null` means "there is no drop-in
// replacement, rewrite the phrase".

/** Openers that describe a job description instead of something you did. */
export const WEAK_OPENERS = new Map([
  ['responsible for', 'Say what you did, not what you were responsible for.'],
  ['duties included', 'Say what you did, not what the job listed.'],
  ['duties include', 'Say what you did, not what the job lists.'],
  ['tasked with', 'Say what you did, not what you were asked to do.'],
  ['in charge of', 'Say what you did while you were in charge.'],
  ['helped', 'Name your part. What did you do?'],
  ['assisted', 'Name your part. What did you do?'],
  ['aided', 'Name your part. What did you do?'],
  ['worked on', 'Name what you built, fixed, or shipped.'],
  ['worked with', 'Name what you did with them.'],
  ['worked as', 'The job title already says this. Start with what you did.'],
  ['working on', 'Name what you are building, fixing, or shipping.'],
  ['working with', 'Name what you do with them.'],
  ['working as', 'The job title already says this. Start with what you do.'],
  ['participated in', 'Name what you contributed.'],
  ['involved in', 'Name what you contributed.'],
  ['was involved', 'Name what you contributed.'],
  ['took part in', 'Name what you contributed.'],
  ['tried to', 'Say what happened. If it did not work, say what you learned.'],
  ['attempted to', 'Say what happened. If it did not work, say what you learned.'],
  ['had to', 'Start with the action.'],
  ['got to', 'Start with the action.'],
  ['gained experience', 'Say what you did to gain it.'],
  ['gained exposure', 'Say what you did.'],
  ['gained knowledge', 'Say what you did with the knowledge.'],
  ['was exposed to', 'Say what you did.'],
  ['learned about', 'Say what you did with what you learned.'],
  ['learned how to', 'Say what you did once you knew how.'],
  ['experience with', 'This belongs in a skills list. In a bullet, show the skill being used.'],
  ['experience in', 'This belongs in a skills list. In a bullet, show the skill being used.'],
  ['experienced in', 'This belongs in a skills list. In a bullet, show the skill being used.'],
  ['familiar with', 'This belongs in a skills list. In a bullet, show the skill being used.'],
  ['knowledge of', 'This belongs in a skills list. In a bullet, show the skill being used.'],
  ['exposure to', 'This belongs in a skills list. In a bullet, show the skill being used.'],
]);

/** Single words that should not open a bullet. */
export const NON_VERB_OPENERS = new Set([
  'the', 'a', 'an', 'this', 'that', 'these', 'those', 'there', 'it', 'also', 'and', 'but', 'so',
  'then', 'was', 'were', 'am', 'is', 'are', 'did',
]);

/** Self-descriptions a reader skips because every resume has them. */
export const BUZZWORDS = new Map([
  ['team player', null],
  ['hard worker', null],
  ['hard-working', null],
  ['hardworking', null],
  ['detail-oriented', null],
  ['detail oriented', null],
  ['results-driven', null],
  ['results driven', null],
  ['results-oriented', null],
  ['results oriented', null],
  ['self-starter', null],
  ['self starter', null],
  ['self-motivated', null],
  ['highly motivated', null],
  ['go-getter', null],
  ['think outside the box', null],
  ['thinking outside the box', null],
  ['outside-the-box', null],
  ['proven track record', null],
  ['track record of success', null],
  ['go-to person', null],
  ['people person', null],
  ['fast learner', null],
  ['quick learner', null],
  ['works well under pressure', null],
  ['excellent communication skills', null],
  ['strong communication skills', null],
  ['strong work ethic', null],
  ['passionate about', null],
  ['problem solver', null],
  ['strategic thinker', null],
  ['thought leader', null],
  ['fast-paced environment', null],
  ['wear many hats', null],
  ['wore many hats', null],
  ['move the needle', null],
  ['moved the needle', null],
  ['low-hanging fruit', null],
  ['value-add', null],
  ['win-win', null],
  ['best-in-class', null],
  ['world-class', null],
  ['synergy', null],
  ['synergies', null],
  ['guru', null],
  ['ninja', null],
  ['rockstar', null],
  ['rock star', null],
]);

/** Inflated words that make a bullet sound generated. Plain words read better. */
export const OVERUSED_WORDS = new Map([
  ['leverage', 'use'],
  ['leveraged', 'used'],
  ['leveraging', 'using'],
  ['utilize', 'use'],
  ['utilized', 'used'],
  ['utilizing', 'using'],
  ['spearhead', 'lead'],
  ['spearheaded', 'led'],
  ['spearheading', 'leading'],
  ['synergize', null],
  ['synergized', null],
  ['delve', null],
  ['delved', null],
  ['seamless', null],
  ['seamlessly', null],
  ['cutting-edge', null],
  ['state-of-the-art', null],
  ['robust', null],
  ['pivotal', null],
  ['holistic', null],
  ['meticulous', null],
  ['meticulously', null],
  ['innovative', null],
  ['revolutionized', null],
  ['transformative', null],
  ['game-changing', null],
  ['groundbreaking', null],
  ['impactful', null],
  ['visionary', null],
]);

/**
 * Words that take up room without adding information.
 * `to` is a drop-in replacement. `advice` says how to rewrite when there is none.
 */
export const FILLER = new Map([
  ['in order to', { to: 'to' }],
  ['so as to', { to: 'to' }],
  ['with the goal of', { to: 'to' }],
  ['for the purpose of', { to: 'to' }],
  ['due to the fact that', { to: 'because' }],
  ['as well as', { to: 'and' }],
  ['on a daily basis', { to: 'daily' }],
  ['on a weekly basis', { to: 'weekly' }],
  ['on a monthly basis', { to: 'monthly' }],
  ['on a regular basis', { to: 'regularly' }],
  ['in a timely manner', { to: 'on time' }],
  ['a variety of', { advice: 'Name them or give a count.' }],
  ['a wide range of', { advice: 'Name them or give a count.' }],
  ['a number of', { advice: 'Give the number.' }],
  ['various', { advice: 'Name them or give a count.' }],
  ['numerous', { advice: 'Give the number.' }],
  ['was able to', { advice: 'Say what you did.' }],
  ['were able to', { advice: 'Say what you did.' }],
  ['responsible for', { advice: 'Say what you did.' }],
  ['etc.', { advice: 'Finish the list or cut it.' }],
  ['etc', { advice: 'Finish the list or cut it.' }],
  ['and more', { advice: 'Finish the list or cut it.' }],
  ['successfully', { advice: 'The result already shows it worked.' }],
  ['effectively', { advice: 'The result already shows it worked.' }],
  ['very', { advice: 'Cut it.' }],
  ['really', { advice: 'Cut it.' }],
  ['basically', { advice: 'Cut it.' }],
  ['actually', { advice: 'Cut it.' }],
]);

/**
 * Passive constructions that are fine on a resume: being picked by someone
 * else is the whole point of the bullet ("Was promoted to shift lead").
 */
export const PASSIVE_EXCEPTIONS = new Set([
  'accepted', 'admitted', 'appointed', 'awarded', 'certified', 'chosen', 'elected', 'featured',
  'funded', 'granted', 'hired', 'invited', 'named', 'nominated', 'promoted', 'published', 'ranked',
  'recognized', 'recruited', 'selected', 'sponsored',
]);

export const IRREGULAR_PARTICIPLES = [
  'built', 'made', 'given', 'taken', 'done', 'run', 'led', 'held', 'sold', 'sent', 'written', 'driven',
  'grown', 'known', 'shown', 'won', 'taught', 'brought', 'bought', 'kept', 'paid', 'found', 'seen',
  'told', 'put', 'set', 'cut',
];

export const NUMBER_WORDS = new Set([
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'dozen', 'dozens', 'hundred', 'hundreds', 'thousand', 'thousands', 'million', 'millions',
  'billion', 'half', 'halved', 'doubled', 'tripled', 'quadrupled', 'twice',
]);
