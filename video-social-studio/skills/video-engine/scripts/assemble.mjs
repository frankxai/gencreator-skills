// assemble.mjs: builds one finished video from a shot list (edit.v1) and the footage register
// (footage.v1). Called by vid.mjs, which passes in its own runner so every ffmpeg line is shown.
// Rules, layout and report format: ../references/assemble.md
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadFont, balance, fit, assFile, INK, PAPER } from './type.mjs';

const FPS = 30;
const FRAMES = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };
const MOTIONS = ['none', 'push', 'pan'];
const PEOPLE = { people: 'people', plates: 'number plates', address: 'an address' };
const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/fonts');
const isText = v => typeof v === 'string' && v.trim() !== '';
const clean = v => (isText(v) ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : null);
// A name or a source, not a word that stands for having none.
const NOTHING = new Set(['unknown', 'unbekannt', 'nobody', 'noone', 'niemand', 'none', 'kein', 'keine', 'keiner', 'null', 'nil', 'na', 'ka', 'nichtbekannt', 'notknown', 'undefined', 'todo', 'tbd', 'open', 'offen', 'yes', 'no', 'ja', 'nein', 'true', 'false']);
const names = v => { if (typeof v !== 'string') return false; const k = v.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); return k.length >= 2 && !NOTHING.has(k); };
const channelsOf = r => (Array.isArray(r.consent?.channels) ? r.consent.channels.filter(isText).map(c => c.trim()) : []);
const num = v => typeof v === 'number' && Number.isFinite(v);
const even = n => Math.round(n / 2) * 2;

export function sha256(file) {
  const h = crypto.createHash('sha256'), fd = fs.openSync(file, 'r'), buf = Buffer.alloc(1 << 20);
  try { for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest('hex');
}

// Phones store photos sideways plus a note saying how to turn them. ffmpeg versions differ in
// whether they obey it, so it is read here and applied openly. JPEG, PNG, WebP and TIFF.
export function orientation(file) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size;
  const read = (at, n) => { const b = Buffer.alloc(Math.max(0, Math.min(n, size - at))); fs.readSync(fd, b, 0, b.length, at); return b; };
  const tiff = at => {
    const h = read(at, 8); if (h.length < 8) return 1; const le = h[0] === 0x49;
    const u16 = (b, p) => (le ? b.readUInt16LE(p) : b.readUInt16BE(p)), u32 = (b, p) => (le ? b.readUInt32LE(p) : b.readUInt32BE(p));
    const ifd = at + u32(h, 4), c = read(ifd, 2); if (c.length < 2) return 1;
    const e = read(ifd + 2, u16(c, 0) * 12);
    for (let o = 0; o + 12 <= e.length; o += 12) if (u16(e, o) === 0x112) { const v = u16(e, o + 8); return v >= 1 && v <= 8 ? v : 1; }
    return 1;
  };
  try {
    const h = read(0, 12), name = h.toString('latin1');
    if (h.length < 12) return 1;
    if (/^(II\*\0|MM\0\*)/.test(name)) return tiff(0);
    if (name.startsWith('\x89PNG')) { for (let o = 8, c; (c = read(o, 8)).length === 8; o += 12 + c.readUInt32BE(0)) if (c.toString('latin1', 4) === 'eXIf') return tiff(o + 8); return 1; }
    if (name.startsWith('RIFF') && name.endsWith('WEBP')) { for (let o = 12, c; (c = read(o, 14)).length >= 8; o += 8 + c.readUInt32LE(4) + (c.readUInt32LE(4) % 2)) if (c.toString('latin1', 0, 4) === 'EXIF') return tiff(o + 8 + (c.toString('latin1', 8, 12) === 'Exif' ? 6 : 0)); return 1; }
    if (h.readUInt16BE(0) !== 0xffd8) return 1;
    for (let o = 2, c; (c = read(o, 10)).length === 10 && c[0] === 0xff;) {
      if (c[1] === 0xff) { o++; continue; } // fill bytes are allowed before a marker
      if (c[1] === 0xda || c[1] === 0xd9) break;
      if (c[1] === 0xe1 && c.toString('latin1', 4, 8) === 'Exif') return tiff(o + 10);
      o += 2 + c.readUInt16BE(2);
    }
    return 1;
  } finally { fs.closeSync(fd); }
}
const TURN = { 1: '', 2: 'hflip,', 3: 'hflip,vflip,', 4: 'vflip,', 5: 'transpose=0,', 6: 'transpose=1,', 7: 'transpose=3,', 8: 'transpose=2,' };

