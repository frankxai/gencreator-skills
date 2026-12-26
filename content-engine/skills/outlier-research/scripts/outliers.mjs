#!/usr/bin/env node
// outliers.mjs: finds posts that beat their own account's normal result. Node only, no network.
// Usage and exit codes: ../references/formats.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY = 86400000;
const MIN_POSTS = 10, MAX_POSTS = 20, MIN_AGE_DAYS = 3;
const SOURCES = ['pasted', 'official_api', 'apify', 'other'];
const STATUSES = ['scored', 'too_few', 'too_new', 'missing_metric'];
const EXIT = { ok: 0, bad: 1, usage: 2, partial: 3 };
const USAGE = `usage: node outliers.mjs score <file> [--as csv|json|apify] [--read-at <date>] [--out <file>] [--overwrite] [--json]
       node outliers.mjs sheet <scored-file> [--min 3] [--limit 20] [--out <file>] [--overwrite] [--json]
       node outliers.mjs check <scored-file> [--json]`;

class Fail extends Error { constructor(message, code = EXIT.bad) { super(message); this.code = code; } }
const squash = v => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const blank = v => v === null || v === undefined || /^(|-|–|—|n\/?a|null|unknown|unbekannt|k\.? ?a\.?)$/i.test(squash(v));

// ---------- reading ----------
function readText(file) {
  let buf;
  try { buf = fs.readFileSync(file); } catch (e) {
    throw new Fail(e.code === 'ENOENT' ? `can't find ${file}. Check the name and folder.` : e.code === 'EISDIR' ? `${file} is a folder, not a file.` : `can't read ${file}: ${e.message}`);
  }
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le');
  if (buf.includes(0)) throw new Fail(`${file} is not a text file. Save the list as CSV or JSON first.`);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}

function parseTable(text, sep) {
  const rows = []; let row = [], cell = '', quoted = false, line = 1, start = 1;
  const endRow = () => { row.push(cell); cell = ''; if (row.some(c => c.trim())) rows.push({ line: start, cells: row }); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else {
      quoted = false;
      // Text straight after a closing mark means the marks do not pair up, and rows were swallowed.
      const next = text.slice(i + 1, i + 200).match(/^[ \r]*([^])?/)[1];
      if (next !== undefined && next !== sep && next !== '\n') throw new Fail(`the quotation marks from line ${start} do not pair up. Put the whole cell in marks and double the ones inside it.`);
    } } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { endRow(); start = line; } else if (c !== '\r') cell += c;
  }
  if (quoted) throw new Fail(`a quotation mark opened in line ${start} is never closed. The file may be cut off.`);
  endRow();
  return rows;
}

const HEADINGS = {
  url: ['url', 'link', 'posturl', 'permalink'], account: ['account', 'konto', 'profile', 'profil', 'username', 'handle'],
  platform: ['platform', 'plattform', 'channel', 'kanal'], format: ['format', 'type', 'typ', 'posttype'],
  posted_at: ['postedat', 'posted', 'date', 'datum', 'published', 'publishedat', 'veröffentlicht', 'veröffentlichtam'],
  read_at: ['readat', 'read', 'gelesen', 'gelesenam', 'checkedat'], value: ['value', 'views', 'plays', 'aufrufe'],
  source: ['source', 'quelle'], first_line: ['firstline', 'ersterzeile', 'erstezeile'], first_frame: ['firstframe', 'erstesbild'],
  length_s: ['lengths', 'length', 'duration', 'seconds', 'länge', 'sekunden'], mechanism: ['mechanism', 'mechanismus'],
};
const headingKey = h => { const k = h.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, ''); return Object.keys(HEADINGS).find(f => HEADINGS[f].includes(k)); };

