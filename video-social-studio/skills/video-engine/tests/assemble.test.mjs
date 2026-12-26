// node --test video-social-studio/skills/video-engine/tests/assemble.test.mjs   (needs ffmpeg)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFootage, makeEdit, COLOURS } from './make-footage.mjs';

const VID = path.join(path.dirname(fileURLToPath(import.meta.url)), '../scripts/vid.mjs');
const dir = process.env.VSS_KEEP ? (fs.mkdirSync(process.env.VSS_KEEP, { recursive: true }), process.env.VSS_KEEP) : fs.mkdtempSync(path.join(os.tmpdir(), "vid test's ä, [1] "));
const temp = path.join(dir, 'temp'); fs.mkdirSync(temp, { recursive: true });
test.after(() => process.env.VSS_KEEP || fs.rmSync(dir, { recursive: true, force: true }));
const records = makeFootage(path.join(dir, 'footage')); const clone = o => structuredClone(o);
const env = { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp };
let n = 0;
function go(edit, footage = records, extra = [], out = path.join(dir, `out ${++n}.mp4`)) {
  const e = path.join(dir, 'edit.json'), f = path.join(dir, 'footage.json');
  fs.writeFileSync(e, typeof edit === 'string' ? edit : JSON.stringify(edit)); fs.writeFileSync(f, typeof footage === 'string' ? footage : JSON.stringify(footage));
  return { ...spawnSync(process.execPath, [VID, 'assemble', e, '--footage', f, '--out', out, ...extra], { encoding: 'utf8', env }), out };
}
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ff = (args, o = {}) => spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { maxBuffer: 1 << 28, ...o });
const pixel = (f, t, x, y) => [...ff(['-ss', String(t), '-i', f, '-frames:v', '1', '-vf', `crop=8:8:${x}:${y},scale=1:1:flags=area,format=rgb24`, '-f', 'rawvideo', '-']).stdout];
const near = (a, b, d = 14) => a.every((v, i) => Math.abs(v - b[i]) <= d);
const left = () => [...fs.readdirSync(temp), ...fs.readdirSync(dir).filter(f => /\.part|out .*\.(mp4|otio|json)/.test(f))];
let first;

test('finish test: seven shots become one vertical video of the listed length, twice the same', { timeout: 600000 }, () => {
  const before = Object.keys(COLOURS).map(f => hash(path.join(dir, 'footage', f)));
  const a = go(makeEdit(records)); assert.equal(a.status, 0, a.stderr); first = a.out;
  const b = go(makeEdit(records)); assert.equal(b.status, 0, b.stderr);
  const md5 = f => ff(['-i', f, '-f', 'framemd5', '-'], { encoding: 'utf8' }).stdout;
  assert.ok(md5(a.out).length > 10000); assert.equal(md5(a.out), md5(b.out), 'framemd5 is the same'); assert.equal(hash(a.out), hash(b.out), 'the file is the same');
  const s = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', a.out], { encoding: 'utf8' }).stdout);
  const listed = 4 + 3.75 + 3.5 + 4 + 3 + 3.7 + 4;
  assert.ok(Math.abs(s.format.duration - listed) <= 0.2, `${s.format.duration} against ${listed}`); assert.ok(listed >= 20 && listed <= 45);
  assert.deepEqual([s.streams[0].width, s.streams[0].height], [1080, 1920]); assert.equal(s.streams[1].codec_type, 'audio');
  assert.deepEqual(Object.keys(COLOURS).map(f => hash(path.join(dir, 'footage', f))), before, 'originals untouched');
  assert.deepEqual(fs.readdirSync(temp), [], 'no temp files left');
});

test('every shot shows the right picture, upright, and the report says so', () => {
  const report = JSON.parse(fs.readFileSync(first.replace('.mp4', '.report.json'), 'utf8'));
  assert.equal(report.video_sha256, hash(first)); assert.equal(report.shots.length, 7); assert.equal(report.silent, true); assert.deepEqual(report.channels_with_consent, ['instagram', 'youtube']);
  for (const s of report.shots) {
    const name = path.basename(s.file);
    for (const t of [s.start_s + 0.05, (s.start_s + s.end_s) / 2, s.end_s - 0.05]) assert.ok(near(pixel(first, t, 980, 1600), COLOURS[name]), `shot ${s.shot} at ${t}: ${pixel(first, t, 980, 1600)} is not ${COLOURS[name]}`);
  }
  for (const s of [4, 5].map(i => report.shots[i - 1])) assert.ok(near(pixel(first, s.start_s + 1, 500, 40), [255, 255, 255], 20), `shot ${s.shot} is not upright`);
  assert.ok(near(pixel(first, 26 - 1, 1000, 1890), COLOURS['gedreht.jpg']), 'the turned photo has its bar at the top, not the side');
});

