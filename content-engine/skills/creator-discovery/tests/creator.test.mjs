// node --test content-engine/skills/creator-discovery/tests/creator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check } from '../scripts/creator.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(here, '../scripts/creator.mjs');
const EXAMPLE = path.join(here, '../examples/nicky-case.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'creator prüfung '));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const file = (name, data) => { const p = path.join(tmp, name); fs.writeFileSync(p, data); return p; };
const tool = (...args) => spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const good = () => JSON.parse(fs.readFileSync(EXAMPLE, 'utf8'));
const edit = f => { const c = good(); f(c); return c; };
const passes = (f, label) => assert.deepEqual(check(edit(f)).problems, [], label);
const fails = (f, pattern, label) => { const p = check(edit(f)).problems; assert.ok(p.length, `${label ?? pattern} was accepted`); assert.match(p.join('\n'), pattern, label); };
const words = n => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

test('the example passes on the command line, and one broken rule gives code 1', () => {
  const ok = tool('check', EXAMPLE); assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /1 creator record/);
  const bad = tool('check', file('bad.json', JSON.stringify(edit(c => { c.limits = ''; })))); assert.equal(bad.status, 1); assert.match(bad.stdout, /limits is empty\. Say what you could not confirm/);
  assert.equal(JSON.parse(tool('check', EXAMPLE, '--json').stdout).ok, true);
});

test('every fact has a source', () => {
  for (const v of ['', 'a friend told me', 'ftp://x.test', 'javascript:alert(1)']) {
    fails(c => { c.works[0].source = v; }, /works\[1\]\.source/, v); fails(c => { c.processNotes[0].source = v; }, /processNotes\[1\]\.source/, v); fails(c => { c.collaborators[0].source = v; }, /collaborators\[1\]\.source/, v);
  }
  passes(c => { c.collaborators = []; c.activeSince = { year: null, source: null }; });
  fails(c => { c.activeSince.source = null; }, /year and its source together/); fails(c => { c.activeSince.year = null; }, /year and its source together/);
  fails(c => { c.activeSince.source = 'their blog'; }, /activeSince\.source is not a full web address/);
  fails(c => { c.officialLinks = []; }, /officialLinks is empty/); fails(c => { c.works = []; }, /works is empty/);
});

test('pronouns are what the person states, or null', () => {
  passes(c => { c.pronouns = null; c.processNotes.pop(); });
  passes(c => { c.processNotes[2].claim = 'Nennt die eigenen Pronomen auf der FAQ-Seite.'; });
  fails(c => { c.processNotes.pop(); }, /no processNotes item says where the person states them/);
  fails(c => { c.pronouns = ' '; }, /pronouns are set/);
});

test('an emerging creator is recorded for how they work', () => {
  passes(c => { c.stage = 'emerging'; });
  passes(c => { c.pronouns = null; c.processNotes = []; }, 'established may have none');
  fails(c => { c.stage = 'emerging'; c.pronouns = null; c.processNotes = []; }, /stage is emerging, but processNotes is empty/);
  fails(c => { c.stage = 'rising star'; }, /Use established or emerging/);
});

test('contact data is refused, and look-alikes are not', () => {
  for (const v of ['Write to nicky@example.com', 'me.too+x@mail.example.co.uk']) fails(c => { c.limits = v; }, /limits holds an e-mail address/, v);
  fails(c => { c.processNotes[0].quote = 'mail me: a@b.de'; }, /quote holds an e-mail address/);
  for (const v of ['Call +49 30 1234567', '0049 (30) 123 45 67', '+1-202-555-0143']) fails(c => { c.openMaterial = v; }, /openMaterial holds a phone number/, v);
  passes(c => { c.handle = '@ncase@mastodon.example'; c.limits = 'Read 2026-12-26 to 2026-12-27. Version 1.0.0. 12 + 30 works. See @someone.'; });
  for (const k of ['email', 'eMail', 'phone', 'homeAddress', 'address', 'birthday', 'age', 'contact']) fails(c => { c[k] = 'x'; }, new RegExp(`${k} is private or contact data`), k);
});

test('counts and scores of people are refused', () => {
  for (const v of ['Has 12,000 followers', '1.2M subscribers', '3,4 Mio. Aufrufe', '900 YouTube subscribers', 'Followers: 5000', '45 tsd. Abonnenten', '10k+ views']) fails(c => { c.oneLine = v; }, /count of followers, views or likes/, v);
  passes(c => { c.oneLine = 'Has a small audience and views trust as a game with 5 players.'; }); passes(c => { c.processNotes[0].quote = 'My first film got 12 views'; }, 'their own words may say it');
  for (const k of ['score', 'rank', 'qualityScore', 'tier']) fails(c => { c[k] = 5; }, new RegExp(`${k} would score a person`), k);
  for (const k of ['followers', 'view_count', 'subscriberCount', 'likes']) fails(c => { c[k] = 5; }, new RegExp(`${k} is a count`), k);
  for (const k of ['language', 'image', 'interview', 'homepage']) { fails(c => { c[k] = 5; }, new RegExp(`${k} is not a field`), k); }
});

