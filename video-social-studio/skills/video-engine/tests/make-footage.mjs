// Makes test footage with ffmpeg: three clips and four stills in different sizes, a clip and a
// photo stored sideways. Every picture has its own flat colour, with a white bar along the top edge
// as it should be seen, so a test can tell which picture is shown and whether it stands upright.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ff = args => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
const picture = (colour, w, h, d) => `color=c=${colour}:s=${w}x${h}:r=30${d ? `:d=${d}` : ''},drawbox=0:0:iw:ih/12:white:fill,drawbox=iw/2-60:ih/2-60:120:120:black:fill`;

function exif(file, orientation) {
  const jpg = fs.readFileSync(file);
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]); const head = Buffer.from([0xff, 0xe1, 0, body.length + 2]);
  fs.writeFileSync(file, Buffer.concat([jpg.subarray(0, 2), head, body, jpg.subarray(2)]));
}

export const COLOURS = { 'clip quer.mp4': [180, 40, 40], 'clip_hoch.mp4': [40, 140, 60], 'clip-gedreht.mp4': [50, 70, 190], 'fertig größe 1.jpg': [200, 140, 30], 'hoch.png': [130, 50, 150], 'quadrat.jpg': [30, 150, 160], 'gedreht.jpg': [120, 120, 40] };
const hex = n => '0x' + COLOURS[n].map(v => v.toString(16).padStart(2, '0')).join('');

export function makeFootage(dir) {
  fs.mkdirSync(dir, { recursive: true }); const p = n => path.join(dir, n); const x = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast'];
  ff(['-f', 'lavfi', '-i', picture(hex('clip quer.mp4'), 1920, 1080, 8), '-f', 'lavfi', '-i', 'sine=440:d=8', ...x, '-c:a', 'aac', p('clip quer.mp4')]);
  ff(['-f', 'lavfi', '-i', picture(hex('clip_hoch.mp4'), 1080, 1920, 6), ...x, '-r', '25', p('clip_hoch.mp4')]);
  // Stored lying on its side, with a note to turn it.
  ff(['-f', 'lavfi', '-i', `${picture(hex('clip-gedreht.mp4'), 720, 1280, 6)},transpose=2`, ...x, p('_side.mp4')]);
  ff(['-display_rotation', '-90', '-i', p('_side.mp4'), '-c', 'copy', p('clip-gedreht.mp4')]); fs.rmSync(p('_side.mp4'));
  const still = (n, w, h, extra = '') => ff(['-f', 'lavfi', '-i', picture(hex(n), w, h) + extra, '-frames:v', '1', ...(n.endsWith('.jpg') ? ['-q:v', '2'] : []), p(n)]);
  still('fertig größe 1.jpg', 4032, 3024); still('hoch.png', 1512, 2016); still('quadrat.jpg', 1500, 1500);
  still('gedreht.jpg', 1200, 1600, ',transpose=2'); exif(p('gedreht.jpg'), 6);
  const files = Object.keys(COLOURS);
  return files.map(name => ({
    schema: 'footage.v1', sha256: crypto.createHash('sha256').update(fs.readFileSync(p(name))).digest('hex'), media: name.endsWith('.mp4') ? 'video' : 'image', width: null, height: null, duration_s: null,
    captured_on: null, work_type: 'test', stage: 'unknown', description: name, shows: [], vertical_ok: null, people: 'no', plates: 'no', address: 'no', described_by: { tool: 'make-footage', model: null, date: '2026-12-26' },
    consent: { status: 'granted', evidence: 'test', channels: ['instagram', 'youtube'] },
  }));
}

export function makeEdit(records) {
  const of = name => { const r = records.find(x => x.description === name); return { sha256: r.sha256, file: `footage/${name}` }; };
  return {
    schema: 'edit.v1', id: 'test-1', client: 'Musterbetrieb', language: 'de', aspect: '9:16',
    shots: [
      { ...of('fertig größe 1.jpg'), hold_s: 4, motion: 'push', title: 'Aus Altbau wird Wohnraum', kicker: 'Fertig in 9 Tagen', caption: null },
      { ...of('clip quer.mp4'), in_s: 1.5, out_s: 5.25, motion: 'none', caption: 'Der Putz war feucht und löste sich in großen Stücken.' },
      { ...of('hoch.png'), hold_s: 3.5, motion: 'pan', caption: 'Zuerst haben wir alles trockengelegt.', label: 'Illustration' },
      { ...of('clip-gedreht.mp4'), in_s: 0, out_s: 4, motion: 'none', caption: null },
      { ...of('quadrat.jpg'), hold_s: 3, motion: 'pan', caption: 'Dann kam neuer Kalkputz.' },
      { ...of('clip_hoch.mp4'), in_s: 0.4, out_s: 4.1, motion: 'push', caption: null },
      { ...of('gedreht.jpg'), hold_s: 4, motion: 'push', caption: 'Wir schauen es uns gern vor Ort an.' },
    ],
    claims: [{ text: 'Fertig in 9 Tagen', source: 'Bautagebuch, Seite 4' }], cta: { text: 'Termin vereinbaren', link: 'https://www.musterbetrieb.example/termin' }, audio: null,
  };
}
