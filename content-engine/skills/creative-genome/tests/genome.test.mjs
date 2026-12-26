// node --test content-engine/skills/creative-genome/tests/genome.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, ratio } from '../scripts/genome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(here, '../scripts/genome.mjs');
const EXAMPLE = path.join(here, '../examples/evolution-of-trust.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'genome prüfung ')); // a space and an umlaut on purpose
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const file = (name, data) => { const p = path.join(tmp, name); fs.writeFileSync(p, data); return p; };
const tool = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const good = () => JSON.parse(fs.readFileSync(EXAMPLE, 'utf8'));
const edit = f => { const g = good(); f(g); return g; };
const passes = (f, label) => assert.deepEqual(check(edit(f)).problems, [], label);
const fails = (f, pattern, label) => { const p = check(edit(f)).problems; assert.ok(p.length, `${label ?? pattern} was accepted`); assert.match(p.join('\n'), pattern, label); };
const words = n => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const scored = { measure: 'views', value: 9800, median: 2100, score: 4.7, compared: 11, status: 'scored', source: 'scored.json' };

test('the example passes on the command line, and one broken rule gives code 1', () => {
  const ok = tool('check', EXAMPLE); assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /in order/);
  const bad = tool('check', file('bad.json', JSON.stringify(edit(g => { g.against = []; })))); assert.equal(bad.status, 1); assert.match(bad.stdout, /against is empty\. Write at least one other explanation/);
  const json = JSON.parse(tool('check', EXAMPLE, '--json').stdout); assert.equal(json.ok, true); assert.deepEqual(json.problems, []);
});

test('a move cites evidence that exists', () => {
  passes(g => { g.moves[0].evidence = ['e1', 'e6']; });
  fails(g => { g.moves[0].evidence = ['e1', 'e99']; }, /cites "e99"/);
  fails(g => { g.moves[0].evidence = []; }, /moves\[1\]\.evidence is empty/);
  fails(g => { g.moves[0].evidence = ['constructor']; }, /cites "constructor"/);
});

test('"creator states it" needs their words', () => {
  passes(g => { g.moves[0].support = 'creator states it'; });
  fails(g => { g.moves[0].support = 'creator states it'; g.moves[0].evidence = ['e1', 'e2']; }, /cites no quoted item/);
});

test('measured and quoted items need a source and a locator; observed ones may lack them', () => {
  passes(g => { g.evidence[1].source = null; g.evidence[1].locator = null; });
  assert.match(check(edit(g => { g.evidence[1].source = null; })).notes.join(), /"e2" has no source/);
  for (const [i, kind] of [[0, 'measured'], [2, 'quoted']]) for (const k of ['source', 'locator']) for (const v of [null, '', '  ', '\u200b']) fails(g => { g.evidence[i][k] = v; }, new RegExp(`is ${kind} but has no ${k}`), `${kind} ${k} ${JSON.stringify(v)}`);
});

test('a quote has at most 25 words, wherever it stands', () => {
  passes(g => { g.evidence[2].claim = `They write: "${words(25)}"`; });
  fails(g => { g.evidence[2].claim = `They write: "${words(26)}"`; }, /quotes 26 words/);
  passes(g => { g.evidence[2].claim = words(25); }, 'a quoted item without marks');
  fails(g => { g.evidence[2].claim = words(26); }, /quotes 26 words/, 'a quoted item without marks');
  passes(g => { g.evidence[1].claim = words(60); }, 'own words may be longer');
  for (const q of [`„${words(26)}“`, `“${words(26)}”`, `«${words(26)}»`]) fails(g => { g.evidence[1].claim = q; }, /quotes 26 words/, q.slice(0, 3));
  fails(g => { g.rights.mayUse = `It says "${words(26)}"`; }, /rights\.mayUse quotes 26 words/);
});

test('a score needs a value, a median above 0, ten earlier posts and the right sum', () => {
  passes(g => { g.result = { ...scored }; });
  passes(g => { g.result = { ...scored, compared: 10 }; });
  passes(g => { g.result = { ...scored, value: 145, median: 100, score: 1.5 }; }, 'halves round up');
  passes(g => { g.result = { ...scored, value: 10, median: 2.5, score: 4 }; }, 'a median may end in .5');
  for (const [o, p] of [[{ value: null }, /has no value/], [{ median: 0 }, /not above 0/], [{ median: null }, /not above 0/], [{ median: 0.1 }, /ends in \.5/], [{ compared: 9 }, /with 9 earlier posts/], [{ compared: null }, /with no earlier posts/], [{ score: null }, /has no score/], [{ score: 4.6 }, /divided by 2100 is 4\.7/], [{ measure: null }, /what was counted/], [{ source: ' ' }, /what was counted/]]) fails(g => { g.result = { ...scored, ...o }; }, p, JSON.stringify(o));
  assert.equal(ratio(145, 100), 1.5);
  for (const k of ['value', 'median', 'score', 'compared']) fails(g => { g.result = { ...scored, [k]: -1 }; }, new RegExp(`result\\.${k} is -1`), `${k} below 0`);
});

test('results without a score say so', () => {
  passes(g => { g.result = { ...scored, status: 'too_few', compared: 9, median: null, score: null }; });
  fails(g => { g.result = { ...scored, status: 'too_few', compared: 9 }; }, /too_few but has a score/);
  fails(g => { g.result = { ...scored, status: 'too_few', score: null, median: null }; }, /too_few with 11 earlier posts/);
  fails(g => { g.result.value = 5; }, /not_measured but has a value/);
  fails(g => { g.result.score = 5; }, /not_measured but has a score/);
  assert.match(check(edit(g => { g.notMeasured = []; })).notes.join(), /notMeasured is empty/);
});

