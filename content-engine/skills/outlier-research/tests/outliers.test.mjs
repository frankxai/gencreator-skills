// node --test content-engine/skills/outlier-research/tests/outliers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { generate, toCsv, toJson, toApify, READ_AT } from './generate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(here, '../scripts/outliers.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'outliers prüfung ')); // a space and an umlaut on purpose
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const file = (name, text) => { const p = path.join(tmp, name); fs.writeFileSync(p, text); return p; };
const tool = (...args) => { const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }); return { ...r, json: () => JSON.parse(r.stdout) }; };
const scoreText = (name, text, ...args) => tool('score', file(name, text), '--json', ...args);
const pick = r => ({ status: r.status, compared: r.compared, median: r.median, score: r.score });
const HEAD = 'url,account,platform,format,posted_at,read_at,views\n';
const flat = (n, over = {}) => Array.from({ length: n }, (_, i) => ({ url: `https://x.test/${i}`, account: 'a', platform: 'instagram', format: 'reel', posted_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), read_at: READ_AT, value: 100, ...over }));

const g = generate();
test('finish test: score and status match the known answer on every row', () => {
  assert.ok(g.accounts >= 40, `${g.accounts} accounts`);
  const r = scoreText('all.csv', toCsv(g.rows));
  assert.equal(r.status, 0, r.stderr);
  const { records } = r.json();
  assert.equal(records.length, g.rows.length);
  for (const rec of records) assert.deepEqual(pick(rec), g.want.get(rec.url), rec.url);
  const seen = new Set(records.map(x => x.status));
  assert.deepEqual([...seen].sort(), ['missing_metric', 'scored', 'too_few', 'too_new']);
  console.log(`# ${g.accounts} accounts, ${records.length} rows matched`);
});

test('finish test: the same reels as table, JSON and Apify export give the same result', () => {
  const reels = g.rows.filter(r => r.format === 'reel' && r.platform === 'instagram');
  const strip = r => r.json().records.map(({ source, ...x }) => x);
  const csv = scoreText('r.csv', toCsv(reels)); const json = scoreText('r.json', toJson(reels));
  const apify = scoreText('a.json', toApify(reels), '--read-at', READ_AT);
  assert.deepEqual(strip(json), strip(csv));
  assert.deepEqual(strip(apify), strip(csv));
  assert.equal(apify.json().records[0].source, 'apify');
});

test('halves round up, also where floating point would round down', () => {
  const rows = [...flat(10), { ...flat(1)[0], url: 'https://x.test/half', posted_at: '2026-03-01', value: 145 }];
  assert.equal(scoreText('half.json', toJson(rows)).json().records.find(r => r.url.endsWith('half')).score, 1.5);
});

test('pasted tables: semicolons, tabs, a Markdown table, German headings, quotes, BOM, Windows line ends and old encodings', () => {
  const de = '\uFEFFLink;Konto;Plattform;Format;Datum;Gelesen am;Aufrufe\r\nhttps://x.test/1;"@Müller; Söhne";Instagram;Reels;03.11.2026;20.12.2026;12.345\r\n';
  const a = scoreText('de.csv', de).json().records[0];
  assert.deepEqual([a.account, a.platform, a.format, a.posted_at, a.value], ['müller; söhne', 'instagram', 'reel', '2026-11-03', 12345]);
  const b = scoreText('t.txt', de.replace('"@Müller; Söhne"', '@Müller').replaceAll(';', '\t')).json().records[0];
  assert.equal(b.value, 12345);
  const c = scoreText('m.md', '| url | account | platform | format | posted_at | read_at | views |\n|---|---|---|---|---|---|---|\n| https://x.test/1 | a | instagram | reel | 2026-11-03 | 2026-12-20 | 1.2K |\n').json().records[0];
  assert.equal(c.value, 1200);
  const d = tool('score', file('latin.csv', Buffer.from(de.slice(1), 'latin1')), '--json').json().records[0];
  assert.equal(d.account, 'müller; söhne');
  const e = tool('score', file('u16.csv', Buffer.from(de, 'utf16le')), '--json').json().records[0];
  assert.equal(e.account, 'müller; söhne');
});