test('quotes are short, dates are real, one line is one sentence', () => {
  passes(c => { c.processNotes[0].quote = words(25); }); fails(c => { c.processNotes[0].quote = words(26); }, /quotes 26 words/); fails(c => { c.processNotes[0].quote = ''; }, /quote is empty/);
  passes(c => { c.processNotes[0].claim = `Says the page: "${words(25)}"`; }); fails(c => { c.processNotes[0].claim = `Says the page: "${words(26)}"`; }, /processNotes\[1\]\.claim quotes 26 words/);
  fails(c => { c.openMaterial = `The page says "${words(26)}"`; }, /openMaterial quotes 26 words/);
  for (const d of ['2017', '2017-09', '2017-09-20', null]) passes(c => { c.processNotes[0].sourceDate = d; }, d); for (const d of ['2017-13', '2017-02-30', 'last year', '']) fails(c => { c.processNotes[0].sourceDate = d; }, /sourceDate is/, d);
  passes(c => { c.corrections = [{ date: '2026-12-27', was: '2013', now: '2014' }]; }); fails(c => { c.corrections = [{ date: '2026-02-30', was: 'a', now: 'b' }]; }, /corrections\[1\]\.date/); fails(c => { c.corrections = [{ date: '2026-12-27', was: '', now: 'b' }]; }, /was is empty/);
  fails(c => { c.oneLine = 'Makes games. Everyone loves them.'; }, /oneLine is more than one sentence/);
  for (const y of [-1, 20140]) fails(c => { c.works[0].year = y; }, /works\[1\]\.year is/, String(y));
  passes(c => { c.processNotes[0].readHow = 'search extract'; }); fails(c => { c.processNotes[0].readHow = 'memory'; }, /search extract/);
  assert.match(check(edit(c => { for (const n of c.processNotes) n.readHow = 'search extract'; })).notes.join(), /Open at least one page/);
});

test('a list: each record is checked, one person once, and nobody emerging is pointed out', () => {
  const list = n => Array.from({ length: n }, (_, i) => edit(c => { c.slug = `person-${i}`; }));
  assert.deepEqual(check(list(3)), { problems: [], notes: [] }); assert.match(check(list(4)).notes.join(), /nobody on this list is emerging/);
  assert.match(check([edit(c => { for (const n of c.processNotes) n.readHow = 'search extract'; })]).notes.join(), /creator 1: every process note/, 'notes inside a list are kept');
  assert.deepEqual(check([...list(3), edit(c => { c.stage = 'emerging'; })]).notes, []);
  assert.match(check([good(), good()]).problems.join(), /slug "nicky-case" is used twice/); assert.match(check([good(), edit(c => { c.slug = 'b'; c.name = ''; })]).problems.join(), /creator 2: name is empty/); assert.match(check([]).problems.join(), /list is empty/);
});

test('every field is needed; wrong types, prototype keys and long text get a sentence', () => {
  for (const k of Object.keys(good())) { fails(c => { delete c[k]; }, new RegExp(`^${k} is missing\\.`, 'm'), k); for (const v of [7, {}, [null], [[]], { constructor: 1 }]) fails(c => { c[k] = v; }, /./, `${k} ${JSON.stringify(v)}`); }
  for (const v of [null, 5, 'x', true, [null], [[]]]) assert.equal(tool('check', file('type.json', JSON.stringify(v))).status, 1, JSON.stringify(v));
  assert.match(check(JSON.parse(JSON.stringify(good()).replace('{', '{"__proto__":{"x":1},'))).problems.join(), /__proto__ is not a field/);
  fails(c => { c.limits = '1.'.repeat(1e6); }, /the most is 2000/); passes(c => { c.limits = '1.'.repeat(1000); }); passes(c => { c.name = 'Zoë 進化 🌱'; });
  fails(c => { c.name = '\u200b '; }, /name is empty/);
  passes(c => { c.disciplines = Array(20).fill('games'); }); fails(c => { c.disciplines = Array(21).fill('games'); }, /disciplines has 21 entries; the most is 20/);
});

test('files that cannot be read give code 2 and a plain sentence', () => {
  for (const [n, d] of [['no.json', 'hello'], ['cut.json', '{"slug":'], ['empty.json', ''], ['bin.json', Buffer.from([0xff, 0xfe, 0, 1])], ['big.json', ' '.repeat(5e6 + 1)]]) {
    const r = tool('check', file(n, d)); assert.equal(r.status, 2, n); assert.ok(r.stderr.length > 20, n); assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/, n);
  }
  for (const a of [['check', path.join(tmp, 'none.json')], ['check', tmp], [], ['check'], ['nope', EXAMPLE], ['check', EXAMPLE, '--bogus']]) assert.equal(tool(...a).status, 2, a.join(' '));
});