// Also notes the hash of exactly the bytes that were read, for the report and the last check.
function readJson(file, what, die, read) {
  let text; try { const bytes = fs.readFileSync(file); read.set(file, crypto.createHash('sha256').update(bytes).digest('hex')); text = bytes.toString('utf8').replace(/^\uFEFF/, ''); } catch (e) { die(e.code === 'ENOENT' ? `can't find the ${what} ${file}. Check the name and folder.` : `can't read the ${what} ${file}: ${e.message}`); }
  if (!text.trim()) die(`the ${what} ${file} is empty.`);
  try { return JSON.parse(text); } catch { /* maybe one record per line */ }
  try { return text.split('\n').filter(l => l.trim()).map(l => JSON.parse(l)); } catch { return die(`the ${what} ${file} is not complete JSON.`); }
}

function findFile(base, file) {
  for (const f of [file, file.replace(/\\/g, '/')]) { const p = path.resolve(base, f); if (fs.existsSync(p) && fs.statSync(p).isFile()) return p; }
  return null;
}

// Everything that must be true before a frame is made. Returns every problem at once.
export function checkConsent(records, channel) {
  const p = [];
  for (const r of records) {
    const c = r.consent || {}, channels = channelsOf(r);
    if (c.status === 'refused') p.push('consent was refused');
    else if (c.status === 'withdrawn') p.push('consent was withdrawn');
    else if (c.status !== 'granted') p.push('consent is missing (status is not "granted")');
    else if (!channels.length) p.push('consent names no channel, so it can be shown nowhere');
    else if (channel && !channels.includes(channel)) p.push(`consent does not cover ${channel} (only ${channels.join(', ')})`);
    const open = Object.keys(PEOPLE).filter(k => r[k] !== 'no');
    if (open.length && !names(r.checked_by)) p.push(`${open.map(k => `${PEOPLE[k]}: ${r[k] === 'yes' ? 'yes' : 'unknown'}`).join(', ')}, and no named person has checked it (checked_by)`);
  }
  return [...new Set(p)];
}

function safeBox(aspect, W, H) {
  // 9:16 is the shared safe box of platform-specs section 4. The others keep an even margin.
  if (aspect === '9:16') return { x: 65, y: 270, r: 900, b: 1250 };
  const m = Math.round(Math.min(W, H) * 0.07); return { x: m, y: m, r: W - m, b: H - m };
}

// Places title, caption and label of one shot. Returns items for the ASS file, or a problem.
function layout(shot, box, fonts, accent, warn) {
  const items = [], problems = []; const width = box.r - box.x; const { start, end } = shot; const fade = shot.first ? 0 : 180;
  let y = box.y;
  const add = (o, f = fade) => items.push({ start, end, fade: f, ...o });
  if (shot.label) {
    const px = 26, w = fonts.bold.width(shot.label, px, 0.5) + 28;
    if (w > width * 0.6) problems.push(`the label "${shot.label}" is too long for a corner`);
    add({ kind: 'box', x: box.r - w, y, w, h: 44, r: 8, color: INK, alpha: '30' }, 0);
    add({ kind: 'text', x: box.r - w + 14, y: y + 22 - fonts.bold.size(px) / 2, px, font: fonts.bold, text: shot.label, color: PAPER, spacing: 0.5 }, 0);
  }
  if (shot.label && (shot.title || shot.kicker)) y += 70;
  if (shot.title) {
    if (shot.kicker) {
      const text = shot.kicker, px = 30;
      if (fonts.bold.width(text, px, 3) > width) problems.push(`the kicker "${shot.kicker}" does not fit on one line`);
      add({ kind: 'text', x: box.x, y, px, font: fonts.bold, text, color: accent, spacing: 3 }); y += 54;
    } else { add({ kind: 'box', x: box.x, y: y + 6, w: 72, h: 8, r: 4, color: accent }); y += 36; }
    const f = fit(fonts.title, shot.title, shot.cta ? [84, 76, 68, 60] : [112, 100, 88, 76, 66], width, 3);
    if (!f) problems.push(`the title "${shot.title}" is too long. Three short lines are the limit`);
    else {
      const step = f.px * 1.02, lead = fonts.title.ascent(f.px) - f.px * 0.76; // capitals start at y
      f.lines.forEach((text, i) => add({ kind: 'text', x: box.x - fonts.title.bearing(text, f.px), y: y + i * step - lead, px: f.px, font: fonts.title, text, color: PAPER }));
      y += f.lines.length * step + f.px * 0.12;
    }
    if (shot.link) {
      const px = 38, w = fonts.bold.width(shot.link, px) + 56; y += 14;
      if (w > width) problems.push(`the link "${shot.link}" does not fit on one line. Use a shorter address`);
      add({ kind: 'box', x: box.x, y, w, h: 84, r: 42, color: accent });
      add({ kind: 'text', x: box.x + 28, y: y + 42 - fonts.bold.size(px) / 2, px, font: fonts.bold, text: shot.link, color: INK }); y += 84;
    }
  }
  if (shot.caption) {
    const px = 46, pad = 30, line = 60; const lines = balance(fonts.bold, shot.caption, px, width - pad * 2 - 10);
    const cards = []; for (let i = 0; i < lines.length; i += 2) cards.push(lines.slice(i, i + 2));
    const total = cards.reduce((n, c) => n + c.join('').length, 0); let t = start;
    if (total / (end - start) > 20) warn(`shot ${shot.n}: the caption is long for ${(end - start).toFixed(1)} s; most people can't read it in time`);
    cards.forEach((c, i) => {
      const stop = i === cards.length - 1 ? end : t + (end - start) * (c.join('').length / total); const h = c.length * line + pad * 2 - 12;
      const top = box.b - h, w = Math.max(...c.map(l => fonts.bold.width(l, px))) + pad * 2 + 10; const at = { start: t, end: stop, fade: 0 };
      if (top < y + 24 && shot.title) problems.push('title and caption do not fit above each other. Shorten one');
      items.push({ ...at, kind: 'box', x: box.x, y: top, w, h, r: 14, color: INK, alpha: '14' }, { ...at, kind: 'box', x: box.x + 16, y: top + 24, w: 6, h: h - 48, r: 3, color: accent });
      c.forEach((text, k) => items.push({ ...at, kind: 'text', x: box.x + pad + 10, y: top + pad - 6 + k * line + (line - fonts.bold.size(px)) / 2, px, font: fonts.bold, text, color: PAPER }));
      t = stop;
    });
  }
  return { items, problems };
}