test('numbers are read or refused, never guessed', () => {
  const line = v => `https://x.test/1,a,instagram,reel,2026-11-03,2026-12-20,"${v}"\n`;
  const val = v => scoreText('n.csv', HEAD + line(v)).json();
  for (const [t, n] of [['12.345', 12345], ['1,234,567', 1234567], ['3,4 Mio.', 3400000], ['1.5M', 1500000], ['2 Tsd.', 2000], ['0', 0], ['12 345', 12345]]) assert.equal(val(t).records[0].value, n, t);
  for (const t of ['', '-', 'n/a', 'unknown']) assert.equal(val(t).records[0].status, 'missing_metric', t);
  for (const t of ['12.5', '-5', 'viele', '1.234,5', '1,2,3']) { assert.equal(val(t).records.length, 0, t); assert.equal(val(t).rejected.length, 1, t); }
});

test('rows that cannot be placed are listed with a reason, and the exit code says so', () => {
  const r = scoreText('bad.csv', HEAD + ['https://x.test/1,a,instagram,reel,03/04/2026,2026-12-20,5', 'https://x.test/2,,instagram,reel,2026-11-03,2026-12-20,5', 'https://x.test/3,a,instagram,reel,2026-12-24,2026-12-20,5', 'https://x.test/4,a,instagram,reel,2026-02-30,2026-12-20,5', ',a,instagram,reel,2026-11-03,2026-12-20,5', 'https://x.test/6,a,instagram,reel,2026-11-03,2026-12-20,5'].join('\n'));
  assert.equal(r.status, 3);
  assert.deepEqual(r.json().rejected.map(x => x.row), [2, 3, 4, 5, 6]);
  assert.equal(r.json().records.length, 1);
});

test('no read date is a refusal, not today', () => {
  const r = scoreText('noread.json', JSON.stringify(flat(2, { read_at: undefined })));
  assert.equal(r.status, 1); assert.match(r.stderr, /--read-at/);
});

test('the same post twice counts once and the later reading wins', () => {
  const rows = flat(11); const dup = { ...rows[10], url: rows[10].url + '?utm_source=x', read_at: '2026-12-21T00:00:00Z', value: 900 };
  const out = scoreText('dup.json', JSON.stringify([dup, ...rows])).json();
  assert.equal(out.records.length, 11); assert.equal(out.records.find(r => r.url.endsWith('/10')).score, 9); assert.equal(out.duplicates, 1);
});

test('posts at the same moment are not earlier than each other', () => {
  const rows = flat(12, { posted_at: '2026-10-01T00:00:00Z' });
  assert.ok(scoreText('same.json', JSON.stringify(rows)).json().records.every(r => r.compared === 0 && r.status === 'too_few'));
});

test('Apify view counts are not swapped in for missing play counts', () => {
  const item = { url: 'https://www.instagram.com/reel/A/', ownerUsername: 'a', productType: 'clips', timestamp: '2026-11-01T00:00:00.000Z', videoViewCount: 50 };
  const r = scoreText('v.json', JSON.stringify([item]), '--read-at', '2026-12-20');
  assert.equal(r.json().records[0].status, 'missing_metric'); assert.match(r.json().warnings.join(), /videoViewCount/);
});

