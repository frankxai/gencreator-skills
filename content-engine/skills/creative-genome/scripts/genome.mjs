#!/usr/bin/env node
// genome.mjs: checks a creative-genome.v1 record. Node only, no network.
// Rules and exit codes: ../references/record.md
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = 'usage: node genome.mjs check <genome.json> [--json]';
const MIN_POSTS = 10;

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

// ---------- the rules of creative-genome.v1 ----------
const SCHEMA = JSON.parse(fs.readFileSync(new URL('../references/creative-genome.schema.json', import.meta.url), 'utf8'));

// value / median to one decimal, halves up, in whole numbers: the same sum outlier-research does.
export function ratio(value, median) {
  const twiceMedian = BigInt(Math.round(median * 2));
  return Number((40n * BigInt(value) + twiceMedian) / (2n * twiceMedian)) / 10;
}
const quotesIn = e => { const marked = inMarks(e.claim); return e.kind === 'quoted' && !marked.length ? [e.claim] : marked; };

export function check(g) {
  const problems = [], notes = [];
  shape(SCHEMA, SCHEMA, g, '', problems);
  if (problems.length) return { problems, notes: ['the shape comes first. The other rules are checked once it is right.'] };
  const need = (ok, msg) => { if (!ok) problems.push(msg); };

  for (const [at, d] of [['readAt', g.readAt], ...g.evidence.map((e, i) => [`evidence[${i + 1}].readAt`, e.readAt]), ...g.corrections.map((c, i) => [`corrections[${i + 1}].date`, c.date])]) need(realDay(d), `${at} is ${d}, which is not a real date.`);
  for (const id of twice(g.evidence.map(e => e.id))) need(false, `evidence id "${id}" is used twice. Give each item its own id.`);
  for (const id of twice(g.moves.map(m => m.id))) need(false, `move id "${id}" is used twice. Give each move its own id.`);

  for (const e of g.evidence) {
    if (e.kind === 'observed') { if (!squash(e.source)) notes.push(`evidence "${e.id}" has no source. Nobody else can look it up.`); } else {
      need(squash(e.source), `evidence "${e.id}" is ${e.kind} but has no source. Give the address or file you read, or make it observed.`);
      need(squash(e.locator), `evidence "${e.id}" is ${e.kind} but has no locator. Give the line, page or time.`);
    }
    for (const q of longQuotes(quotesIn(e))) need(false, `evidence "${e.id}" ${q}.`);
  }
  for (const [at, text] of allText({ ...g, evidence: [] })) for (const q of longQuotes(inMarks(text))) need(false, `${at} ${q}.`);

  const byId = new Map(g.evidence.map(e => [e.id, e]));
  for (const m of g.moves) {
    const cited = [...new Set(m.evidence)].map(id => byId.get(id));
    for (const id of m.evidence) need(byId.has(id), `move "${m.id}" cites "${id}", but there is no such evidence. Add the item or correct the id.`);
    const found = cited.filter(Boolean);
    if (m.support === 'creator states it') need(found.some(e => e.kind === 'quoted'), `move "${m.id}" says the creator states it, but cites no quoted item. Quote where they say so, or use "seen in one work".`);
    if (m.support === 'seen in several works' && new Set(found.map(e => squash(e.source))).size < 2) notes.push(`move "${m.id}" says it is seen in several works, but its evidence comes from one source.`);
  }

  const r = g.result;
  if (r.status === 'scored') {
    const half = Number.isSafeInteger(r.median * 2); // the middle of whole numbers is whole or ends in .5
    const able = r.value !== null && r.median > 0 && half && r.compared >= MIN_POSTS;
    need(r.value !== null, 'result is scored but has no value. Copy it from the outlier.v1 record, or use not_measured.');
    need(r.median > 0, 'result is scored but its median is not above 0, so nothing can be divided by it. Use not_measured.');
    need(half, `result.median is ${r.median}, but the middle of whole numbers is whole or ends in .5. Copy it again.`);
    need(r.compared >= MIN_POSTS, `result is scored with ${r.compared ?? 'no'} earlier posts. It takes at least ${MIN_POSTS}; use too_few.`);
    need(r.score !== null, 'result is scored but has no score. Copy it from the outlier.v1 record.');
    need(squash(r.measure) && squash(r.source), 'result is scored but does not say what was counted (measure) or where the number comes from (source).');
    if (able && r.score !== null) { const want = ratio(r.value, r.median); need(r.score === want, `result.score is ${r.score}, but ${r.value} divided by ${r.median} is ${want}. Copy the record from outlier-research again.`); }
  } else need(r.score === null, `result is ${r.status} but has a score. Set score to null; only scored results have one.`);
  if (r.status === 'too_few') need(!(r.compared >= MIN_POSTS), `result is too_few with ${r.compared} earlier posts. ${MIN_POSTS} or more are enough; run outlier-research again.`);
  if (r.status === 'not_measured') { need(r.value === null, 'result is not_measured but has a value. Set it to null, or copy the whole result from outlier-research.'); if (!g.notMeasured.length) notes.push('the result is not measured, but notMeasured is empty. Say there what is missing.'); }

  need(/^Reading: \S/.test(g.reading), 'reading must start with "Reading: ", because it is an interpretation.');
  need(sentences(g.reading) === 1, 'reading is more than one sentence. Keep the one that matters.');
  return { problems, notes };
}

const commands = {
  check(argv) {
    const o = parseArgs(argv, { json: 0 }); const g = readJson(o._[0]); const found = check(g);
    return report(o, o._[0], { ...found, done: found.problems.length ? '' : `${o._[0]} is in order: ${g.evidence.length} pieces of evidence, ${g.moves.length} moves, result ${g.result.status}. This checks the form. It does not check that you looked.` });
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
    console.error(`genome: ${e.message}`); process.exitCode = e.code;
  }
}