// A canvas a little larger than the frame, and a window that slides or closes in on it. The
// perspective filter samples between pixels, so slow moves do not shake as crop and zoompan do.
export function motionPlan(motion, w, h, W, H, blur) {
  if (motion === 'none') return { cw: W, ch: H, move: null };
  if (motion === 'push') return { cw: even(W * 1.08), ch: even(H * 1.08), move: 'push' };
  const s = Math.max(W / w, H / h), spareX = blur ? 0 : w * s - W, spareY = blur ? 0 : h * s - H;
  if (spareX >= W * 0.06) return { cw: even(W + Math.min(spareX, W * 0.3)), ch: H, move: 'x' };
  if (spareY >= H * 0.06) return { cw: W, ch: even(H + Math.min(spareY, H * 0.2)), move: 'y' };
  return { cw: even(W * 1.1), ch: even(H * 1.1), move: 'x' };
}
function moveFilter({ cw, ch, move }, W, H, frames) {
  if (!move) return '';
  const p = `min(1,on/${Math.max(1, frames - 1)})`; let x0, y0, w, h;
  if (move === 'push') { w = `(${cw}-${cw - W}*${p})`; h = `(${ch}-${ch - H}*${p})`; x0 = `((${cw}-${w})/2)`; y0 = `((${ch}-${h})/2)`; } else { w = `${W}`; h = `${H}`; x0 = move === 'x' ? `(${cw - W}*${p})` : `${(cw - W) / 2}`; y0 = move === 'y' ? `(${ch - H}*${p})` : `${(ch - H) / 2}`; }
  const [x1, y1] = [`${x0}+${w}`, `${y0}+${h}`];
  return `perspective=x0='${x0}':y0='${y0}':x1='${x1}':y1='${y0}':x2='${x0}':y2='${y1}':x3='${x1}':y3='${y1}':interpolation=cubic:eval=frame,`;
}