test('wrong, empty and missing files get a plain sentence and code 1; bad use gets code 2', () => {
  for (const [n, t] of [['e.csv', ''], ['e.json', '[]'], ['cut.json', '[{"url":'], ['h.csv', HEAD], ['x.csv', 'a,b\n1,2\n'], ['p.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0])], ['s.json', '"hi"'], ['nul.json', '[null, 5]']]) {
    const r = scoreText(n, t); assert.ok([1, 3].includes(r.status), n); assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/, n); assert.ok(r.stderr.length > 10, n);
  }
  assert.equal(tool('score', path.join(tmp, 'none.csv')).status, 1);
  assert.equal(tool('score', tmp).status, 1);
  assert.equal(tool().status, 2); assert.equal(tool('score').status, 2); assert.equal(tool('nope', 'x').status, 2);
  assert.equal(tool('score', file('ok.csv', HEAD), '--bogus').status, 2);
});

test('score, sheet and check work together, and nothing is overwritten', () => {
  const rows = [...flat(10), { ...flat(1)[0], url: 'https://x.test/top', posted_at: '2026-03-01', value: 450, first_line: 'Wir | haben\nneu gebaut', account: '=a' }].map(r => ({ ...r, account: '=a' }));
  const inp = file('in.json', JSON.stringify(rows)); const out = path.join(tmp, 'scored.json'); const md = path.join(tmp, 'blatt größe.md');
  assert.equal(tool('score', inp, '--out', out).status, 0);
  assert.equal(tool('score', inp, '--out', out).status, 1);
  assert.equal(tool('score', inp, '--out', inp, '--overwrite').status, 1, 'never the input');
  assert.equal(tool('check', out).status, 0);
  assert.equal(tool('sheet', out, '--out', md).status, 0);
  const text = fs.readFileSync(md, 'utf8');
  assert.match(text, /https:\/\/x\.test\/top/); assert.match(text, /4\.5 times/); assert.match(text, /Wir \\\| haben neu gebaut/);
  assert.doesNotMatch(text, /x\.test\/3/);
  assert.equal(tool('sheet', out, '--min', '99').status, 0);
  assert.equal(tool('sheet', out, '--min', 'x').status, 2);
});

test('check finds broken records', () => {
  const good = { schema: 'outlier.v1', url: 'https://x.test/1', account: 'a', platform: 'instagram', format: 'reel', posted_at: '2026-11-03', read_at: '2026-12-20', source: 'pasted', value: 450, compared: 10, median: 100, score: 4.5, status: 'scored', first_line: null, first_frame: null, length_s: null, mechanism: null };
  const codes = o => tool('check', file('c.json', JSON.stringify([{ ...good, ...o }])), '--json');
  assert.equal(codes({}).status, 0);
  for (const bad of [{ score: 4.6 }, { status: 'great' }, { compared: 9 }, { compared: 21 }, { value: null }, { url: '' }, { schema: 'x' }, { median: undefined }, { status: 'too_new' }, { source: 'web' }, { posted_at: '2026-12-19' }, { posted_at: '2026-12-25' }, { status: 'too_few', score: null, median: null, compared: 12 }, { status: 'too_new', score: null, median: null }, { url: 'javascript:alert(1)' }, { url: 'https://x.test/a|b' }, { url: 'https://x.test/>\n# X' }, { length_s: -5 }, { length_s: '<b>' }, { first_line: {} }, { first_line: 'Look at this roof', mechanism: 'Reading: it shouts look at this roof and shows it.' },
    { mechanism: 'It shows the result first.' }, { mechanism: 'Reading: one. Two things here.' }, { first_line: 'Nobody tells you this about old roofs', mechanism: 'Reading: it says nobody tells you this about old roofs and waits.' }]) assert.equal(codes(bad).status, 1, JSON.stringify(bad));
  assert.equal(codes({ mechanism: 'Reading: the finished room comes before the problem, so the viewer wants the way there.' }).status, 0);
  for (const m of ['Reading: das Ergebnis kommt zuerst, z. B. das fertige Dach.', 'Reading: the result comes first, e.g. A full roof.']) assert.equal(codes({ mechanism: m }).status, 0, m);
  assert.equal(tool('check', file('two.json', JSON.stringify([good, { ...good, url: 'https://x.test/1/' }]))).status, 1);
  assert.equal(tool('check', file('c0.json', '[]')).status, 1);
});

// Found by a hostile tester; each of these once passed silently.
test('hostile: moved cells, stray quotation marks and short rows are never read quietly', () => {
  const row = 'https://x.test/1,a,instagram,reel,2026-11-03,2026-12-20,';
  for (const [h, t] of [[HEAD.trim() + ',first_line', row + '12,345'], [HEAD.trim() + ',first_line', row + '12,345,'], [HEAD.trim(), row.slice(0, -1)]]) { const r = scoreText('shift.csv', `${h}\n${t}\n`); assert.equal(r.json().rejected.length, 1, t); assert.notEqual(r.status, 0); }
  const q = scoreText('quote.csv', `${HEAD.trim()},first_line\n${row}5,"Wow, that roof\n${row}6,x\n${row}7,"Look at this\n`); assert.equal(q.status, 1); assert.match(q.stderr, /do not pair up/);
});
test('hostile: one post under several addresses counts once', () => {
  const rows = flat(9).map((r, i) => ({ ...r, url: `https://www.instagram.com/reel/A${i}/` })); const hit = { ...rows[0], url: 'https://www.instagram.com/reel/HIT/', posted_at: '2026-03-01', value: 500 };
  const again = ['http://instagram.com/reel/A3', 'https://www.instagram.com/p/A3/?igsh=1', 'https://m.instagram.com/muster/reel/A3/'].map(url => ({ ...rows[3], url }));
  const out = scoreText('addr.json', JSON.stringify([...rows, hit, ...again])).json(); assert.equal(out.duplicates, 3); assert.equal(out.records.find(r => r.url.includes('HIT')).status, 'too_few');
});
test('hostile: a post known only by its day is not earlier than one at a time that day', () => {
  const rows = [...flat(10, { posted_at: '2026-11-20' }), { ...flat(1)[0], url: 'https://x.test/hit', posted_at: '2026-11-20T00:30:00Z', value: 500 }];
  assert.equal(scoreText('day.json', JSON.stringify(rows)).json().records.find(r => r.url.endsWith('hit')).compared, 0);
});
test('hostile: odd numbers, both value and views, lengths, Apify formats, huge days, empty --out', () => {
  const one = o => scoreText('o.json', JSON.stringify([{ ...flat(1)[0], ...o }])).json();
  for (const v of ['0.500', '0,123', '99999999999999999K']) assert.equal(one({ value: v }).rejected.length, 1, v);
  assert.equal(one({ value: null, views: 500 }).records[0].value, 500); assert.equal(one({ length_s: '0:45' }).records[0].length_s, 45); assert.equal(one({ length_s: '30s' }).records[0].length_s, 30); assert.match(one({ length_s: 'kurz' }).warnings.join(), /lengths/);
  const ap = scoreText('sc.json', JSON.stringify([{ url: 'https://www.instagram.com/p/Z/', ownerUsername: 'a', type: 'Sidecar', timestamp: '2026-11-01T00:00:00Z', videoPlayCount: 5 }]), '--read-at', '2026-12-20').json(); assert.equal(ap.records[0].format, 'carousel');
  assert.equal(scoreText('huge.json', JSON.stringify([...flat(150000, { posted_at: '2026-10-01' }), { ...flat(1)[0], url: 'https://x.test/last', posted_at: '2026-10-05' }])).status, 0);
  assert.equal(tool('score', file('eo.json', '[]'), '--out', '').status, 2);
});

test('the example files give one clear outlier', () => {
  for (const [f, ...a] of [['posts.csv'], ['apify-made-by-hand.json', '--read-at', '2026-12-20']]) {
    const r = tool('score', path.join(here, '../examples', f), '--json', ...a); assert.equal(r.status, 0, r.stderr);
    assert.equal(r.json().records.filter(x => x.score >= 3).length, 1);
  }
});
