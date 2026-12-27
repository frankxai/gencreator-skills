// type.mjs: measures text with the shipped typefaces, so line breaks and boxes are the same on
// every computer, and writes the title layer as an ASS file for ffmpeg.
import fs from 'node:fs';

// Reads the few font tables needed: character map, advance widths, line height.
export function loadFont(file, family, bold) {
  const b = fs.readFileSync(file); const t = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) { const o = 12 + i * 16; t[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8); }
  const upem = b.readUInt16BE(t.head + 18); const asc = b.readUInt16BE(t['OS/2'] + 74), desc = b.readUInt16BE(t['OS/2'] + 76);
  const nH = b.readUInt16BE(t.hhea + 34); const map = new Map();
  for (let i = 0; i < b.readUInt16BE(t.cmap + 2); i++) {
    const s = t.cmap + b.readUInt32BE(t.cmap + 8 + i * 8); const format = b.readUInt16BE(s);
    if (format === 12) for (let g = 0; g < b.readUInt32BE(s + 12); g++) { const o = s + 16 + g * 12; const a = b.readUInt32BE(o); for (let c = a; c <= b.readUInt32BE(o + 4); c++) map.set(c, b.readUInt32BE(o + 8) + c - a); }
    if (format !== 4) continue;
    const n = b.readUInt16BE(s + 6) / 2;
    for (let k = 0; k < n; k++) {
      const end = b.readUInt16BE(s + 14 + k * 2), start = b.readUInt16BE(s + 16 + n * 2 + k * 2), delta = b.readUInt16BE(s + 16 + n * 4 + k * 2), at = s + 16 + n * 6 + k * 2, off = b.readUInt16BE(at);
      for (let c = start; c <= end && c < 0xffff; c++) { const raw = off ? b.readUInt16BE(at + off + (c - start) * 2) : c; const g = raw ? (raw + delta) & 0xffff : 0; if (g && !map.has(c)) map.set(c, g); }
    }
  }
  const adv = g => b.readUInt16BE(t.hmtx + Math.min(g, nH - 1) * 4);
  return {
    family, bold, has: ch => map.has(ch.codePointAt(0)),
    width: (text, px, spacing = 0) => [...text].reduce((w, ch) => w + (adv(map.get(ch.codePointAt(0)) ?? 0) / upem) * px + spacing, 0),
    // The gap before the first letter, so that its ink can start exactly at the margin.
    bearing: (text, px) => { const g = map.get(text.codePointAt(0)) ?? 0; return (b.readInt16BE(t.hmtx + (g < nH ? g * 4 + 2 : nH * 4 + (g - nH) * 2)) / upem) * px; },
    // libass sizes a font by its full line height; designers size it by the em. This converts.
    size: px => (px * (asc + desc)) / upem, ascent: px => (px * asc) / upem,
  };
}

// Breaks text into lines that fit. A word wider than the box is cut into pieces that do.
export function wrap(font, text, px, max) {
  const pieces = text.split(' ').filter(Boolean).flatMap(w => {
    if (font.width(w, px) <= max) return [w];
    const parts = ['']; for (const ch of w) { if (font.width(parts.at(-1) + ch, px) > max) parts.push(''); parts[parts.length - 1] += ch; }
    return parts;
  });
  const lines = [];
  for (const w of pieces) { const last = lines.at(-1); if (last !== undefined && font.width(`${last} ${w}`, px) <= max) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); }
  return lines;
}

// Same number of lines, but as even as possible, so no single short word hangs on the last one.
export function balance(font, text, px, max) {
  const widest = Math.max(...text.split(' ').map(w => font.width(w, px))); let best = wrap(font, text, px, max);
  for (let m = max - 10; m >= widest && best.length > 1; m -= 10) { const next = wrap(font, text, px, m); if (next.length > best.length) break; best = next; }
  return best;
}

// The largest size, stepping down, at which no word is cut and the lines fit.
export function fit(font, text, sizes, max, maxLines) {
  for (const px of sizes) {
    const lines = wrap(font, text, px, max);
    if (lines.length <= maxLines && text.split(' ').every(w => font.width(w, px) <= max)) return { px, lines: balance(font, text, px, max) };
  }
  return null;
}

const r1 = n => +n.toFixed(1);
const time = s => { const c = Math.round(s * 100); const p = n => String(n).padStart(2, '0'); return `${Math.floor(c / 360000)}:${p(Math.floor(c / 6000) % 60)}:${p(Math.floor(c / 100) % 60)}.${p(c % 100)}`; };
const colour = hex => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();
const escape = s => s.replace(/[{}]/g, '\\$&');

function box(w, h, r) {
  const k = r * 0.4477, [W, H] = [r1(w), r1(h)];
  return `m ${r} 0 l ${r1(W - r)} 0 b ${r1(W - k)} 0 ${W} ${r1(k)} ${W} ${r} l ${W} ${r1(H - r)} b ${W} ${r1(H - k)} ${r1(W - k)} ${H} ${r1(W - r)} ${H} l ${r} ${H} b ${r1(k)} ${H} 0 ${r1(H - k)} 0 ${r1(H - r)} l 0 ${r} b 0 ${r1(k)} ${r1(k)} 0 ${r} 0`;
}

export const INK = '#14171A', PAPER = '#FFFFFF';

// items: { kind: 'text', x, y, px, font, text, color, spacing } or { kind: 'box', x, y, w, h, r, color, alpha }
// with start and end in seconds. y is the top of the line.
// Times are moved back half a frame: ASS rounds to 1/100 s, which must never cross a cut.
export function assFile(W, H, items, fps = 30) {
  const at = s => time(Math.max(0, s - 0.5 / fps));
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 2\nScaledBorderAndShadow: yes\nYCbCr Matrix: TV.709\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Base,Instrument Sans,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  return head + items.map(i => {
    const fade = i.fade ? `\\fad(${i.fade},0)` : '';
    const base = `{\\an7\\pos(${r1(i.x)},${r1(i.y)})\\1c${colour(i.color)}${i.alpha ? `\\1a&H${i.alpha}&` : ''}${fade}`;
    const body = i.kind === 'box' ? `${base}\\p1}${box(i.w, i.h, i.r)}{\\p0}`
      : `${base}\\fn${i.font.family}\\b${i.font.bold ? 1 : 0}\\fs${+i.font.size(i.px).toFixed(2)}\\fsp${i.spacing || 0}}${escape(i.text)}`;
    return `Dialogue: ${i.kind === 'box' ? 0 : 1},${at(i.start)},${at(i.end)},Base,,0,0,0,,${body}`;
  }).join('\n') + '\n';
}