// OpenTimelineIO JSON: DaVinci Resolve and others open it; originals, in and out points, order.
function timeline(edit, shots, audio, frames) {
  const t = (value, rate = FPS) => ({ OTIO_SCHEMA: 'RationalTime.1', rate, value });
  const range = (a, d) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: t(a), duration: t(d) });
  const clip = (name, file, start, length, metadata, markers = []) => ({
    OTIO_SCHEMA: 'Clip.2', name, metadata, source_range: range(start, length), effects: [], markers, enabled: true, active_media_reference_key: 'DEFAULT_MEDIA',
    media_references: { DEFAULT_MEDIA: { OTIO_SCHEMA: 'ExternalReference.1', name, metadata: {}, available_range: null, available_image_bounds: null, target_url: pathToFileURL(file).href } },
  });
  const track = (name, kind, children) => ({ OTIO_SCHEMA: 'Track.1', name, kind, children, metadata: {}, source_range: null, effects: [], markers: [], enabled: true });
  const video = shots.map(s => {
    const start = s.still ? 0 : Math.round(s.in_s * FPS); const note = [s.label && `Label: ${s.label}`, s.kicker && `Kicker: ${s.kicker}`, s.title && `Title: ${s.title}`, s.link && `Link: ${s.link}`, s.caption && `Caption: ${s.caption}`].filter(Boolean).join(' | ');
    return clip(path.basename(s.path), s.path, start, s.frames, { video_social_studio: { sha256: s.sha256, motion: s.motion, still: s.still } }, note ? [{ OTIO_SCHEMA: 'Marker.2', name: note, comment: note, color: 'YELLOW', marked_range: range(start, 0), metadata: {} }] : []);
  });
  const tracks = [track('Shots', 'Video', video)];
  if (audio) tracks.push(track('Audio', 'Audio', [clip(path.basename(audio.path), audio.path, 0, Math.min(frames, Math.floor(audio.duration * FPS)), { video_social_studio: { sha256: audio.sha256, licence: audio.licence } })]));
  return { OTIO_SCHEMA: 'Timeline.1', name: clean(edit.id) || 'edit', metadata: { video_social_studio: { edit_id: edit.id ?? null } }, global_start_time: null, tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', children: tracks, metadata: {}, source_range: null, effects: [], markers: [], enabled: true } };
}

