// node --test content-engine/skills/original-script/tests/script.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, numbersIn } from '../scripts/script.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(here, '../scripts/script.mjs');
const EXAMPLE = path.join(here, '../examples/how-a-post-gets-its-score.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'script prüfung '));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const file = (name, data) => { const p = path.join(tmp, name); fs.writeFileSync(p, data); return p; };
const tool = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const good = () => JSON.parse(fs.readFileSync(EXAMPLE, 'utf8'));
const edit = f => { const s = good(); f(s); return s; };
const passes = (f, label, genome) => assert.deepEqual(check(edit(f), genome).problems, [], label);
const fails = (f, pattern, label, genome) => { const p = check(edit(f), genome).problems; assert.ok(p.length, `${label ?? pattern} was accepted`); assert.match(p.join('\n'), pattern, label); };
const words = n => Array.from({ length: n }, () => 'word').join(' ');
const one = (say, uses, text = 'A plain fact.') => edit(s => { s.own.material = [{ id: 'm1', text }]; s.own.seconds = 60; s.lines = [{ at: 0, seconds: 60, say, show: 'A desk.', uses }]; });
// A small genome made here, so that this folder needs no other skill.
const QUOTE = 'first you play and only then do we tell you who they were';
const genome = { schema: 'creative-genome.v1', id: 'evolution-of-trust', work: { title: 'A | work', creator: 'Someone', url: 'https://x.test/' }, evidence: [{ id: 'e1', kind: 'quoted', claim: `They say: "${QUOTE}"` }, { id: 'e2', kind: 'observed', claim: 'an own remark about how the page is built from parts' }], moves: [{ id: 'meet-it-before-the-name' }] };
const GENOME = file('genome.json', JSON.stringify(genome));

test('the example passes on the command line, and one broken rule gives code 1', () => {
  const ok = tool('check', EXAMPLE, '--genome', GENOME); assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /in order/); assert.doesNotMatch(ok.stdout, /note:/);
  const bad = tool('check', file('bad.json', JSON.stringify(edit(s => { s.lines[0].say = 'One got 51,000 views.'; })))); assert.equal(bad.status, 1); assert.match(bad.stdout, /line 1 says "51,000", which is not in the material/);
  assert.equal(JSON.parse(tool('check', EXAMPLE, '--json').stdout).ok, true);
});

test('every spoken line rests on material or is an opinion', () => {
  passes(s => { s.lines[6].uses = 'opinion'; });
  fails(s => { s.lines[6].uses = []; }, /line 7 is spoken but names no source/);
  fails(s => { s.lines[6].uses = ['m99']; }, /line 7 uses "m99", but there is no such material/); fails(s => { s.lines[6].uses = ['toString']; }, /uses "toString"/);
  fails(s => { s.lines[6].uses = 'fact'; }, /lines\[7\]\.uses does not fit/); fails(s => { s.own.material[1].id = 'm1'; }, /material id "m1" is used twice/);
  passes(s => { s.lines[1].uses = []; }, 'a silent line needs none');
});