test('one to three moves, each with its own id', () => {
  passes(g => { g.moves.length = 1; });
  fails(g => { g.moves = []; }, /moves is empty/);
  fails(g => { g.moves.push({ ...g.moves[0], id: 'four' }); }, /has 4 entries; the most is 3/);
  fails(g => { g.moves[1].id = g.moves[0].id; }, /move id .* used twice/);
  fails(g => { g.evidence[1].id = 'e1'; }, /evidence id "e1" is used twice/);
});

test('the reading is one sentence and says that it is a reading', () => {
  passes(g => { g.reading = 'Reading: das Ergebnis kommt zuerst, z. B. das fertige Dach.'; });
  fails(g => { g.reading = 'The player acts first.'; }, /must start with "Reading: "/);
  fails(g => { g.reading = 'Reading: '; }, /must start with "Reading: "/);
  fails(g => { g.reading = 'Reading: they act first. The word comes later.'; }, /more than one sentence/);
});

test('dates are real, addresses are whole, words are from the list', () => {
  passes(g => { g.readAt = '2026-12-26T03:40:00Z'; g.corrections = [{ date: '2026-12-27', was: '24 rounds', now: '25 rounds' }]; });
  fails(g => { g.readAt = '2026-02-30'; }, /readAt is 2026-02-30/); fails(g => { g.readAt = 'today'; }, /readAt is "today"/); fails(g => { g.readAt = '2026-12-26T99:00:00Z'; }, /not a real date/);
  fails(g => { g.evidence[0].readAt = '2026-13-01'; }, /evidence\[1\]\.readAt/); fails(g => { g.corrections = [{ date: '2026-02-30', was: 'a', now: 'b' }]; }, /corrections\[1\]\.date/);
  for (const u of ['javascript:alert(1)', 'ncase.me/trust', 'https://x.test/a b']) fails(g => { g.work.url = u; }, /work\.url is/, u);
  passes(g => { g.moves[0].layer = 'sound'; }); fails(g => { g.moves[0].layer = 'vibes'; }, /Use one of story/);
  fails(g => { g.moves[0].support = 'obvious'; }, /moves\[1\]\.support/); fails(g => { g.evidence[0].kind = 'guessed'; }, /evidence\[1\]\.kind/); fails(g => { g.id = 'Ten Print'; }, /small letters/);
  fails(g => { g.schema = 'creative-genome.v2'; }, /creative-genome\.v1/); fails(g => { g.result.status = 'viral'; }, /not_measured/);
});

test('every field is needed, none may be empty, and unknown ones are named', () => {
  for (const k of Object.keys(good())) fails(g => { delete g[k]; }, new RegExp(`^${k} is missing\\.`, 'm'), k);
  for (const k of Object.keys(good().work)) fails(g => { delete g.work[k]; }, new RegExp(`work\\.${k} is missing`), k);
  for (const k of ['breaks', 'does', 'name']) fails(g => { g.moves[0][k] = ' \n'; }, new RegExp(`moves\\[1\\]\\.${k} is empty`));
  fails(g => { g.rights.mayNotUse = ''; }, /rights\.mayNotUse is empty/); fails(g => { g.moves[0].how = []; }, /how is empty/); fails(g => { g.evidence = []; }, /evidence is empty/);
  fails(g => { g.viral = true; }, /viral is not a field/);
  assert.match(check(JSON.parse(JSON.stringify(good()).replace('{', '{"__proto__":{"x":1},'))).problems.join(), /__proto__ is not a field/);
  assert.match(check(edit(g => { g.moves[0].support = 'seen in several works'; g.moves[0].evidence = ['e1']; })).notes.join(), /one source/);
});

test('wrong types, null and long text get a sentence, never a crash', () => {
  for (const v of [null, 5, 'x', [], true]) assert.equal(tool('check', file('type.json', JSON.stringify(v))).status, 1, JSON.stringify(v));
  for (const k of Object.keys(good())) for (const v of [null, 7, 'X!', [null], [[]], {}, { constructor: 1 }]) { const r = check(edit(g => { g[k] = v; })); assert.ok(r.problems.length, `${k} ${JSON.stringify(v)}`); }
  fails(g => { g.reading = `Reading: ${'a'.repeat(1e6)}`; }, /1000009 characters long; the most is 2000/);
  passes(g => { g.work.title = 'Größe 🌱 進化'; g.work.creator = 'Ño'; });
  fails(g => { g.evidence[2].claim = '信頼の進化について私たちは長い間考えてきましたがまだ答えは見つかっていませんのでもう一度最初から考えてみたいと思います'; }, /quotes \d+ words/, 'script without spaces is counted too');
});

test('files that cannot be read give code 2 and a plain sentence', () => {
  for (const [n, d] of [['no.json', 'hello'], ['cut.json', '{"schema":'], ['empty.json', ''], ['space.json', ' \n'], ['bin.json', Buffer.from([0xff, 0xfe, 0, 1, 2])], ['deep.json', '['.repeat(2e5)], ['big.json', ' '.repeat(5e6 + 1)]]) {
    const r = tool('check', file(n, d)); assert.equal(r.status, 2, n); assert.ok(r.stderr.length > 20, n); assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/, n);
  }
  assert.equal(tool('check', file('bom.json', `\uFEFF${fs.readFileSync(EXAMPLE, 'utf8')}`)).status, 0, 'a byte order mark is fine');
  for (const a of [['check', path.join(tmp, 'none.json')], ['check', tmp], [], ['check'], ['nope', EXAMPLE], ['check', EXAMPLE, '--bogus'], ['constructor', EXAMPLE]]) assert.equal(tool(...a).status, 2, a.join(' '));
});