function readCsv(text) {
  const first = text.split('\n').find(l => l.trim()) || '';
  let rows;
  if (first.trim().startsWith('|')) {
    rows = text.split(/\r?\n/).map((l, i) => ({ line: i + 1, cells: l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|')) }))
      .filter(r => r.cells.some(c => c.trim()) && !r.cells.every(c => /^\s*:?-+:?\s*$/.test(c)));
  } else {
    const bare = first.replace(/"[^"]*"/g, '');
    const sep = ['\t', ';', ','].map(s => [bare.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1];
    rows = parseTable(text, sep);
  }
  if (!rows.length) throw new Fail('the file is empty.');
  const keys = rows[0].cells.map(headingKey);
  const missing = ['url', 'account', 'platform', 'format', 'posted_at', 'value'].filter(k => !keys.includes(k));
  if (missing.length) throw new Fail(`the first row must name the columns. Missing: ${missing.map(k => (k === 'value' ? 'views' : k)).join(', ')}.`);
  const twice = keys.find((k, i) => k && keys.indexOf(k) !== i);
  if (twice) throw new Fail(`two columns both mean ${twice}. Keep one.`);
  return rows.slice(1).map(r => {
    const item = Object.fromEntries(keys.flatMap((k, i) => (k ? [[k, r.cells[i]]] : [])));
    // A thousands comma without quotation marks moves every later cell, so the counts must agree.
    if (r.cells.length !== keys.length) return { row: r.line, problem: `has ${r.cells.length} cells but the heading row has ${keys.length}. A number such as 12,345 needs quotation marks` };
    const after = keys.indexOf('value') + 1;
    if (/^\s*\d{1,3}\s*$/.test(item.value) && /^\d{3}\s*$/.test(r.cells[after] ?? '') && ['first_line', 'first_frame', 'mechanism', undefined].includes(keys[after])) return { row: r.line, problem: `may hold the number ${item.value},${r.cells[after]} split over two cells. Put it in quotation marks` };
    return { row: r.line, item };
  });
}

const isApify = i => i && typeof i === 'object' && 'ownerUsername' in i && 'timestamp' in i;
function fromApify(i, warn) {
  const count = v => (Number(v) < 0 ? null : v);
  if (blank(i.videoPlayCount) && !blank(i.videoViewCount)) warn('some posts have videoViewCount but no videoPlayCount. The two count different things, so these stay without a number.');
  return {
    url: i.url || (i.shortCode ? `https://www.instagram.com/reel/${i.shortCode}/` : ''), account: i.ownerUsername, platform: 'instagram',
    format: [i.productType, i.type].find(v => !blank(v)) ?? (/\/reels?\//.test(i.url || '') ? 'reel' : null), posted_at: i.timestamp, read_at: i.read_at, source: 'apify',
    value: count(i.videoPlayCount), length_s: i.videoDuration,
  };
}

function readJson(text, as, warn) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Fail('this is not complete JSON. The export may have been cut off; save it again.'); }
  const list = Array.isArray(data) ? data : ['records', 'posts', 'items', 'data'].map(k => data?.[k]).find(Array.isArray);
  if (!list) throw new Fail('expected a JSON list of posts.');
  const apify = as === 'apify' || (!as && list.some(isApify));
  return list.map((i, n) => {
    if (!i || typeof i !== 'object' || Array.isArray(i)) return { row: n + 1, problem: 'is not a post' };
    if (apify) return i.error && !i.ownerUsername ? { row: n + 1, problem: `is an error entry from the export: ${squash(i.error)}` } : { row: n + 1, item: fromApify(i, warn) };
    return { row: n + 1, item: { ...i, value: i.value ?? i.views } };
  });
}

// ---------- one value at a time ----------
const UNITS = { k: 1e3, tsd: 1e3, m: 1e6, mio: 1e6, b: 1e9, mrd: 1e9 };
export function parseCount(v) {
  if (blank(v)) return null;
  if (typeof v === 'number') return Number.isSafeInteger(v) && v >= 0 ? v : NaN;
  const m = squash(v).toLowerCase().match(/^([\d.,' ]+?) ?(k|tsd|m|mio|b|mrd)?\.?$/);
  if (!m) return NaN;
  const n = m[1].trim();
  if (m[2]) { const x = /^\d+([.,]\d{1,2})?$/.test(n) ? Math.round(Number(n.replace(',', '.')) * UNITS[m[2]]) : NaN; return Number.isSafeInteger(x) ? x : NaN; }
  if (/^\d+$/.test(n) || /^[1-9]\d{0,2}([.,' ])\d{3}(\1\d{3})*$/.test(n)) { const x = Number(n.replace(/\D/g, '')); return Number.isSafeInteger(x) ? x : NaN; }
  return NaN;
}

// ISO dates and 24.12.2026. A date such as 03/04/2026 has two meanings and is refused.
export function parseDate(v) {
  const s = squash(v);
  const m = s.match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s?(Z|[+-]\d\d:?\d\d)?)?$/i);
  const d = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m && !d) return null;
  const [y, mo, day] = m ? [m[1], m[2], m[3]] : [d[3], d[2].padStart(2, '0'), d[1].padStart(2, '0')];
  const date = `${y}-${mo}-${day}`; const noon = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(+noon) || noon.toISOString().slice(0, 10) !== date) return null;
  if (!m || !m[4]) return { t: +noon, text: date };
  const zone = !m[7] ? 'Z' : m[7].toUpperCase().replace(/^([+-]\d\d)(\d\d)$/, '$1:$2');
  const t = Date.parse(s.replace(' ', 'T').replace(/\s?(Z|[+-]\d\d:?\d\d)$/i, '') + zone);
  return Number.isNaN(t) ? null : { t, text: new Date(t).toISOString() };
}

const FORMATS = { reels: 'reel', clips: 'reel', shorts: 'short', carousels: 'carousel', sidecar: 'carousel', karussell: 'carousel', videos: 'video', photo: 'image', images: 'image', bild: 'image' };
const PLATFORMS = { ig: 'instagram', insta: 'instagram', yt: 'youtube', fb: 'facebook' };
const name = (v, map) => { const k = squash(v).toLowerCase(); return blank(v) ? 'unknown' : Object.hasOwn(map, k) ? map[k] : k; };

function cleanUrl(v) {
  let u; try { u = new URL(squash(v)); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|igshid|igsh|si|fbclid)$/i.test(k)) u.searchParams.delete(k);
  u.hash = '';
  return u.toString().replace(/[|<>`]/g, encodeURIComponent);
}
// The same post under http, www, a trailing slash or Instagram's /p/ and /reel/ is one post.
const postKey = url => {
  const u = new URL(url), host = u.hostname.replace(/^(www|m)\./, ''); const ig = host === 'instagram.com' && u.pathname.match(/\/(?:p|reels?|tv)\/([\w-]+)/);
  return ig ? `ig ${ig[1]}` : host + u.pathname.replace(/\/$/, '') + u.search;
};
function parseLength(v) {
  if (blank(v)) return null;
  const s = squash(v).replace(',', '.'), clock = s.match(/^(?:(\d+):)?(\d{1,2}):(\d\d(?:\.\d+)?)$/);
  if (clock) return Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  const plain = s.match(/^(\d+(?:\.\d+)?) ?(s|sec|sek|sekunden|seconds)?\.?$/i); return plain ? Number(plain[1]) : NaN;
}

const dayOnly = d => d.text.length === 10;
// Whole days when either side has no time of day.
const ageDays = (posted, read) => (dayOnly(posted) || dayOnly(read) ? Math.floor(read.t / DAY) - Math.floor(posted.t / DAY) : (read.t - posted.t) / DAY);
const readTooEarly = (posted, read) => posted.t > (dayOnly(read) ? read.t + DAY - 1 : read.t);

function toRecord(i, readAt, warn) {
  const url = cleanUrl(i.url); if (!url) return 'has no usable link';
  const account = squash(i.account).replace(/^@/, '').toLowerCase(); if (blank(account)) return 'has no account';
  const posted = parseDate(i.posted_at); if (!posted) return `has no usable post date (${squash(i.posted_at) || 'empty'}). Use 2026-12-24 or 24.12.2026`;
  const read = blank(i.read_at) ? readAt : parseDate(i.read_at);
  if (!read) return blank(i.read_at) ? 'NO_READ_DATE' : `has an unusable read date (${squash(i.read_at)})`;
  if (readTooEarly(posted, read)) return 'was posted after it was read; one of the dates is wrong';
  const value = parseCount(i.value); if (Number.isNaN(value)) return `has a view count I can't read for certain (${squash(i.value)})`;
  const len = parseLength(i.length_s); if (Number.isNaN(len)) warn('some lengths could not be read and were left empty. Use seconds or 0:45.');
  const text = v => (blank(v) ? null : squash(v));
  return {
    // A date without a time could be any moment of that day.
    from: posted.t, to: dayOnly(posted) ? posted.t + DAY - 1 : posted.t, readT: read.t, age: ageDays(posted, read),
    rec: {
      schema: 'outlier.v1', url, account, platform: name(i.platform, PLATFORMS), format: name(i.format, FORMATS),
      posted_at: posted.text, read_at: read.text, source: SOURCES.includes(i.source) ? i.source : blank(i.source) ? 'pasted' : 'other',
      value, compared: 0, median: null, score: null, status: 'missing_metric',
      first_line: text(i.first_line), first_frame: text(i.first_frame), length_s: Number.isNaN(len) ? null : len, mechanism: text(i.mechanism),
    },
  };
}

// ---------- scoring ----------
// value / median to one decimal, halves up, in whole numbers: 145 / 100 is 1.5, which floats get wrong.
export function ratio(value, median) {
  if (!median) return null;
  const twice = BigInt(Math.round(median * 2));
  return Number((40n * BigInt(value) + twice) / (2n * twice)) / 10;
}
export const middle = v => { const s = [...v].sort((a, b) => a - b); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

export function scoreRows(rows) {
  const groups = new Map();
  for (const r of rows) { const k = JSON.stringify([r.rec.account, r.rec.platform, r.rec.format]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  for (const g of groups.values()) {
    const tie = (a, b) => (a.rec.url < b.rec.url ? -1 : 1);
    g.sort((a, b) => a.from - b.from || tie(a, b));
    // A post is earlier only when it was surely over before this one began.
    const queue = g.filter(r => r.rec.value !== null).sort((a, b) => a.to - b.to || tie(a, b)); const earlier = []; let next = 0;
    for (const r of g) {
      while (next < queue.length && queue[next].to < r.from) earlier.push(queue[next++].rec.value);
      const near = earlier.slice(-MAX_POSTS); const { rec } = r;
      rec.compared = near.length;
      if (rec.value !== null) {
        rec.status = r.age < MIN_AGE_DAYS ? 'too_new' : near.length < MIN_POSTS ? 'too_few' : 'scored';
        if (rec.status === 'scored') { rec.median = middle(near); rec.score = ratio(rec.value, rec.median); }
      }
    }
  }
  return rows.map(r => r.rec).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
}

// ---------- writing ----------
function writeOut(out, input, text, overwrite) {
  const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  if (real(out) === real(input)) throw new Fail('--out must differ from the input file.');
  if (fs.existsSync(out) && !overwrite) throw new Fail(`${out} already exists. Pick a new name, or add --overwrite.`);
  const part = `${out}.${process.pid}.part`; // renamed at the end, so a stopped run leaves no half file
  try { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(part, text); fs.renameSync(part, out); } catch (e) { fs.rmSync(part, { force: true }); throw new Fail(`can't write ${out}: ${e.message}`); }
}

function loadScored(file) {
  let data; try { data = JSON.parse(readText(file)); } catch (e) { if (e instanceof Fail) throw e; throw new Fail(`${file} is not JSON. Give the file that score wrote.`); }
  const list = Array.isArray(data) ? data : data?.records;
  if (!Array.isArray(list) || !list.length) throw new Fail(`${file} holds no scored posts.`);
  return list;
}

// Counts a full stop only after a real word and before a capital, so "z. B. das Dach" is one sentence.
const sentences = s => (s.replace(/\b(bzw|inkl|usw|ggf|evtl|etc|max|min|vgl|approx|incl|sog)\./gi, '$1').match(/[\p{L}\p{N}]{3,}[.!?…]+["'”“»)]*\s+["'„“«(]*[\p{Lu}\p{N}]/gu) || []).length + 1;
const words = s => squash(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
export function problems(r) {
  if (!r || typeof r !== 'object') return ['not a record'];
  const p = []; const need = (ok, msg) => { if (!ok) p.push(msg); };
  const str = k => typeof r[k] === 'string' && r[k].trim() !== '';
  need(r.schema === 'outlier.v1', 'schema is not outlier.v1');
  for (const k of ['url', 'account', 'platform', 'format']) need(str(k), `${k} is empty`);
  for (const k of ['posted_at', 'read_at']) need(str(k) && /^\d{4}-/.test(r[k]) && parseDate(r[k]), `${k} is not an ISO date`);
  const link = str('url') ? cleanUrl(r.url) : null;
  if (str('url')) need(link && !/[\s|<>`]/.test(r.url), 'url is not a plain web address');
  for (const k of ['first_line', 'first_frame']) need(r[k] == null || typeof r[k] === 'string', `${k} is not text`);
  need(r.length_s == null || (Number.isFinite(r.length_s) && r.length_s >= 0), 'length_s is not a number of seconds');
  const [posted, read] = [r.posted_at, r.read_at].map(d => (typeof d === 'string' ? parseDate(d) : null));
  if (posted && read) {
    need(!readTooEarly(posted, read), 'it was posted after it was read');
    if (r.status !== 'missing_metric') need((ageDays(posted, read) < MIN_AGE_DAYS) === (r.status === 'too_new'), 'status does not fit the age of the post');
  }
  if (r.status === 'too_few') need(r.compared < MIN_POSTS, `too_few with ${r.compared} earlier posts`);
  need(SOURCES.includes(r.source), `source is not one of ${SOURCES.join(', ')}`);
  need(STATUSES.includes(r.status), `status is not one of ${STATUSES.join(', ')}`);
  for (const k of ['value', 'median', 'score', 'first_line', 'first_frame', 'length_s', 'mechanism']) need(r[k] !== undefined, `${k} is missing; use null when unknown`);
  const count = v => Number.isSafeInteger(v) && v >= 0;
  need(r.value == null || count(r.value), 'value is not a whole number or null');
  need(count(r.compared) && r.compared <= MAX_POSTS, `compared is not a number from 0 to ${MAX_POSTS}`);
  need((r.value === null) === (r.status === 'missing_metric'), 'value and status disagree');
  if (r.status === 'scored') {
    need(r.compared >= MIN_POSTS, `scored with fewer than ${MIN_POSTS} earlier posts`);
    const half = typeof r.median === 'number' && r.median >= 0 && Number.isSafeInteger(r.median * 2);
    need(half, 'median is missing');
    if (half && count(r.value)) need(r.score === ratio(r.value, r.median), 'score is not value divided by median');
  } else need(r.score === null && r.median === null, `${r.status} must have no score and no median`);
  if (typeof r.mechanism === 'string') {
    need(/^Reading: \S/.test(r.mechanism), 'mechanism must start with "Reading: "');
    need(sentences(r.mechanism) === 1, 'mechanism is more than one sentence');
    const said = words(r.first_line), mine = ` ${words(r.mechanism).join(' ')} `;
    const run = Math.min(5, Math.max(3, said.length)); // a short first line counts when it is there whole
    need(!said.some((_, i) => i + run <= said.length && mine.includes(` ${said.slice(i, i + run).join(' ')} `)), 'mechanism repeats the words of the first line; describe it, do not copy it');
  } else need(r.mechanism == null, 'mechanism is not text');
  return p;
}

const md = v => squash(v).replace(/([\\|`*_<>[\]])/g, '\\$1');
function sheetText(list, min, limit) {
  const hits = list.filter(r => r.status === 'scored' && r.score !== null && r.score >= min).sort((a, b) => b.score - a.score || (a.url < b.url ? -1 : 1));
  const shown = hits.slice(0, limit); const n = s => list.filter(r => r.status === s).length;
  const open = v => (v === null || v === undefined ? '_to fill in after watching_' : md(v));
  const lines = ['# Reason sheet', '',
    `${hits.length} of ${n('scored')} scored posts reached ${min} times their account's normal result.${hits.length > shown.length ? ` The first ${shown.length} are shown.` : ''} Not scored: ${n('too_few')} with too few earlier posts, ${n('too_new')} too new, ${n('missing_metric')} without a number.`, '',
    'A high score says the post did better than usual for that account. It does not say why. The mechanism below is a reading by a person or a model, not a measurement. Take the mechanism, never the wording or the footage.', ''];
  if (!shown.length) lines.push('No post reached the line. Add accounts or posts before lowering it.', '');
  shown.forEach((r, i) => lines.push(`## ${i + 1}. ${md(r.account)}, ${r.score.toFixed(1)} times normal`, '', '| Item | Seen |', '|---|---|',
    `| Link | <${r.url}> |`, `| Platform and format | ${md(r.platform)}, ${md(r.format)} |`, `| Posted, read | ${r.posted_at.slice(0, 10)}, ${r.read_at.slice(0, 10)} |`,
    `| Views | ${r.value} against a median of ${r.median} from ${r.compared} earlier posts |`, `| Length | ${r.length_s === null || r.length_s === undefined ? '_unknown_' : `${r.length_s} s`} |`,
    `| First line | ${open(r.first_line)} |`, `| First frame | ${open(r.first_frame)} |`, `| Mechanism (a reading) | ${open(r.mechanism)} |`, '| Our own version | _which job, which footage, which fact_ |', ''));
  return { text: lines.join('\n'), hits: hits.length, shown: shown.length };
}

// ---------- commands ----------
function parseArgs(argv, allowed) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (!Object.hasOwn(allowed, k)) throw new Fail(`unknown option ${a}\n${USAGE}`, EXIT.usage);
    if (!allowed[k]) o[k] = true;
    else { if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Fail(`${a} needs a value`, EXIT.usage); o[k] = argv[++i]; }
  }
  if (o._.length !== 1) throw new Fail(USAGE, EXIT.usage);
  return o;
}
const say = (o, json, text) => process.stdout.write(o.json ? JSON.stringify(json, null, 1) + '\n' : text + '\n');

const commands = {
  score(argv) {
    const o = parseArgs(argv, { as: 1, 'read-at': 1, out: 1, overwrite: 0, json: 0 }); const file = o._[0];
    if (o.as && !['csv', 'json', 'apify'].includes(o.as)) throw new Fail('--as must be csv, json or apify', EXIT.usage);
    const readAt = o['read-at'] ? parseDate(o['read-at']) : null;
    if (o['read-at'] && !readAt) throw new Fail('--read-at must look like 2026-12-24', EXIT.usage);
    const warnings = new Set(); const text = readText(file).replace(/^\uFEFF/, '');
    if (!text.trim()) throw new Fail('the file is empty.');
    const asJson = o.as ? o.as !== 'csv' : /^\s*[[{"]/.test(text) && !/^\s*"[^"]*"\s*[,;\t]/.test(text);
    const items = asJson ? readJson(text, o.as, w => warnings.add(w)) : readCsv(text);
    if (!items.length) throw new Fail('the file has no posts in it.');
    const rejected = []; const byUrl = new Map(); let duplicates = 0;
    for (const { row, item, problem } of items) {
      const r = problem || toRecord(item, readAt, w => warnings.add(w));
      if (r === 'NO_READ_DATE') throw new Fail(`row ${row} does not say when the views were read. Add a read_at column, or give the day with --read-at 2026-12-24.`);
      if (typeof r === 'string') { rejected.push({ row, reason: r }); continue; }
      const key = postKey(r.rec.url); const old = byUrl.get(key);
      if (old) duplicates++;
      // The later reading wins; at the same moment a number beats an empty cell, then the higher one.
      if (!old || r.readT > old.readT || (r.readT === old.readT && (r.rec.value ?? -1) > (old.rec.value ?? -1))) byUrl.set(key, r);
    }
    const records = scoreRows([...byUrl.values()]);
    if (records.some(r => r.format === 'unknown' || r.platform === 'unknown')) warnings.add('some posts have no platform or format. They are only compared with each other, which can mix unlike posts.');
    if (records.some(r => r.status === 'scored' && r.score === null)) warnings.add('some accounts have a median of 0, so their posts have no score.');
    for (const w of warnings) console.error(`note: ${w}`);
    for (const r of rejected.slice(0, 20)) console.error(`row ${r.row} ${r.reason}`);
    if (rejected.length > 20) console.error(`and ${rejected.length - 20} more rows`);
    if (!records.length) console.error('no row could be used.');
    if (o.out && records.length) writeOut(o.out, file, JSON.stringify(records, null, 1) + '\n', o.overwrite);
    const count = Object.fromEntries(STATUSES.map(s => [s, records.filter(r => r.status === s).length]));
    const top = records.filter(r => r.score !== null).slice(0, 10).map(r => `${r.score.toFixed(1).padStart(7)}  ${r.account}  ${r.url}`);
    say(o, { ok: !rejected.length, count, duplicates, warnings: [...warnings], rejected, records },
      `${records.length} posts: ${STATUSES.map(s => `${count[s]} ${s}`).join(', ')}. ${rejected.length} rows not used, ${duplicates} duplicates.\n${top.length ? `Highest scores\n${top.join('\n')}` : ''}${o.out && records.length ? `\nwritten to ${o.out}` : ''}`);
    return !records.length ? EXIT.bad : rejected.length ? EXIT.partial : EXIT.ok;
  },
  sheet(argv) {
    const o = parseArgs(argv, { min: 1, limit: 1, out: 1, overwrite: 0, json: 0 });
    const min = Number(o.min ?? 3), limit = Number(o.limit ?? 20);
    if (!(min > 0) || !(Number.isInteger(limit) && limit > 0)) throw new Fail('--min and --limit must be numbers above 0', EXIT.usage);
    const list = loadScored(o._[0]); const broken = list.findIndex(r => problems(r).length);
    if (broken >= 0) throw new Fail(`record ${broken + 1}: ${problems(list[broken])[0]}. Run check to see everything.`);
    const s = sheetText(list, min, limit);
    if (o.out) writeOut(o.out, o._[0], s.text, o.overwrite);
    say(o, { ok: true, outliers: s.hits, shown: s.shown, ...(o.out ? { out: o.out } : { sheet: s.text }) }, o.out ? `${s.shown} posts written to ${o.out}` : s.text);
    return EXIT.ok;
  },
  check(argv) {
    const o = parseArgs(argv, { json: 0 }); const list = loadScored(o._[0]);
    const found = list.flatMap((r, i) => problems(r).map(problem => ({ record: i + 1, url: r?.url ?? null, problem }))); const seen = new Set();
    list.forEach((r, i) => { if (typeof r?.url !== 'string' || !cleanUrl(r.url)) return; const k = postKey(cleanUrl(r.url)); if (seen.has(k)) found.push({ record: i + 1, url: r.url, problem: 'the same post appears twice' }); seen.add(k); });
    say(o, { ok: !found.length, records: list.length, problems: found }, found.length ? found.map(f => `record ${f.record}: ${f.problem}`).join('\n') : `${list.length} records are in order.`);
    return found.length ? EXIT.bad : EXIT.ok;
  },
};

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.stdout.on('error', e => { if (e.code !== 'EPIPE') throw e; }); // the reader, such as head, may stop early
  try {
    const [cmd, ...rest] = process.argv.slice(2);
    if (!cmd || !Object.hasOwn(commands, cmd)) throw new Fail(USAGE, EXIT.usage);
    process.exitCode = commands[cmd](rest);
  } catch (e) {
    if (!(e instanceof Fail)) throw e;
    console.error(`outliers: ${e.message}`); process.exitCode = e.code;
  }
}