export async function assemble({ editFile, footageFile, out, channel, dry, overwrite, run, show, probe, die }) {
  const read = new Map(); const edit = readJson(editFile, 'shot list', die, read); const register = readJson(footageFile, 'footage register', die, read);
  const problems = [], warnings = []; const bad = (n, msg) => problems.push(n ? `shot ${n}: ${msg}` : msg);
  if (!edit || Array.isArray(edit) || edit.schema !== 'edit.v1') die('the shot list is not in the edit.v1 format (schema must be "edit.v1").');
  const lists = Array.isArray(register) ? [register] : register?.schema === 'footage.v1' ? [[register]] : ['records', 'footage', 'items'].map(k => register?.[k]).filter(Array.isArray);
  const records = lists.flat(); if (!lists.length) die('the footage register is not a list of footage.v1 records.');
  if (!Object.hasOwn(FRAMES, String(edit.aspect))) die(`aspect must be one of ${Object.keys(FRAMES).join(', ')}; the list says ${JSON.stringify(edit.aspect)}.`);
  if (!Array.isArray(edit.shots) || !edit.shots.length) die('the shot list has no shots.');
  const [W, H] = FRAMES[edit.aspect]; const base = path.dirname(path.resolve(editFile));
  const accent = edit.accent ?? '#F2B33D'; if (!/^#[0-9a-f]{6}$/i.test(accent)) bad(0, 'accent must be a colour such as #F2B33D');
  let locale = null; try { [locale] = Intl.getCanonicalLocales(edit.language || ''); } catch { /* reported below */ }
  if (!locale) bad(0, 'language must be a code such as de or en');

  // Output: three files side by side. The video is moved into place last.
  if (!/\.mp4$/i.test(out)) die('--out must end in .mp4.');
  const outs = { video: out, report: out.replace(/\.mp4$/i, '.report.json'), timeline: out.replace(/\.mp4$/i, '.otio') };
  for (const f of Object.values(outs)) if (fs.existsSync(f) && !overwrite) die(`${f} already exists. Pick a new name, or add --overwrite if you really want to replace it.`);

  // --overwrite is for an earlier result of this command, never for anything else.
  const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  for (const [kind, f] of Object.entries(outs)) {
    if (!fs.existsSync(f)) continue;
    const old = fs.statSync(f).isFile() && (kind === 'timeline' ? json(f)?.metadata?.video_social_studio : json(outs.report)?.schema === 'assembly-report.v1' && (kind === 'report' || json(outs.report).video_sha256 === sha256(f)));
    if (!old) die(`${f} was not made by this command, or was changed since. It is not replaced, even with --overwrite. Pick a new name.`);
  }

  // Claims
  if (edit.claims !== undefined && edit.claims !== null && !Array.isArray(edit.claims)) bad(0, 'claims must be a list');
  const claims = Array.isArray(edit.claims) ? edit.claims : [];
  claims.forEach((c, i) => { if (!isText(c?.text)) bad(0, `claim ${i + 1} has no text`); else if (!names(c.source)) bad(0, `the claim "${clean(c.text)}" has no source. Name where the fact comes from, or take it out`); });

  // Shots
  const seen = new Map(); let clock = 0; const channelSets = [];
  const shots = edit.shots.map((s, i) => {
    const n = i + 1; if (!s || typeof s !== 'object') { bad(n, 'is empty'); return null; }
    const shot = { n, first: i === 0, last: i === edit.shots.length - 1, language: locale || 'en', motion: s.motion ?? 'none', focus: s.focus ?? 'center', sha256: String(s.sha256 ?? '').toLowerCase(), file: s.file };
    for (const k of ['caption', 'title', 'kicker', 'label']) { if (s[k] !== undefined && s[k] !== null && typeof s[k] !== 'string') bad(n, `${k} must be text`); shot[k] = clean(s[k]); }
    if (!MOTIONS.includes(shot.motion)) bad(n, `motion must be ${MOTIONS.join(', ')}`);
    if (!['left', 'center', 'right'].includes(shot.focus)) bad(n, 'focus must be left, center or right');
    if (s.fit !== undefined && !['crop', 'blur'].includes(s.fit)) bad(n, 'fit must be crop or blur');
    if (shot.kicker && !shot.title) bad(n, 'a kicker needs a title below it');
    if (!isText(s.file)) { bad(n, 'names no file'); return null; }
    shot.path = findFile(base, s.file); if (!shot.path) { bad(n, `can't find ${s.file}. Paths are read from the folder of the shot list`); return null; }
    if (!/^[0-9a-f]{64}$/.test(shot.sha256)) { bad(n, 'has no valid sha256'); return null; }
    if (!seen.has(shot.path)) seen.set(shot.path, sha256(shot.path));
    if (seen.get(shot.path) !== shot.sha256) { bad(n, `${s.file} is not the file in the list: its hash differs. It was changed or swapped`); return null; }
    const mine = records.filter(r => String(r?.sha256 ?? '').toLowerCase() === shot.sha256);
    if (!mine.length) { bad(n, `${s.file} is not in the footage register, so there is no consent for it`); return null; }
    if (mine.some(r => r.schema !== 'footage.v1')) bad(n, 'its register entry is not in the footage.v1 format');
    checkConsent(mine, channel).forEach(p => bad(n, `${s.file}: ${p}`));
    mine.forEach(r => channelSets.push(new Set(channelsOf(r))));
    const info = probe(shot.path); if (!info.width || !info.height) { bad(n, `${s.file} has no picture`); return null; }
    shot.still = mine[0].media === 'image' || ['png', 'mjpeg', 'webp', 'bmp', 'tiff'].includes(info.videoCodec) && !(info.duration > 0.1);
    if (shot.still) {
      if (!num(s.hold_s) || s.hold_s < 0.5) { bad(n, 'a photo needs hold_s of at least 0.5 seconds'); return null; }
      if (s.in_s != null || s.out_s != null) bad(n, 'a photo has hold_s, not in_s and out_s');
      shot.seconds = s.hold_s; shot.alpha = /^(rgba|argb|bgra|abgr|ya|pal8|yuva|gbrap)/.test(info.pixels || ''); shot.turn = orientation(shot.path);
      [shot.w, shot.h] = shot.turn >= 5 ? [info.height, info.width] : [info.width, info.height];
    } else {
      if (s.hold_s != null) bad(n, 'a clip has in_s and out_s, not hold_s');
      if (!num(s.in_s) || !num(s.out_s) || s.in_s < 0 || s.out_s - s.in_s < 0.5) { bad(n, 'a clip needs in_s and out_s at least 0.5 seconds apart'); return null; }
      if (s.out_s > info.duration + 0.05) bad(n, `out_s is ${s.out_s} but ${s.file} ends at ${info.duration.toFixed(2)}`);
      shot.in_s = s.in_s; shot.out_s = s.out_s; shot.seconds = s.out_s - s.in_s; [shot.w, shot.h] = [info.width, info.height]; shot.transfer = info.transfer; shot.format = info.format;
    }
    shot.fit = s.fit ?? (edit.aspect === '9:16' && mine.some(r => r.vertical_ok === false) ? 'blur' : 'crop');
    if (Math.max(W / shot.w, H / shot.h) > 1.6 && shot.fit === 'crop') warnings.push(`shot ${n}: ${s.file} is small (${shot.w} x ${shot.h}) and will look soft`);
    shot.start = Math.round(clock * FPS) / FPS; clock += shot.seconds; shot.end = Math.round(clock * FPS) / FPS; shot.frames = Math.round((shot.end - shot.start) * FPS);
    return shot;
  });
  const frames = Math.round(clock * FPS), seconds = frames / FPS;
  if (clock > 180) warnings.push(`the video is ${Math.round(clock)} s long; Reels and Shorts take 180 s at most`);

  // Call to action: it stands on the last shot, in the title's place.
  const last = shots.at(-1);
  if (edit.cta != null) {
    const text = clean(edit.cta.text), link = clean(edit.cta.link);
    if (!text) bad(0, 'cta has no text');
    else if (last?.title) bad(last.n, 'the last shot shows the cta, so it can\'t have its own title');
    else if (last) Object.assign(last, { title: text, link: link && link.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), cta: true });
  }

  // Sound
  let audio = null;
  if (edit.audio != null) {
    const f = isText(edit.audio.file) && findFile(base, edit.audio.file);
    if (!isText(edit.audio.licence)) bad(0, 'the audio has no licence. Say what allows its use, or set audio to null');
    if (!f) bad(0, `can't find the audio file ${edit.audio.file ?? ''}`);
    else { const mine = records.filter(r => String(r?.sha256 ?? '').toLowerCase() === sha256(f)); checkConsent(mine, channel).forEach(p => bad(0, `the audio ${edit.audio.file}: ${p}`)); mine.forEach(r => channelSets.push(new Set(channelsOf(r)))); const a = probe(f); if (!a.hasAudio) bad(0, `${edit.audio.file} has no sound in it`); else { audio = { path: f, file: edit.audio.file, licence: clean(edit.audio.licence), sha256: sha256(f), duration: a.duration }; if (a.duration < seconds - 0.1) warnings.push(`the audio ends after ${a.duration.toFixed(1)} s; the rest is silent`); } }
  }

  // An earlier result can itself be a shot of this list.
  const real = f => { try { return fs.realpathSync(f); } catch { return path.resolve(f); } };
  const inputs = new Set([editFile, footageFile, audio?.path, ...shots.map(s => s?.path)].filter(Boolean).map(real));
  for (const f of Object.values(outs)) if (inputs.has(real(f))) die(`${f} is used by this shot list. Originals are never overwritten; pick a new name.`);

  // Words
  const font = (f, family, bold) => loadFont(path.join(FONTS, f), family, bold);
  const fonts = { title: font('BricolageGrotesque-Bold.ttf', 'Bricolage Grotesque', true), bold: font('InstrumentSans-Bold.ttf', 'Instrument Sans', true) };
  const items = [];
  for (const s of shots.filter(Boolean)) {
    let ok = true;
    for (const k of ['caption', 'title', 'kicker', 'label', 'link']) {
      const no = [...new Set([...(s[k] || '')].filter(c => c === '\\' || !(k === 'title' ? fonts.title : fonts.bold).has(c)))];
      if (no.length) { ok = false; bad(s.n, `the typeface has no sign for ${no.join(' ')} in the ${k}. Take it out`); }
    }
    if (ok && !problems.length) { const l = layout(s, safeBox(edit.aspect, W, H), fonts, accent, w => warnings.push(w)); l.problems.forEach(p => bad(s.n, p)); items.push(...l.items); }
    if (/\d/.test([s.caption, s.title, s.kicker].join(' ').replace(/^\D*$/, '')) && !claims.some(c => [s.caption, s.title, s.kicker].some(t => t && isText(c?.text) && (t.includes(clean(c.text)) || clean(c.text).includes(t))))) warnings.push(`shot ${s.n}: the text has a number that no claim covers. Check that it is true`);
  }
  if (problems.length) die(`refused, nothing was written:\n${[...new Set(problems)].map(p => `  - ${p}`).join('\n')}`);
  const channels = channelSets.map(s => [...s]).reduce((a, b) => a.filter(c => b.includes(c)));
  if (!channels.length) die('refused, nothing was written:\n  - no single channel is covered by the consent of every shot');
  for (const w of warnings) console.error(`note: ${w}`);

  // Render. Work happens in a temp folder with plain names, so no path needs escaping in a filter.
  // Windows ends a killed run at once, so its folder stays. The next run removes folders whose run is gone.
  for (const d of fs.readdirSync(os.tmpdir())) {
    const pid = Number(/^vid-assemble-(\d+)-/.exec(d)?.[1]); if (!pid) continue;
    try { process.kill(pid, 0); continue; } catch (e) { if (e.code !== 'ESRCH') continue; }
    try { fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch { /* another user's folder on a shared computer */ }
  }
  const tmp = dry ? path.join(os.tmpdir(), 'vid-assemble-dry-run') : fs.mkdtempSync(path.join(os.tmpdir(), `vid-assemble-${process.pid}-`));
  const target = path.resolve(out); const part = `${target}.${process.pid}.part.mp4`;
  const made = [part, `${part}.report`, `${part}.otio`];
  const tidy = () => { if (!dry) { fs.rmSync(tmp, { recursive: true, force: true }); for (const f of made) fs.rmSync(f, { force: true }); } };
  let child = null, stopped = false; process.on('exit', tidy);
  // Not the synchronous runner: node could not hear Ctrl-C while it waits.
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT']) process.on(s, () => { stopped = true; if (child) child.kill('SIGKILL'); else process.exit(130); });
  const ff = args => new Promise(done => {
    const all = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args]; show('ffmpeg', all); if (dry) return done();
    let err = ''; child = spawn('ffmpeg', all, { cwd: tmp, stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', d => { err = (err + d).slice(-4000); });
    child.on('error', e => die(e.code === 'ENOENT' ? 'ffmpeg not found. Run: node vid.mjs doctor' : e.message));
    child.on('close', code => { child = null; if (stopped) process.exit(130); if (code !== 0) die(`ffmpeg failed, nothing was written:\n${err.split('\n').slice(-8).join('\n')}`); done(); });
  });
  if (!dry) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    for (const f of ['BricolageGrotesque-Bold.ttf', 'InstrumentSans-Bold.ttf']) fs.copyFileSync(path.join(FONTS, f), path.join(tmp, f));
    fs.writeFileSync(path.join(tmp, 'text.ass'), assFile(W, H, items));
    fs.writeFileSync(path.join(tmp, 'list.txt'), shots.map(s => `file 'shot${s.n}.mkv'\n`).join(''));
  }
  const exact = ['-fflags', '+bitexact', '-flags:v', '+bitexact', '-map_metadata', '-1'];
  for (const s of shots) {
    const plan = motionPlan(s.motion, s.w, s.h, W, H, s.fit === 'blur'); const { cw, ch } = plan;
    const x = s.focus === 'left' ? '0' : s.focus === 'right' ? 'iw-ow' : '(iw-ow)/2';
    const hdr = ['arib-std-b67', 'smpte2084'].includes(s.transfer) ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
    // Clear parts of a picture stand on white; what is stored beneath them is never shown.
    const paper = s.alpha ? 'format=rgba,split[top][under];[under]drawbox=0:0:iw:ih:white:fill:replace=1[white];[white][top]overlay,' : '';
    const pre = `[0:v]${paper}${s.still ? TURN[s.turn] : ''}${hdr}scale=trunc(iw*sar/2)*2:trunc(ih/2)*2,setsar=1`;
    const colour = 'out_color_matrix=bt709:out_range=tv';
    const cover = `scale=${cw}:${ch}:force_original_aspect_ratio=increase:flags=lanczos:${colour},crop=${cw}:${ch}:${x}:(ih-oh)/2,format=yuv420p`;
    const canvas = s.fit === 'blur'
      ? `${pre},split[p][q];[p]${cover},boxblur=30:3,eq=brightness=-0.08[bg];[q]scale=${cw}:${ch}:force_original_aspect_ratio=decrease:flags=lanczos:${colour},format=yuv420p[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,format=yuv420p`
      : `${pre},${cover}`;
    // Seeking can land late in some files and skips the frame already on screen, so decoding starts
    // earlier (from the very start in stream formats) and fps picks what is on screen at in_s.
    const seek = !s.still && s.in_s > 20 && /mp4|matroska/.test(s.format) ? s.in_s - 10 : 0, local = s.still ? 0 : +(s.in_s - seek).toFixed(6);
    // A still is decoded and scaled once, then repeated.
    const times = s.still ? `,loop=loop=-1:size=1:start=0,setpts=N/${FPS}/TB,fps=${FPS}` : `,setpts=PTS-${local}/TB,fps=${FPS}:start_time=0,tpad=stop_mode=clone:stop_duration=2`;
    const move = moveFilter(plan, W, H, s.frames);
    let graph = `${canvas}${times},${move}${move ? `scale=${W}:${H}:flags=lanczos,` : ''}setsar=1,format=yuv420p`;
    // A soft shade behind the title only, so white type stays readable on a bright photo.
    if (s.title) graph += `[pic];color=c=black:s=${W}x${H}:r=${FPS}:d=0.04,format=yuva420p,geq=lum=16:cb=128:cr=128:a='168*pow(max(0,1-Y/${Math.round(H * 0.55)}),0.8)'[shade];[pic][shade]overlay=eof_action=repeat,format=yuv420p`;
    let input = s.path; if (s.still) { input = `photo${s.n}${path.extname(s.path).toLowerCase()}`; if (!dry) fs.copyFileSync(s.path, path.join(tmp, input)); }
    await ff([...(s.still ? ['-noautorotate'] : seek ? ['-ss', String(seek)] : []), '-i', input, '-filter_complex', `${graph}[v]`, '-map', '[v]', '-frames:v', String(s.frames), '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '6', ...exact, `shot${s.n}.mkv`]);
    if (!dry) { const got = Number(run('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', path.join(tmp, `shot${s.n}.mkv`)], { capture: true, quiet: true }).stdout.trim()); if (got !== s.frames) die(`shot ${s.n} came out with ${got} frames instead of ${s.frames}. Is ${s.file} damaged, or shorter than it says?`); }
  }
  const sound = audio ? `[1:a:0]atrim=duration=${seconds},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo,afade=t=out:st=${Math.max(0, Math.min(seconds, audio.duration) - 0.6).toFixed(3)}:d=0.6,apad,atrim=duration=${seconds}[a]` : `[1:a:0]atrim=duration=${seconds}[a]`;
  await ff(['-f', 'concat', '-safe', '0', '-i', 'list.txt', ...(audio ? ['-i', audio.path] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']),
    '-filter_complex', `[0:v]setpts=N/${FPS}/TB,fps=${FPS},ass=filename=text.ass:fontsdir=.,format=yuv420p[v];${sound}`, '-map', '[v]', '-map', '[a]', '-frames:v', String(frames),
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '18', '-maxrate', '12M', '-bufsize', '24M', '-threads', '4', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-flags:a', '+bitexact', ...exact, '-movflags', '+faststart', part]);
  if (dry) { console.log(JSON.stringify({ dry_run: true, seconds, shots: shots.map(s => ({ n: s.n, file: s.file, start_s: +s.start.toFixed(3), end_s: +s.end.toFixed(3) })), channels, warnings }, null, 1)); return; }
  const result = probe(part);
  if (Math.abs(result.duration - clock) > 0.2) die(`the finished video is ${result.duration.toFixed(2)} s but the list adds up to ${clock.toFixed(2)} s. Nothing was written.`);
  // Originals, shot list and register must still be the ones that were checked. Consent may have
  // been withdrawn in the meantime.
  for (const [f, h] of [...read, ...seen, ...(audio ? [[audio.path, audio.sha256]] : [])]) if (!fs.existsSync(f) || sha256(f) !== h) die(`${f} changed while the video was being made. Nothing was written.`);
  const report = {
    schema: 'assembly-report.v1', edit_id: edit.id ?? null, client: edit.client ?? null, language: edit.language, aspect: edit.aspect,
    video: path.basename(out), video_sha256: sha256(part), duration_s: result.duration, listed_s: +clock.toFixed(3), frames, fps: FPS, width: W, height: H,
    edit_sha256: read.get(editFile), footage_register_sha256: read.get(footageFile), channels_with_consent: channels, channel_checked: channel ?? null,
    shots: shots.map(s => ({ shot: s.n, start_s: +s.start.toFixed(3), end_s: +s.end.toFixed(3), file: s.file, sha256: s.sha256, in_s: s.in_s ?? null, out_s: s.out_s ?? null, hold_s: s.still ? s.seconds : null, motion: s.motion, fit: s.fit, caption: s.caption, title: s.title, kicker: s.kicker, label: s.label, link: s.link ?? null })),
    claims, audio: audio ? { file: audio.file, licence: audio.licence, sha256: audio.sha256 } : null, silent: !audio, warnings,
    ffmpeg: (run('ffmpeg', ['-version'], { capture: true, quiet: true }).stdout.match(/ffmpeg version (\S+)/) || [])[1] ?? null,
  };
  fs.writeFileSync(`${part}.report`, JSON.stringify(report, null, 1) + '\n'); fs.writeFileSync(`${part}.otio`, JSON.stringify(timeline(edit, shots, audio, frames), null, 1) + '\n');
  fs.renameSync(`${part}.report`, outs.report); fs.renameSync(`${part}.otio`, outs.timeline); fs.renameSync(part, target);
  console.log(JSON.stringify({ out, report: outs.report, timeline: outs.timeline, seconds: +result.duration.toFixed(2), shots: shots.length, sha256: report.video_sha256, channels, warnings }, null, 1));
}
