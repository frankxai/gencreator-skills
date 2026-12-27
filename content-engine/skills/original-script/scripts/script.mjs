#!/usr/bin/env node
// script.mjs: checks an original-script.v1 file and writes the recording sheet. Node only, no network.
// Rules and exit codes: ../references/record.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = `usage: node script.mjs check <script.json> [--genome <genome.json>] [--json]
       node script.mjs sheet <script.json> --out <sheet.md> [--genome <genome.json>] [--overwrite] [--json]`;
const WORDS_PER_SECOND = 2.6, COPIED_RUN = 6;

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

// ---------- numbers, in digits and in English or German words ----------
const SMALL = { zero: 0, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, dozen: 12,
  null: 0, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, dutzend: 12 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
const TIMES = { hundred: 100, hundert: 100, thousand: 1e3, tausend: 1e3, k: 1e3, tsd: 1e3, million: 1e6, millions: 1e6, millionen: 1e6, mio: 1e6, m: 1e6, billion: 1e9, milliarde: 1e9, milliarden: 1e9, bn: 1e9, b: 1e9, mrd: 1e9 };
const AGAIN = { twice: 2, thrice: 3, zweimal: 2, dreimal: 3, viermal: 4 };
const GERMAN = /(?<!\p{L})(und|der|das|ist|nicht|ich|wir|es|waren|mit)(?!\p{L})/iu; // "elf" is a creature in English
const ONE = new Set(['a', 'one', 'ein', 'eine', 'eins']);
const own = (map, k) => (Object.hasOwn(map, k) ? map[k] : undefined);
const unitOf = k => own(SMALL, k) ?? (k === 'one' ? 1 : undefined);

// fünfundzwanzig, zweihundert, dreitausendfünfhundert: German writes these as one word.
function german(w) {
  const direct = own(SMALL, w) ?? own(TENS, w) ?? (ONE.has(w) ? 1 : undefined);
  if (direct !== undefined) return direct;
  for (const [mark, times] of [['tausend', 1000], ['hundert', 100]]) {
    const i = w.indexOf(mark); if (i < 0) continue;
    const head = i ? german(w.slice(0, i)) : 1, rest = w.slice(i + mark.length).replace(/^und/, ''), tail = rest ? german(rest) : 0;
    return head === undefined || tail === undefined ? undefined : head * times + tail;
  }
  const m = w.match(/^(.+)und(.+)$/); const unit = m && (m[1] === 'ein' ? 1 : own(SMALL, m[1])), ten = m && own(TENS, m[2]);
  return unit && unit < 10 && ten ? ten + unit : undefined;
}

// A narrow no-break space can group digits (50 000). Keep it only between digits, where squash would turn it into an ordinary space and split one number in two.
const numberText = v => String(v ?? '').normalize('NFC').replace(/\p{Cf}/gu, '').replace(/(?<!\d)\u202f|\u202f(?!\d)/g, ' ').replace(/[^\S\u202f]+/g, ' ').trim();

// Every way a written number can be meant: 1.234 is a decimal in English and a thousand in German.
// A decimal reading may not reuse a separator the same number already groups with: 1,000,000 is a million, not a thousand.
function readings(raw) {
  const n = raw.replace(/[.,:'’\u202f]+$/, ''); if (n.includes(':')) return [n];
  const out = [];
  if (/^\d+$/.test(n)) out.push(Number(n));
  if (/^\d{1,3}([.,'’\u202f])\d{3}(\1\d{3})*$/.test(n)) out.push(Number(n.replace(/\D/g, '')));
  const d = n.match(/^(\d{1,3}(?:[.,'’\u202f]\d{3})+|\d+)([.,])(\d+)$/); if (d && !d[1].includes(d[2])) out.push(Number(`${d[1].replace(/\D/g, '')}.${d[3]}`));
  return out.length ? out : [n];
}

export function numbersIn(text) {
  const s = numberText(text).toLowerCase();
  const tokens = [...s.matchAll(/(?<![\p{L}\d])\d[\d.,:'’\u202f]*|\p{L}+/gu)].map(m => ({ t: m[0], at: m.index, end: m.index + m[0].length }));
  const found = [];
  const joined = i => i + 1 < tokens.length && /^[\s-]?$/.test(s.slice(tokens[i].end, tokens[i + 1].at));
  for (let i = 0; i < tokens.length; i++) {
    const { t } = tokens[i]; const first = i; let values;
    if (/^\d/.test(t)) values = readings(t);
    else {
      if (t === 'elf' && !GERMAN.test(s)) continue;
      let v = own(AGAIN, t) ?? own(SMALL, t) ?? own(TENS, t) ?? (own(TIMES, t) >= 100 && t.length > 3 ? own(TIMES, t) : german(t));
      if (ONE.has(t)) v = joined(i) && own(TIMES, tokens[i + 1].t) && tokens[i + 1].t.length > 3 ? 1 : undefined; // "one" alone is usually not a number
      if (v === undefined) continue;
      const second = (v > 12 && v < 21) && joined(i) && (own(TENS, tokens[i + 1].t) ?? (own(SMALL, tokens[i + 1].t) > 9 ? own(SMALL, tokens[i + 1].t) : undefined));
      if (second) { v = v * 100 + second; i++; if (own(TENS, tokens[i].t) && joined(i) && unitOf(tokens[i + 1].t) < 10) v += unitOf(tokens[++i].t); values = [v]; found.push({ said: s.slice(tokens[first].at, tokens[i].end), values }); continue; } // a year said in two halves
      if (own(TENS, t) && joined(i) && unitOf(tokens[i + 1].t) < 10) v += unitOf(tokens[++i].t);
      values = [v];
    }
    let total = null; // thousands and above wait here; the lower group after a big multiplier is added to them at the end
    while (joined(i) && own(TIMES, tokens[i + 1].t)) {
      const attached = tokens[i].end === tokens[i + 1].at, unit = tokens[i + 1].t, scale = TIMES[unit];
      if (!attached && unit.length < 3 && unit !== 'k') break; // "5 m" is a length
      const scaled = values.map(v => (typeof v === 'number' ? Math.round(v * scale * 1e6) / 1e6 : v));
      if (scale < 1000) values = scaled; // two thousand five hundred: hundred scales the five, not the 2000
      else { total = total ? total.map((h, k) => (typeof h === 'number' && typeof scaled[k] === 'number' ? h + scaled[k] : scaled[k])) : scaled; values = values.map(() => 0); }
      i++;
      const and = joined(i) && ['and', 'und'].includes(tokens[i + 1].t) && joined(i + 1) ? 1 : 0; const next = joined(i) && tokens[i + 1 + and]?.t;
      if (next && unit !== 'k') { // two hundred and fifty; two million five hundred thousand: keep reading the lower group after a big multiplier too
        const add = own(TENS, next) ?? unitOf(next);
        if (add) { i += 1 + and; const more = own(TENS, next) && joined(i) && unitOf(tokens[i + 1].t) < 10 ? unitOf(tokens[++i].t) : 0; values = values.map(v => (typeof v === 'number' ? v + add + more : v)); }
        else if (/^\d/.test(next)) { i += 1 + and; const digits = readings(next); values = values.map((v, k) => (typeof v === 'number' && typeof digits[k] === 'number' ? v + digits[k] : v)); } // 2 million 500 thousand: digits open the next lower group
      }
    }
    if (total) values = values.map((v, k) => (typeof total[k] === 'number' && typeof v === 'number' ? total[k] + v : total[k]));
    found.push({ said: s.slice(tokens[first].at, tokens[i].end).replace(/[.,:]+$/, ''), values });
  }
  return found;
}

// ---------- the rules of original-script.v1 ----------
const SCHEMA = JSON.parse(fs.readFileSync(new URL('../references/original-script.schema.json', import.meta.url), 'utf8'));
const near = 1e-6;
const plainWords = s => squash(s).toLowerCase().split(' ').flatMap(w => (NO_SPACES.test(w) ? segment(w) : w.match(/[\p{L}\p{N}]+/gu) || []));
const isOneSentence = s => sentences(s) === 1;

function readGenome(file) {
  const g = readJson(file);
  if (g?.schema !== 'creative-genome.v1' || typeof g.id !== 'string' || !Array.isArray(g.evidence) || !Array.isArray(g.moves)) throw new Fail(`${file} is not a creative-genome.v1 record. Give the file that creative-genome wrote.`);
  return g;
}
const quotesOf = g => g.evidence.flatMap(e => { if (typeof e?.claim !== 'string') return []; const marked = inMarks(e.claim); return e.kind === 'quoted' && !marked.length ? [e.claim] : marked; });

export function check(s, genome) {
  const problems = [], notes = [];
  shape(SCHEMA, SCHEMA, s, '', problems);
  if (problems.length) return { problems, notes: ['the shape comes first. The other rules are checked once it is right.'] };
  const need = (ok, msg) => { if (!ok) problems.push(msg); };

  const material = new Map(s.own.material.map(m => [m.id, m.text]));
  for (const id of twice(s.own.material.map(m => m.id))) need(false, `material id "${id}" is used twice. Give each fact its own id.`);
  const used = new Set(); let end = 0;
  s.lines.forEach((l, i) => {
    const at = `line ${i + 1}`, listed = Array.isArray(l.uses) ? l.uses : [], ids = listed.filter(id => id !== 'opinion');
    if (!i) need(l.at === 0, `line 1 starts at ${l.at} s. The first line starts at 0.`);
    else need(l.at >= end - near, `${at} starts at ${l.at} s, but the line before ends at ${Math.round(end * 100) / 100} s. Lines go in order and do not overlap.`);
    end = Math.max(end, l.at + l.seconds);
    for (const id of ids) { need(material.has(id), `${at} uses "${id}", but there is no such material. Ask the person for the fact, or correct the id.`); used.add(id); }
    if (!squash(l.say)) return;
    need(l.uses === 'opinion' || listed.length, `${at} is spoken but names no source. List the material it rests on, or mark it "opinion".`);
    const count = spokenWords(l.say).length, fits = Math.floor(l.seconds * WORDS_PER_SECOND + near);
    need(count <= fits, `${at} has ${count} words for ${l.seconds} s. At ${WORDS_PER_SECOND} words a second ${fits} fit. Cut ${count - fits} or give it ${Math.ceil(count / WORDS_PER_SECOND * 10) / 10} s.`);
    // What it is about and what the viewer should do are the person's own words too.
    // An opinion-only line names no material, so it may not say a number at all.
    const opinionOnly = l.uses === 'opinion';
    const known = new Set([...ids.map(id => material.get(id) ?? ''), s.own.subject, s.own.viewerDoes].flatMap(x => numbersIn(x).flatMap(n => n.values)));
    for (const n of numbersIn(l.say)) need(!opinionOnly && n.values.some(v => known.has(v)), opinionOnly ? `${at} is an opinion but says the number "${n.said}". A number is a fact: name the material it comes from.` : `${at} says "${n.said}", which is not in the material it names. Ask the person, correct it, or name the right material.`);
  });
  need(end <= s.own.seconds + near, `the lines end at ${Math.round(end * 100) / 100} s, but the whole is ${s.own.seconds} s. Cut a line or change own.seconds.`);
  for (const k of ['borrowed', 'changed', 'mine']) need(isOneSentence(s[k]), `${k} is more than one sentence. Keep one.`);

  if (genome) {
    need(genome.id === s.from.genome, `the script says it comes from "${s.from.genome}", but the genome file is "${genome.id}".`);
    need(genome.moves.some(m => m?.id === s.from.move), `the genome has no move "${s.from.move}". It has: ${genome.moves.map(m => m?.id).join(', ') || 'none'}.`);
    const runs = new Set(quotesOf(genome).flatMap(q => { const w = plainWords(q); return w.map((_, i) => w.slice(i, i + COPIED_RUN)).filter(r => r.length === COPIED_RUN).map(r => r.join(' ')); }));
    // The spoken lines are read as one text, so a quote split over two lines is still found.
    for (const [at, text] of [['title', s.title], ['the spoken text', s.lines.map(l => l.say).join(' ')], ...s.lines.map((l, i) => [`line ${i + 1} (show)`, l.show])]) {
      const w = plainWords(text); const i = w.findIndex((_, j) => runs.has(w.slice(j, j + COPIED_RUN).join(' ')));
      need(i < 0, `${at} repeats ${COPIED_RUN} words in a row from the other work: "${w.slice(i, i + COPIED_RUN).join(' ')}". Say it your own way.`);
    }
  } else notes.push('not checked: whether words were copied from the other work. Add --genome <file> to check it.');
  const anywhere = new Set([...material.values()].flatMap(x => numbersIn(x).flatMap(n => n.values)));
  // "1. Make a copy. 2. Run it" numbers a list on screen; it is not a fact.
  s.lines.forEach((l, i) => { const loose = numbersIn(l.show.replace(/(^|[:;.!?]\s*)\d\.\s+(?=\p{L})/gu, '$1')).filter(n => /\d/.test(n.said) && !n.values.some(v => anywhere.has(v))); if (loose.length) notes.push(`line ${i + 1} shows ${loose.map(n => `"${n.said}"`).join(', ')}, which is not in the material. If the viewer will read it as a fact, ask for its source.`); });
  if (!used.size) notes.push('no line rests on the material. Then this is only an opinion; ask for one fact or scene that is the person\'s own.');
  else { const idle = [...material.keys()].filter(id => !used.has(id)); if (idle.length) notes.push(`material not used: ${idle.join(', ')}.`); }
  return { problems, notes };
}

// ---------- the recording sheet ----------
const md = v => squash(v).replace(/([\\|`*_<>[\]])/g, '\\$1');
const clock = t => { const tenths = Math.round(t * 10), whole = Math.floor((tenths % 600) / 10), part = tenths % 10; return `${Math.floor(tenths / 600)}:${String(whole).padStart(2, '0')}${part ? `.${part}` : ''}`; };
function sheetText(s, genome, notes) {
  const words = spokenWords(s.lines.map(l => l.say).join(' ')).length, uses = l => (l.uses === 'opinion' ? 'opinion' : l.uses.join(', ') || 'silent');
  const work = genome && isType('object', genome.work) ? genome.work : null;
  const learned = work ? `${md(work.title)} by ${md(work.creator)}${/^https?:\/\/[^\s<>|`"]+$/.test(work.url ?? '') ? `, <${work.url}>` : ''}` : md(s.from.genome);
  return [`# ${md(s.title)}`, '', `${clock(s.own.seconds)} long. ${words} spoken words. After it, the viewer can: ${md(s.own.viewerDoes)}`, '',
    '## Record', '', '| Time | For | Say | Show | From |', '|---|---|---|---|---|',
    ...s.lines.map(l => `| ${clock(l.at)} | ${l.seconds} s | ${squash(l.say) ? md(l.say) : '_say nothing_'} | ${md(l.show)} | ${md(uses(l))} |`), '',
    '## Read aloud', '', ...s.lines.filter(l => squash(l.say)).flatMap(l => [md(l.say), '']),
    '## Get ready', '', ...[...new Set(s.lines.map(l => md(l.show)))].map(x => `- [ ] ${x}`), '',
    '## The facts it rests on', '', ...s.own.material.map(m => `- ${md(m.id)}: ${md(m.text)}`), '',
    '## What was taken and what was not', '', `- Learned from: ${learned}, move "${md(s.from.move)}"`, `- Borrowed: ${md(s.borrowed)}`, `- Changed: ${md(s.changed)}`, `- Mine: ${md(s.mine)}`, '',
    ...(notes.length ? ['## Still open', '', ...notes.map(n => `- ${md(n)}`), ''] : [])].join('\n');
}