test('a spoken number stands in the material that the line names', () => {
  for (const [say, text] of [['It took 25 rounds.', 'There were twenty-five rounds.'], ['It took twenty-five rounds.', '25 rounds'], ['Es waren fünfundzwanzig.', '25 Stück'], ['50,000 people', '50K people'], ['3,4 Mio. Menschen', '3400000'], ['at 0:45', 'cut at 0:45'], ['two hundred and fifty', '250'], ['dreitausendfünfhundert', '3.500 Euro'], ['No one came, one of them left.', 'nobody'], ['Version v2 on H264', 'nothing'], ['It is from nineteen seventy-four.', 'built in 1974'], ['in twenty nineteen', '2019'], ['We sank twice.', 'sank 2 times'], ['An elf came by.', 'nothing'], ['Wir waren elf.', '11 people'], ['It took twenty-one rounds.', '21 rounds'], ['There were 2500 attempts.', 'There were two thousand five hundred attempts.'], ['There were 2500000 attempts.', 'There were two million five hundred thousand attempts.'], ['Three billion two hundred million was spent.', 'We spent 3200000000.'], ['There were 0 attempts.', 'There were zero attempts.'], ['Es waren null Versuche.', '0 Versuche'], ['There were 50000 attempts.', 'There were 50\u202f000 attempts.'], ['There were 1000000 attempts.', 'There were 1,000,000 attempts.'], ['It cost 1234.5 euros.', 'It cost 1.234,50 euros.'], ['There were 2500000 attempts.', 'There were 2 million 500 thousand attempts.']]) assert.deepEqual(check(one(say, ['m1'], text)).problems, [], say);
  for (const [say, text] of [['It took 26 rounds.', 'There were 25 rounds.'], ['It took twenty-one rounds.', '20 rounds'], ['There were 200500 attempts.', 'There were two thousand five hundred attempts.'], ['There were 2000000 attempts.', 'There were two million five hundred thousand attempts.'], ['There were 2500000 attempts.', 'There were two million five hundred thousand and one.'], ['Es waren sechsundzwanzig.', '25 Stück'], ['fifty people', 'many people'], ['50 people', '50K people'], ['a hundred people', 'ninety people'], ['4.8 times', '4.7 times'], ['3D shots', 'shots'], ['a million', 'many'], ['We sank twice.', 'we sank'], ['nineteen seventy-four', '1975'], ['There were zero attempts.', 'There were five attempts.'], ['Es waren null Versuche.', '5 Versuche'], ['There were 50 attempts.', 'There were 50\u202f000 attempts.'], ['There were 1000 attempts.', 'There were 1,000,000 attempts.'], ['There were 1000 attempts.', 'There were 1.000.000 attempts.'], ['There were 2000000 attempts.', 'There were 2 million 500 thousand attempts.']]) assert.match(check(one(say, ['m1'], text)).problems.join(), /not in the material it names/, say);
  fails(s => { s.lines[2].uses = ['m1']; }, /line 3 says "2,100"/, 'the number is in another fact than the one named');
  assert.match(check(one('It is worth 10 of the others.', 'opinion', '10')).problems.join(), /is an opinion but says the number "10"/); assert.deepEqual(check(one('I like it more.', 'opinion')).problems, []);
  assert.deepEqual(numbersIn('constructor __proto__ hundredth'), []);
  assert.deepEqual(numbersIn('two million five hundred thousand').map(n => n.values), [[2500000]]);
  assert.deepEqual(numbersIn('2 million 500 thousand').map(n => n.values), [[2500000]], 'digits after a big multiplier form the lower group');
  assert.deepEqual(numbersIn('There were 50\u202f000 attempts.').map(n => n.values), [[50000]], 'a narrow no-break space groups digits');
  assert.deepEqual(numbersIn('There were 50000 attempts.').map(n => n.values), [[50000]]);
  assert.deepEqual(numbersIn('1,000,000').map(n => n.values), [[1000000]], 'a grouped number does not also read its last group as decimals');
  assert.deepEqual(numbersIn('1.000.000').map(n => n.values), [[1000000]]);
  assert.deepEqual(numbersIn('1.000,50').map(n => n.values), [[1000.5]]);
  assert.deepEqual(numbersIn('1,234.50').map(n => n.values), [[1234.5]]);
  assert.deepEqual(numbersIn('1.234').map(n => n.values), [[1234, 1.234]], 'a single separator stays ambiguous');
  assert.match(check(edit(s => { s.lines[0].show = 'A sign that says 777.'; })).notes.join(), /line 1 shows "777"/);
  assert.deepEqual(check(edit(s => { s.lines[0].show = 'Text appears: 1. Make a copy. 2. Run it. 3. Look.'; }), genome).notes, [], 'the numbers of a list are not facts'); assert.match(check(edit(s => { s.lines[0].show = 'The game stops in round 7. Then a hand appears.'; })).notes.join(), /shows "7"/);
});

test('a line may rest on a fact and be partly an opinion, but its numbers still need the fact', () => {
  assert.deepEqual(check(one('It weighs 9 kilos and I love it.', ['m1', 'opinion'], 'It weighs 9 kilos.')).problems, []);
  assert.deepEqual(check(one('I like it more.', ['opinion'])).problems, []);
  assert.match(check(one('It weighs 9 kilos and I love it.', ['m1', 'opinion'])).problems.join(), /"9"/);
});