test('sound: silence without audio, platform loudness with it, and a licence is needed', () => {
  const level = f => ff(['-i', f, '-map', '0:a', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8', }).stderr;
  const loud = f => Number(spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-map', '0:a', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)[1]);
  assert.equal(level(first), ''); assert.ok(loud(first) <= -69);
  ff(['-y', '-f', 'lavfi', '-i', 'anoisesrc=d=40:c=pink:a=0.05:seed=3', path.join(dir, 'musik.wav')]);
  const e = makeEdit(records); e.shots = e.shots.slice(0, 3); e.cta = null; e.audio = { file: 'musik.wav', licence: 'eigene Aufnahme' };
  const r = go(e); assert.equal(r.status, 0, r.stderr); assert.ok(Math.abs(loud(r.out) + 14) <= 1.5, `${loud(r.out)} LUFS`);
  e.audio.licence = ''; refuse(e, records, /licence/);
});

test('the edit list has every shot with its original and its points', () => {
  const t = JSON.parse(fs.readFileSync(first.replace('.mp4', '.otio'), 'utf8')); const c = t.tracks.children[0].children;
  assert.equal(t.OTIO_SCHEMA, 'Timeline.1'); assert.equal(c.length, 7);
  assert.deepEqual([c[1].source_range.start_time.value, c[1].source_range.duration.value], [45, 113]);
  assert.ok(fs.existsSync(fileURLToPath(c[0].media_references.DEFAULT_MEDIA.target_url))); assert.match(c[2].markers[0].name, /Illustration/);
  assert.equal(c.reduce((s, x) => s + x.source_range.duration.value, 0), JSON.parse(fs.readFileSync(first.replace('.mp4', '.report.json'), 'utf8')).frames);
});

function refuse(edit, footage, why, extra) {
  const before = left(); const r = go(edit, footage, extra);
  assert.notEqual(r.status, 0, 'should refuse'); assert.match(r.stderr, why); assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/); assert.deepEqual(left(), before, 'nothing is left behind');
}
const change = (name, f) => { const r = clone(records); f(r.find(x => x.description === name)); return r; };
const edited = f => { const e = makeEdit(records); f(e); return e; };

test('refuses a file whose hash differs', () => {
  const p = path.join(dir, 'footage/hoch.png'); const old = fs.readFileSync(p); fs.appendFileSync(p, 'x');
  try { refuse(makeEdit(records), records, /shot 3.*hash differs/); } finally { fs.writeFileSync(p, old); }
});
for (const [status, why] of [['unknown', /consent is missing/], ['refused', /consent was refused/], ['withdrawn', /consent was withdrawn/], [undefined, /consent is missing/]]) test(`refuses when consent is ${status}`, () => refuse(makeEdit(records), change('hoch.png', r => { r.consent.status = status; }), why));
test('refuses without a consent record, without a channel, and on another channel', () => {
  refuse(makeEdit(records), records.filter(r => r.description !== 'hoch.png'), /not in the footage register/);
  refuse(makeEdit(records), change('hoch.png', r => { delete r.consent; }), /consent is missing/);
  refuse(makeEdit(records), change('hoch.png', r => { r.consent.channels = []; }), /names no channel/);
  refuse(makeEdit(records), records, /does not cover tiktok/, ['--channel', 'tiktok']);
  refuse(makeEdit(records), change('hoch.png', r => { r.consent.channels = ['tiktok']; }), /no single channel/);
  const twice = [...clone(records), { ...clone(records[4]), consent: { status: 'withdrawn' } }]; refuse(makeEdit(records), twice, /withdrawn/);
});
for (const k of ['people', 'plates', 'address']) for (const v of ['yes', 'unknown', undefined]) test(`refuses when ${k} is ${v} and nobody checked`, () => {
  refuse(makeEdit(records), change('quadrat.jpg', r => { r[k] = v; }), /no named person has checked/);
  refuse(makeEdit(records), change('quadrat.jpg', r => { r[k] = v; r.checked_by = ' '; }), /no named person has checked/);
  assert.equal(go(makeEdit(records), change('quadrat.jpg', r => { r[k] = v; r.checked_by = 'M. Muster'; }), ['--dry-run']).status, 0);
});
test('refuses a claim without a source', () => { for (const s of [undefined, null, '', ' ', 'unknown']) refuse(edited(e => { e.claims[0].source = s; }), records, /has no source/); });

test('refuses broken lists in plain words', () => {
  for (const [e, why] of [['', /is empty/], ['{"schema":', /JSON/], ['[]', /edit\.v1/], [{ schema: 'edit.v1', aspect: '9:16', shots: [] }, /no shots/], [edited(x => { x.aspect = '3:7'; }), /aspect/], [edited(x => { x.shots[1].out_s = 99; }), /ends at/], [edited(x => { x.shots[1].out_s = 1; }), /in_s and out_s/],
    [edited(x => { x.shots[0].hold_s = '4'; }), /hold_s/], [edited(x => { x.shots[0].file = 'footage/none.jpg'; }), /can't find/], [edited(x => { x.shots[0].motion = 'spin'; }), /motion/], [edited(x => { x.shots[0].title = 'Dach 🏠'; }), /no sign for 🏠/], [edited(x => { x.shots[0].title = 'Donaudampfschifffahrtsgesellschaftskapitän '.repeat(3); }), /too long/],
    [edited(x => { x.shots[2].label = 'Eine viel zu lange Kennzeichnung für die Ecke'; }), /too long for a corner/], [edited(x => { x.shots[0] = null; }), /shot 1/]]) refuse(e, records, why);
  refuse(makeEdit(records), '5', /register/); refuse(makeEdit(records), '[null]', /not in the footage register/);
  fs.writeFileSync(path.join(dir, 'footage/text.jpg'), 'not a picture'); const h = hash(path.join(dir, 'footage/text.jpg'));
  refuse(edited(x => { Object.assign(x.shots[0], { file: 'footage/text.jpg', sha256: h }); }), [...records, { ...clone(records[3]), sha256: h }], /could not read|has no picture/);
});

test('never replaces a file unasked, dry run writes nothing, Windows separators work', () => {
  const was = hash(first); const r = go(makeEdit(records), records, [], first); assert.notEqual(r.status, 0); assert.match(r.stderr, /already exists/); assert.equal(hash(first), was);
  const before = left(); const d = go(edited(e => { e.shots.forEach(s => { s.file = s.file.replace('/', '\\'); }); }), records, ['--dry-run']);
  assert.equal(d.status, 0, d.stderr); assert.match(d.stderr, /\$ ffmpeg/); assert.deepEqual(left(), before);
});

test('text is data: braces and filter signs are shown, not run', { timeout: 120000 }, () => {
  const e = edited(x => { x.shots = x.shots.slice(0, 1); x.cta = null; x.shots[0].hold_s = 1; x.shots[0].caption = "{\\an8}".replace('\\', '/') + " 100%: 'a', [b]; c=d"; });
  const r = go(e); assert.equal(r.status, 0, r.stderr);
});

// Found by a hostile tester; each of these once went through.
const add = (name, over = {}) => ({ ...clone(records[3]), sha256: hash(path.join(dir, 'footage', name)), description: name, ...over });
const shot = (name, o) => ({ sha256: hash(path.join(dir, 'footage', name)), file: `footage/${name}`, motion: 'none', ...o });
const small = (...shots) => ({ schema: 'edit.v1', id: 's', client: 'Musterbetrieb', language: 'de', aspect: '9:16', shots, claims: [], cta: null, audio: null });

test('hostile: --overwrite replaces only its own earlier result', { timeout: 120000 }, () => {
  const own = path.join(dir, 'own.mp4'); const e = small(shot('hoch.png', { hold_s: 0.5 }));
  assert.equal(go(e, records, [], own).status, 0); assert.equal(go(e, records, ['--overwrite'], own).status, 0);
  const clip = path.join(dir, 'footage/clip_hoch.mp4'), was = hash(clip); refuse2(e, clip); assert.equal(hash(clip), was, 'a clip outside the list is safe too');
  for (const f of ['side.report.json', 'side2.otio']) { fs.writeFileSync(path.join(dir, f), '[]'); refuse2(e, path.join(dir, f.replace(/\.report\.json|\.otio/, '.mp4'))); assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), '[]'); }
  fs.mkdirSync(path.join(dir, 'folder.otio')); refuse2(e, path.join(dir, 'folder.mp4')); assert.ok(!fs.existsSync(path.join(dir, 'folder.report.json')));
  const again = [...records, { ...clone(records[1]), sha256: hash(own) }]; const h = hash(own);
  const r = go(small({ sha256: h, file: 'own.mp4', in_s: 0, out_s: 0.5 }), again, ['--overwrite'], own); assert.match(r.stderr, /never overwritten/); assert.equal(hash(own), h);
  function refuse2(edit, out) { const r2 = go(edit, records, ['--overwrite'], out); assert.notEqual(r2.status, 0); assert.match(r2.stderr, /not made by this command/); }
});
test('hostile: a mistyped channel stops the run, and empty channels are not a common channel', () => {
  for (const x of [['--channel=tiktok'], ['--channel'], ['--channel', '']]) refuse(makeEdit(records), records, /option|needs a value/, x);
  const r = clone(records); r[3].consent.channels = ['instagram', null, '']; r[0].consent.channels = ['youtube', null, '']; refuse(makeEdit(records), r, /no single channel/);
});
test('hostile: words for nobody and nothing are no name and no source', () => {
  for (const w of ['unknown', 'Unbekannt', 'nobody', 'niemand', '-', '?', 'n/a', 'k. A.', '.', '\u200b', 'none']) {
    refuse(makeEdit(records), change('quadrat.jpg', r => { r.people = 'yes'; r.checked_by = w; }), /no named person/, ['--dry-run']); refuse(edited(e => { e.claims[0].source = w; }), records, /has no source/, ['--dry-run']);
  }
  refuse(edited(e => { e.aspect = 'constructor'; }), records, /aspect/); refuse(edited(e => { e.language = 'de-1'; }), records, /language/);
  refuse(edited(e => { e.audio = { file: 'footage/clip quer.mp4', licence: 'own' }; e.shots = e.shots.slice(2, 3); }), change('clip quer.mp4', r => { r.consent.status = 'withdrawn'; }), /the audio .*withdrawn/);
});
test('hostile: clips open on the frame that is on screen at in_s, in every format', { timeout: 180000 }, () => {
  // Brightness counts the frames: frame n of the original has grey 16 + 3n.
  const grey = (f, frame) => pixel(f, Math.max(0, frame / 30 - 0.005), 980, 1600)[0];
  const make = (name, rate, count, x = []) => ff(['-y', '-f', 'lavfi', '-i', `color=black:s=540x960:r=${rate}:d=${count / rate},format=gray,geq=lum='16+${rate > 5 ? 3 : 20}*N'`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '4', ...x, path.join(dir, 'footage', name)]);
  make('a.mp4', 30, 75); make('b.ts', 30, 75, ['-g', '250']); make('c.mts', 30, 75, ['-g', '15', '-f', 'mpegts']); make('slow.mp4', 1, 5);
  const names = ['a.mp4', 'b.ts', 'c.mts']; const reg = [...names, 'slow.mp4'].map(x => add(x, { media: 'video' }));
  const r = go(small(...names.map(x => shot(x, { in_s: 1.5, out_s: 2.1 })), shot('slow.mp4', { in_s: 3.5, out_s: 5 })), reg); assert.equal(r.status, 0, r.stderr);
  const want = grey(path.join(dir, 'footage/a.mp4'), 45), end = grey(path.join(dir, 'footage/a.mp4'), 62);
  names.forEach((x, i) => { assert.ok(Math.abs(grey(r.out, i * 18) - want) <= 3, `${x} opens on ${grey(r.out, i * 18)}, not ${want}`); assert.ok(Math.abs(grey(r.out, i * 18 + 17) - end) <= 3, `${x} ends on ${grey(r.out, i * 18 + 17)}, not ${end}`); });
  const slow = n => pixel(path.join(dir, 'footage/slow.mp4'), n, 200, 800)[0]; assert.ok(Math.abs(grey(r.out, 54) - slow(3)) <= 4); assert.ok(Math.abs(grey(r.out, 54 + 20) - slow(4)) <= 4);
});
test('hostile: turned PNG, clear PNG, % in a name, and no text past a cut', { timeout: 120000 }, () => {
  const p = x => path.join(dir, 'footage', x); const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  ff(['-y', '-f', 'lavfi', '-i', 'color=0x3060a0:s=540x960,drawbox=0:ih-100:iw:100:white:fill', '-frames:v', '1', p('kopf.png')]);
  const png = fs.readFileSync(p('kopf.png')), body = Buffer.concat([Buffer.from('eXIf'), Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 3, 0, 0, 0, 0, 0, 0])]);
  const len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(body.length - 4); sum.writeUInt32BE(crc(body)); fs.writeFileSync(p('kopf.png'), Buffer.concat([png.subarray(0, 33), len, body, sum, png.subarray(33)]));
  ff(['-y', '-f', 'lavfi', '-i', 'color=0xff00ff@0:s=540x960,format=rgba', '-frames:v', '1', p('klar.png')]); fs.copyFileSync(p('quadrat.jpg'), p('foto%03d.jpg'));
  const reg = ['kopf.png', 'klar.png', 'foto%03d.jpg'].map(x => add(x));
  const r = go(small(shot('kopf.png', { hold_s: 0.75, label: 'Illustration', title: 'Dach' }), shot('foto%03d.jpg', { hold_s: 0.75 }), shot('klar.png', { hold_s: 0.75 })), reg); assert.equal(r.status, 0, r.stderr);
  assert.ok(near(pixel(r.out, 0.7, 980, 1890), [0x30, 0x60, 0xa0]), 'the turned PNG stands upright'); assert.ok(near(pixel(r.out, 2, 500, 900), [255, 255, 255], 6), 'clear parts are white');
  assert.ok(near(pixel(r.out, 23 / 30 - 0.005, 885, 285), COLOURS['quadrat.jpg']), 'the label ends with its shot');
});

