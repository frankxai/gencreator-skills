#!/usr/bin/env node
// creator.mjs: checks creator.v1 records. Node only, no network.
// Rules and exit codes: ../references/record.md
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node creator.mjs check <creator.json> [--json]';
// Said in place of the plain "unknown field" when someone tries to keep what this record leaves out.
const NOT_KEPT = k => (/^(e-?mail|phone|telephone|telefon|(home|street|postal)?_?address|adresse|birth|birthday|date_?of_?birth|dob|age|contacts?|kontakt)$/i.test(k) ? 'is private or contact data, and '
  : /^((creator|quality|influence)_?)?(score|rank|rating|tier)$/i.test(k) ? 'would score a person, and '
    : /^(followers?|subscribers?|views?|likes|reach|audience|abonnenten|aufrufe)(_?count)?$/i.test(k) ? 'is a count that goes out of date, and ' : '');

// ---------- shared by the sibling skills: copied, not imported, so that each folder works alone ----------
const EXIT = { ok: 0, broken: 1, unreadable: 2 };
const MAX_BYTES = 5e6, MAX_SHOWN = 50, MAX_QUOTE_WORDS = 25;
class Fail extends Error { constructor(message, code = EXIT.unreadable) { super(message); this.code = code; } }

// Invisible characters are dropped, so a field that only looks filled counts as empty.
const squash = v => String(v ?? '').normalize('NFC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim();
const clip = v => { const s = squash(typeof v === 'string' ? v : JSON.stringify(v)); return s.length > 60 ? `${s.slice(0, 57)}...` : s; };
const kindOf = v => (v === null ? 'null' : Array.isArray(v) ? 'a list' : typeof v === 'object' ? 'an object' : typeof v === 'string' ? 'text' : typeof v === 'number' ? 'a number' : typeof v);
const KINDS = { string: 'text', number: 'a number', integer: 'a whole number', null: 'null', array: 'a list', object: 'an object' };
const isType = (t, v) => (t === 'null' ? v === null : t === 'array' ? Array.isArray(v) : t === 'object' ? v !== null && typeof v === 'object' && !Array.isArray(v) : t === 'integer' ? Number.isSafeInteger(v) : t === 'number' ? Number.isFinite(v) : typeof v === t);

// Script such as Chinese or Thai has no spaces between words, so the built-in segmenter counts those.
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const segment = s => [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(s)].filter(x => x.isWordLike).map(x => x.segment);
const spokenWords = s => squash(s).split(' ').filter(w => /[\p{L}\p{N}]/u.test(w)).flatMap(w => (NO_SPACES.test(w) ? segment(w) : [w]));

// Their words stand in quotation marks. A quoted item without marks is a quotation as a whole.
const inMarks = s => [...squash(s).matchAll(/["“”„«»]([^"“”„«»]+)["“”„«»]/gu)].map(m => m[1]);
const longQuotes = list => list.filter(q => spokenWords(q).length > MAX_QUOTE_WORDS).map(q => `quotes ${spokenWords(q).length} words in a row ("${clip(q)}"). Keep a quote to ${MAX_QUOTE_WORDS} words and say the rest in your own`);

// Counts a full stop only after a real word and before a capital, so "z. B. das Dach" is one sentence.
const sentences = s => (squash(s).replace(/\b(bzw|inkl|usw|ggf|evtl|etc|max|min|vgl|approx|incl|sog)\./gi, '$1').match(/[\p{L}\p{N}]{3}[.!?…]+["'”“»)]*\s+["'„“«(]*[\p{Lu}\p{N}]/gu) || []).length + 1;
const realDay = s => { const d = new Date(`${s.slice(0, 10)}T00:00:00Z`); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s.slice(0, 10) && !Number.isNaN(Date.parse(s)); };
const twice = list => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

function readJson(file) {
  let buf;
  try { if (fs.statSync(file).size > MAX_BYTES) throw new Fail(`${file} is larger than 5 MB. A record is a few pages of text; check that this is the right file.`); buf = fs.readFileSync(file); } catch (e) {
    if (e instanceof Fail) throw e;
    throw new Fail(e.code === 'ENOENT' ? `can't find ${file}. Check the name and folder.` : e.code === 'EISDIR' ? `${file} is a folder, not a file.` : `can't read ${file}: ${e.message}`);
  }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { throw new Fail(`${file} is not UTF-8 text. Save it again as UTF-8 JSON.`); }
  if (!text.trim()) throw new Fail(`${file} is empty. Put one JSON record in it.`);
  try { return JSON.parse(text); } catch (e) { throw new Fail(`${file} is not complete JSON (${clip(e.message)}). Look for a missing comma, bracket or quotation mark.`); }
}

// Reads the few JSON Schema words used in ../references and says what to do in plain words.
function shape(schema, root, v, at, out) {
  const s = schema.$ref ? { ...root.$defs[schema.$ref.split('/').pop()], ...schema } : schema;
  const bad = msg => { out.push(`${at || 'the record'} ${msg}${s.description ? ` ${s.description}` : ''}`); };
  if (s.anyOf) { if (!s.anyOf.some(o => { const inner = []; shape(o, root, v, at, inner); return !inner.length; })) bad(`does not fit: ${clip(v)}.`); return; }
  if ('const' in s) { if (v !== s.const) bad(`is ${clip(v)}.`); return; }
  if (s.enum) { if (!s.enum.includes(v)) bad(`is ${clip(v)}.`); return; }
  const types = [s.type].flat();
  if (!types.some(t => isType(t, v))) { bad(`must be ${types.map(t => KINDS[t]).join(' or ')}, not ${kindOf(v)}.`); return; }
  if (typeof v === 'string') {
    if (s.minLength && !squash(v)) bad('is empty.');
    else if (v.length > s.maxLength) bad(`is ${v.length} characters long; the most is ${s.maxLength}.`);
    else if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) bad(`is "${clip(v)}".`);
  } else if (typeof v === 'number') {
    if (v < s.minimum || v <= s.exclusiveMinimum || v > s.maximum) bad(`is ${v}.`);
  } else if (Array.isArray(v)) {
    if (v.length < s.minItems) bad('is empty.');
    else if (v.length > s.maxItems) bad(`has ${v.length} entries; the most is ${s.maxItems}.`);
    else v.forEach((x, i) => shape(s.items, root, x, `${at}[${i + 1}]`, out));
  } else if (v) {
    const join = k => (at ? `${at}.${k}` : k);
    for (const k of s.required) if (!Object.hasOwn(v, k)) { const p = s.properties[k]; const d = p.description ?? root.$defs?.[p.$ref?.split('/').pop()]?.description; out.push(`${join(k)} is missing. ${d ?? ''}`.trim()); }
    for (const k of Object.keys(v)) {
      if (Object.hasOwn(s.properties, k)) shape(s.properties[k], root, v[k], join(k), out);
      else out.push(`${join(clip(k))} ${typeof NOT_KEPT === 'undefined' ? '' : NOT_KEPT(k)}is not a field of this record. Remove it, or put what it says into a field that exists.`);
    }
  }
}
const allText = (v, at = '') => (typeof v === 'string' ? [[at, v]] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => allText(x, Array.isArray(v) ? `${at}[${Number(k) + 1}]` : at ? `${at}.${k}` : k)) : []);

function parseArgs(argv, allowed) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (!Object.hasOwn(allowed, k)) throw new Fail(`unknown option ${a}\n${USAGE}`);
    if (!allowed[k]) o[k] = true;
    else { if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Fail(`${a} needs a value`); o[k] = argv[++i]; }
  }
  if (o._.length !== 1) throw new Fail(USAGE);
  return o;
}

function report(o, name, { problems, notes, done }) {
  if (o.json) process.stdout.write(`${JSON.stringify({ ok: !problems.length, problems, notes }, null, 1)}\n`);
  else {
    const lines = problems.slice(0, MAX_SHOWN).map(p => `- ${p}`);
    if (problems.length > MAX_SHOWN) lines.push(`and ${problems.length - MAX_SHOWN} more`);
    process.stdout.write(`${problems.length ? `${name}: ${problems.length} to fix\n${lines.join('\n')}` : done}\n${notes.map(n => `note: ${n}\n`).join('')}`);
  }
  return problems.length ? EXIT.broken : EXIT.ok;
}

// ---------- the rules of creator.v1 ----------
const SCHEMA = JSON.parse(fs.readFileSync(new URL('../references/creator.schema.json', import.meta.url), 'utf8'));
const UNIT = '(?:k|m|b|mio\\.?|tsd\\.?|mrd\\.?|thousand|million|billion|tausend|millionen)?';
const PEOPLE = '(?:followers?|subscribers?|subs|views?|likes|abonnent(?:en|innen)?|followerinnen|aufrufe)';
const COUNT = new RegExp(`(?<![\\p{L}\\p{N}])\\d[\\d.,]*\\s?${UNIT}\\+?\\s(?:(?:youtube|instagram|tiktok|twitch|patreon|channel|monthly|total|active)\\s)?${PEOPLE}(?!\\p{L})|(?<!\\p{L})${PEOPLE}\\s?[:=]\\s?\\d`, 'iu');
const MAIL = /(?<![\w.@+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/; // @name@server, as on Mastodon, is not an e-mail address
const PHONE = /(?<![\w/=])(?:\+|00)[1-9](?:[\s()./-]{0,3}\d){7,14}(?!\d)/;

function checkOne(c) {
  const problems = [], notes = [];
  shape(SCHEMA, SCHEMA, c, '', problems);
  if (problems.length) return { problems, notes: ['the shape comes first. The other rules are checked once it is right.'] };
  const need = (ok, msg) => { if (!ok) problems.push(msg); };

  for (const [at, text] of allText(c)) {
    need(!MAIL.test(text), `${at} holds an e-mail address. Take it out; link to the person's own page instead.`);
    need(!PHONE.test(text), `${at} holds a phone number. Take it out.`);
    if (!at.endsWith('.quote')) need(!COUNT.test(text), `${at} holds a count of followers, views or likes. Take it out: it goes out of date, and numbers from the YouTube API may be kept for 30 days at most. If it is not such a count, say it in other words.`);
  }
  const y = c.activeSince;
  need((y.year === null) === (y.source === null), 'activeSince needs a year and its source together, or null for both.');
  if (y.source !== null) need(new RegExp(SCHEMA.$defs.link.pattern, 'u').test(y.source), 'activeSince.source is not a full web address.');
  need(sentences(c.oneLine) === 1, 'oneLine is more than one sentence. Say what they make and stop.');
  if (c.pronouns !== null) need(squash(c.pronouns) && c.processNotes.some(n => /pronoun|pronomen/i.test(n.claim)), 'pronouns are set, but no processNotes item says where the person states them. Add one with the word "pronouns" and its source, or set pronouns to null.');
  if (c.stage === 'emerging') need(c.processNotes.length, 'stage is emerging, but processNotes is empty. For someone few people know, the way they work is the reason to record them. Add one with its source, or leave them out for now.');
  c.processNotes.forEach((n, i) => {
    const at = `processNotes[${i + 1}]`;
    if (n.quote !== null) { need(squash(n.quote), `${at}.quote is empty. Use null when there is no quote.`); for (const q of longQuotes([n.quote])) need(false, `${at}.quote ${q}.`); }
    if (n.sourceDate !== null) need(realDay(`${n.sourceDate}-01-01`.slice(0, 10)), `${at}.sourceDate is ${n.sourceDate}, which is not a real date.`);
  });
  for (const [at, text] of allText({ ...c, processNotes: c.processNotes.map(({ quote, ...note }) => note) })) for (const q of longQuotes(inMarks(text))) need(false, `${at} ${q}.`);
  c.corrections.forEach((x, i) => need(realDay(x.date), `corrections[${i + 1}].date is ${x.date}, which is not a real date.`));
  if (c.processNotes.length && c.processNotes.every(n => n.readHow === 'search extract')) notes.push('every process note comes from a search extract. Open at least one page before you publish this.');
  return { problems, notes };
}

export function check(data) {
  if (!Array.isArray(data)) return checkOne(data);
  if (!data.length) return { problems: ['the list is empty. Put at least one creator record in it.'], notes: [] };
  const problems = [], notes = [];
  data.forEach((c, i) => {
    const r = checkOne(c); const who = `creator ${i + 1}`;
    problems.push(...r.problems.map(p => `${who}: ${p}`)); notes.push(...r.notes.map(n => `${who}: ${n}`));
  });
  for (const s of twice(data.map(c => c?.slug).filter(s => typeof s === 'string'))) problems.push(`slug "${s}" is used twice. If it is one person, merge the records.`);
  if (data.length > 3 && !data.some(c => c?.stage === 'emerging')) notes.push('nobody on this list is emerging. Look again where small audiences are, or say in the hand-over why there is nobody.');
  return { problems, notes };
}

const commands = {
  check(argv) {
    const o = parseArgs(argv, { json: 0 }); const data = readJson(o._[0]); const found = check(data);
    return report(o, o._[0], { ...found, done: found.problems.length ? '' : `${o._[0]} is in order: ${[data].flat().length} creator record(s). This checks the form. It does not open the sources.` });
  },
};

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.stdout.on('error', e => { if (e.code !== 'EPIPE') throw e; }); // the reader, such as head, may stop early
  try {
    const [cmd, ...rest] = process.argv.slice(2);
    if (!cmd || !Object.hasOwn(commands, cmd)) throw new Fail(USAGE);
    process.exitCode = commands[cmd](rest);
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    console.error(`creator: ${e.message}`); process.exitCode = e.code;
  }
}