test('an opinion-only line has no number, even from the subject or what the viewer does', () => {
  const subject = one('I think 5 tools are best.', 'opinion'); subject.own.subject = 'Reviewing 5 tools.';
  assert.match(check(subject).problems.join('\n'), /is an opinion but says the number "5"/);
  const viewer = one('Time the first 2 minutes.', 'opinion'); viewer.own.viewerDoes = 'Time the first 2 minutes of a film.';
  assert.match(check(viewer).problems.join('\n'), /is an opinion but says the number "2"/);
  assert.deepEqual(check(one('It weighs 9 kilos and I love it.', ['m1', 'opinion'], 'It weighs 9 kilos.')).problems, []);
});

test('numbers in the subject and in what the viewer does are the person\'s own', () => {
  const s = one('Time the first 2 minutes.', ['m1']);
  s.own.viewerDoes = 'Time the first 2 minutes of a film.';
  assert.deepEqual(check(s).problems, []);
});

test('no six words in a row come from the quotes of the other work', () => {
  passes(s => { s.lines[6].say = 'first you play and only watch.'; }, 'five words', genome);
  fails(s => { s.lines[6].say = 'First, you play and only then.'; }, /the spoken text repeats 6 words in a row from the other work: "first you play and only then"/, 'six words', genome);
  fails(s => { s.lines[5].say = 'First you play'; s.lines[6].say = 'and only then.'; }, /the spoken text repeats/, 'split over two lines', genome);
  fails(s => { s.title = QUOTE; }, /title repeats/, 'title', genome); fails(s => { s.lines[0].show = `Text on screen: ${QUOTE}`; }, /line 1 \(show\) repeats/, 'show', genome);
  passes(s => { s.lines[6].say = 'an own remark about how the page is built'; }, 'only quotes count, not our notes', genome);
  const mixed = { ...genome, evidence: [{ id: 'e1', kind: 'quoted', claim: 'They say: "We don\'t need another tool at all"' }, genome.evidence[1]] };
  fails(s => { s.lines[6].say = "東京. We don't need another tool at all."; }, /the spoken text repeats 6 words in a row from the other work: "we don t need another tool"/, 'mixed-language text is tokenized like the quote', mixed);
  fails(s => { s.lines[6].say = "We don't need another tool at all."; }, /the spoken text repeats/, 'plain text is tokenized like the quote', mixed);
  passes(s => { s.lines[6].say = '東京. We need another kind of tool at all.'; }, 'mixed-language text without a copied run passes', mixed);
  passes(s => { s.title = QUOTE; }, 'without the genome it cannot be seen'); assert.match(check(good()).notes.join(), /not checked: whether words were copied/);
  fails(() => {}, /the genome file is "other"/, 'id', { ...genome, id: 'other' }); fails(s => { s.from.move = 'nope'; }, /no move "nope"\. It has: meet-it-before-the-name/, 'move', genome);
  assert.equal(tool('check', EXAMPLE, '--genome', EXAMPLE).status, 2, 'not a genome');
});

test('spoken words fit the time at 2.6 a second', () => {
  const timed = (n, sec) => check({ ...one(words(n), 'opinion'), lines: [{ at: 0, seconds: sec, say: words(n), show: 'x', uses: 'opinion' }] }).problems;
  assert.deepEqual(timed(13, 5), []); assert.match(timed(14, 5).join(), /line 1 has 14 words for 5 s\. At 2\.6 words a second 13 fit\. Cut 1 or give it 5\.4 s/); assert.deepEqual(timed(14, 5.4), []);
  const ja = '私たちは長い間この問題について考えてきましたがまだ答えは見つかっていません'; assert.match(check(edit(s => { s.lines[6].say = ja; s.lines[6].seconds = 1; s.lines[6].uses = 'opinion'; })).problems.join(), /line 7 has \d\d words for 1 s/, 'script without spaces');
});