test('review: consent withdrawn or a list changed while the video is made means no video', { timeout: 120000 }, async () => {
  for (const which of ['footage', 'edit']) {
    const e = path.join(dir, `late-${which}-edit.json`), f = path.join(dir, `late-${which}-footage.json`), out = path.join(dir, `late-${which}.mp4`); const reg = clone(records), list = small(shot('hoch.png', { hold_s: 1, caption: 'Vorher' }));
    fs.writeFileSync(e, JSON.stringify(list)); fs.writeFileSync(f, JSON.stringify(reg));
    const p = spawn(process.execPath, [VID, 'assemble', e, '--footage', f, '--out', out], { env }); let err = '', changed = false;
    p.stderr.on('data', d => {
      err += d; if (changed || !err.includes('$ ffmpeg')) return; changed = true; // rendering has begun
      if (which === 'edit') { list.shots[0].caption = 'Nachher'; fs.writeFileSync(e, JSON.stringify(list)); } else { reg.forEach(r => { r.consent.status = 'withdrawn'; }); fs.writeFileSync(f, JSON.stringify(reg)); }
    });
    const code = await new Promise(r => p.on('close', r)); assert.ok(changed); assert.notEqual(code, 0, which); assert.match(err, /changed while the video was being made/);
    assert.deepEqual(fs.readdirSync(dir).filter(x => x.startsWith(`late-${which}.`)), []);
  }
});