function writeOut(out, inputs, text, overwrite) {
  const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  if (inputs.some(i => real(i) === real(out))) throw new Fail('--out must differ from the files that are read.');
  if (fs.existsSync(out) && !overwrite) throw new Fail(`${out} already exists. Pick a new name, or add --overwrite.`);
  const part = `${out}.${process.pid}.part`; // renamed at the end, so a stopped run leaves no half file
  try { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(part, text); fs.renameSync(part, out); } catch (e) { fs.rmSync(part, { force: true }); throw new Fail(`can't write ${out}: ${e.message}`); }
}

const commands = {
  check(argv) {
    const o = parseArgs(argv, { genome: 1, json: 0 }); const s = readJson(o._[0]); const found = check(s, o.genome && readGenome(o.genome));
    return report(o, o._[0], { ...found, done: found.problems.length ? '' : `${o._[0]} is in order: ${s.lines.length} lines, ${spokenWords(s.lines.map(l => l.say).join(' ')).length} words, ${s.own.seconds} s. This checks the form. Whether it is good, read it aloud to find out.` });
  },
  sheet(argv) {
    const o = parseArgs(argv, { genome: 1, out: 1, overwrite: 0, json: 0 });
    if (!o.out) throw new Fail(`sheet needs --out <sheet.md>\n${USAGE}`);
    const s = readJson(o._[0]), genome = o.genome && readGenome(o.genome); const found = check(s, genome);
    if (!found.problems.length) writeOut(o.out, [o._[0], o.genome].filter(Boolean), sheetText(s, genome, found.notes), o.overwrite);
    return report(o, o._[0], { ...found, done: `recording sheet written to ${o.out}` });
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
    console.error(`script: ${e.message}`); process.exitCode = e.code;
  }
}