test('times start at 0, go in order and end in time', () => {
  passes(s => { s.lines[7].at = 43.5; s.own.seconds = 50; }); passes(s => { s.own.seconds = 90; }, 'may end earlier'); passes(s => { s.lines[1].seconds = 2; }, 'a gap is allowed');
  fails(s => { s.lines[0].at = 1; }, /The first line starts at 0/); fails(s => { s.lines[1].at = 5; }, /line 2 starts at 5 s, but the line before ends at 5\.5 s/); fails(s => { s.lines.reverse(); }, /starts at/);
  fails(s => { s.own.seconds = 49; }, /the lines end at 50 s, but the whole is 49 s/); fails(s => { s.lines[0].seconds = 0; }, /more than 0/); fails(s => { s.lines[0].at = -1; }, /lines\[1\]\.at is -1/); fails(s => { s.own.seconds = 0; }, /own\.seconds is 0/);
  assert.deepEqual(check({ ...one('', []), lines: [0.1, 0.2, 0.3].map((x, i) => ({ at: [0, 0.1, 0.3][i], seconds: x, say: '', show: 'x', uses: [] })) }).problems, [], 'sums such as 0.1 + 0.2 do not trip it');
});

test('borrowed, changed and mine are filled, one sentence each', () => {
  for (const k of ['borrowed', 'changed', 'mine']) { fails(s => { s[k] = ' '; }, new RegExp(`${k} is empty`)); fails(s => { s[k] = 'This one here. And another one.'; }, new RegExp(`${k} is more than one sentence`)); fails(s => { delete s[k]; }, new RegExp(`${k} is missing`)); }
  passes(s => { s.mine = 'Our own job, z. B. das Dach in Kiel.'; });
});

test('the person\'s own facts come first', () => {
  fails(s => { s.own.material = []; }, /own\.material is empty\. Ask the person for their facts/); fails(s => { s.own.material[0].text = ''; }, /own\.material\[1\]\.text is empty/); fails(s => { s.own.viewerDoes = ''; }, /viewerDoes is empty/); fails(s => { s.lines[0].show = ''; }, /show is empty/); fails(s => { s.lines = []; }, /lines is empty/);
  assert.match(check(one('I like it.', 'opinion')).notes.join(), /no line rests on the material/); assert.match(check(edit(s => { s.own.material.push({ id: 'm7', text: 'unused' }); })).notes.join(), /material not used: m7/);
});

test('every field is needed; wrong types, prototype keys and long text get a sentence', () => {
  for (const k of Object.keys(good())) { fails(s => { delete s[k]; }, new RegExp(`^${k} is missing\\.`, 'm'), k); for (const v of [null, 7, {}, [null], [[]], { constructor: 1 }]) fails(s => { s[k] = v; }, /./, `${k} ${JSON.stringify(v)}`); }
  for (const v of [null, 5, 'x', [], true]) assert.equal(tool('check', file('type.json', JSON.stringify(v))).status, 1, JSON.stringify(v));
  assert.match(check(JSON.parse(JSON.stringify(good()).replace('{', '{"__proto__":{"x":1},'))).problems.join(), /__proto__ is not a field/);
  for (const id of ['m 1', '-m', 'm|1']) fails(s => { s.own.material[0].id = id; }, /own\.material\[1\]\.id is /, id); fails(s => { s.from.genome = 'Orca File'; }, /from\.genome is "Orca File"/);
  fails(s => { s.lines = Array(1001).fill(s.lines[0]); }, /lines has 1001 entries; the most is 1000/);
  fails(s => { s.lines[0].say = 'word '.repeat(1e5); }, /the most is 2000/); fails(s => { s.lines[0].say = null; }, /must be text, not null/); passes(s => { s.title = 'Größe 進化 🌱'; });
  for (const say of ['1'.repeat(1999), '1,'.repeat(999), 'hundert'.repeat(280), 'tausendund'.repeat(190)]) assert.ok(check(one(say, ['m1'])).problems.length >= 0, 'odd text ends');
});