test('the next run clears folders of dead runs, keeps those of living ones and does not fail on foreign ones', () => {
  const dead = path.join(temp, `vid-assemble-${spawnSync(process.execPath, ['-e', '']).pid}-x`), alive = path.join(temp, `vid-assemble-${process.pid}-x`); fs.mkdirSync(path.join(dead, 'a'), { recursive: true }); fs.mkdirSync(alive);
  try {
    assert.equal(go(makeEdit(records), records, ['--dry-run']).status, 0); assert.ok(!fs.existsSync(dead)); assert.ok(fs.existsSync(alive));
    if (process.platform === 'win32' || process.getuid() === 0) return; // root may delete anything
    fs.mkdirSync(path.join(dead, 'a'), { recursive: true }); fs.chmodSync(dead, 0o555);
    try { assert.equal(go(makeEdit(records), records, ['--dry-run']).status, 0); } finally { fs.chmodSync(dead, 0o755); }
  } finally { for (const d of [dead, alive]) fs.rmSync(d, { recursive: true, force: true }); }
});

test('a stopped run leaves nothing', { timeout: 120000 }, async () => {
  const before = left(); const out = path.join(dir, 'out stop.mp4'); go(makeEdit(records), records, ['--dry-run']);
  const p = spawn(process.execPath, [VID, 'assemble', path.join(dir, 'edit.json'), '--footage', path.join(dir, 'footage.json'), '--out', out], { env, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 2500)); p.kill('SIGTERM'); await new Promise(r => p.on('exit', r));
  if (process.platform === 'win32') go(makeEdit(records), records, ['--dry-run']); // the next run clears what a killed one left
  assert.deepEqual(left(), before);
});