test('sheet writes a plain recording sheet and keeps what exists', () => {
  const out = path.join(tmp, 'blatt größe.md'); const r = tool('sheet', EXAMPLE, '--genome', GENOME, '--out', out); assert.equal(r.status, 0, r.stderr);
  const t = fs.readFileSync(out, 'utf8'); for (const l of good().lines) if (l.say) assert.ok(t.includes(`| ${l.say} |`), l.say);
  assert.match(t, /\| 0:05\.5 \| 3 s \| _say nothing_ \|/); assert.match(t, /Learned from: A \\\| work by Someone, <https:\/\/x\.test\/>/); assert.match(t, /- Borrowed: .+\n- Changed: .+\n- Mine: /); assert.doesNotMatch(t, /Still open/);
  assert.equal(tool('sheet', EXAMPLE, '--out', out).status, 2, 'not twice'); assert.equal(fs.readFileSync(out, 'utf8'), t); assert.equal(tool('sheet', EXAMPLE, '--out', out, '--overwrite').status, 0); assert.match(fs.readFileSync(out, 'utf8'), /Still open[\s\S]*not checked/);
  const copy = file('copy.json', JSON.stringify(good())); assert.equal(tool('sheet', copy, '--out', copy, '--overwrite').status, 2, 'never the input'); assert.equal(tool('sheet', EXAMPLE).status, 2, 'needs --out');
  const bad = path.join(tmp, 'no.md'); assert.equal(tool('sheet', file('b.json', JSON.stringify(edit(s => { s.mine = ''; }))), '--out', bad).status, 1); assert.equal(fs.existsSync(bad), false, 'nothing is written for a broken script');
  tool('sheet', file('inj.json', JSON.stringify(edit(s => { s.lines[0].show = '<script>|x|\n# Head'; }))), '--out', bad); assert.match(fs.readFileSync(bad, 'utf8'), /\\<script\\>\\\|x\\\| # Head/);
});

test('sheet times round up into the next second or minute instead of showing 60', () => {
  const s = edit(x => {
    x.own.seconds = 70;
    x.lines = [
      { at: 0, seconds: 9.96, say: '', show: 'A desk.', uses: [] },
      { at: 9.96, seconds: 0.04, say: '', show: 'A hand.', uses: [] },
      { at: 10, seconds: 49.96, say: '', show: 'A wall.', uses: [] },
      { at: 59.96, seconds: 0.04, say: '', show: 'A door.', uses: [] },
      { at: 60, seconds: 9.96, say: '', show: 'A roof.', uses: [] },
      { at: 69.96, seconds: 0.04, say: '', show: 'A road.', uses: [] },
    ];
  });
  const out = path.join(tmp, 'rund.md'); const r = tool('sheet', file('round.json', JSON.stringify(s)), '--genome', GENOME, '--out', out); assert.equal(r.status, 0, r.stderr);
  const t = fs.readFileSync(out, 'utf8');
  assert.match(t, /\| 0:10 \| 0\.04 s \| _say nothing_ \| A hand\. \|/);
  assert.match(t, /\| 1:00 \| 0\.04 s \| _say nothing_ \| A door\. \|/);
  assert.match(t, /\| 1:10 \| 0\.04 s \| _say nothing_ \| A road\. \|/);
  assert.match(t, /1:10 long\. 0 spoken words\./);
  assert.doesNotMatch(t, /0:09\.10|0:59\.10|1:60|0:60/);
});

test('files that cannot be read give code 2 and a plain sentence', () => {
  for (const [n, d] of [['no.json', 'hello'], ['cut.json', '{"schema":'], ['empty.json', ''], ['bin.json', Buffer.from([0xff, 0xfe, 0, 1])], ['big.json', ' '.repeat(5e6 + 1)]]) for (const a of [['check', file(n, d)], ['check', EXAMPLE, '--genome', file(n, d)]]) {
    const r = tool(...a); assert.equal(r.status, 2, n); assert.ok(r.stderr.length > 20, n); assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/, n);
  }
  for (const a of [['check', path.join(tmp, 'none.json')], ['check', tmp], [], ['check'], ['nope', EXAMPLE], ['check', EXAMPLE, '--bogus'], ['check', EXAMPLE, '--genome']]) assert.equal(tool(...a).status, 2, a.join(' '));
});
