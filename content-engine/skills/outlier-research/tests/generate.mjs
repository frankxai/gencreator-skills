// Makes test accounts whose answers are known from arithmetic, not from sorting or counting.
// It must never import outliers.mjs, so the tool and its test cannot share one mistake.
//
// Views on an account rise or fall by a fixed step. The middle of the n posts before post i is then
// a formula: start + step * (i - (n + 1) / 2). Ties are the case step = 0.
const DAY = 86400000;
export const READ_AT = '2026-12-20T12:00:00.000Z';
const READ = Date.parse(READ_AT);

// One decimal, halves up, in whole numbers only. twice = 2 * median.
function tenth(value, twice) {
  if (twice === 0) return null;
  let tenths = 0n; let rest = 20n * BigInt(value); const unit = BigInt(twice);
  while (rest >= unit * 1000n) { rest -= unit * 1000n; tenths += 1000n; }
  while (rest >= unit) { rest -= unit; tenths += 1n; }
  if (rest * 2n >= unit) tenths += 1n;
  return Number(tenths) / 10;
}

// Builds one series, oldest first. Posts are `gap` days apart and the last one is `newest` days old.
function series({ account, format, start, step, count, gap = 1, newest = 5, platform = 'instagram', spike = {}, missing = [], offset = 0 }) {
  const rows = [];
  let known = 0; // posts so far that have a number and sit on the line
  for (let i = 0; i < count; i++) {
    const age = newest + (count - 1 - i) * gap;
    const hasNumber = !missing.includes(i);
    const onLine = start + step * known;
    const value = !hasNumber ? null : (i in spike ? spike[i] : onLine);
    const n = Math.min(known, 20);
    const twice = 2 * start + step * (2 * known - n - 1);
    const row = {
      url: `https://www.instagram.com/reel/${account}-${format}-${i}/`, account, platform, format,
      posted_at: new Date(READ - age * DAY - offset).toISOString(), read_at: READ_AT, value, length_s: 10 + (i % 50),
    };
    const status = !hasNumber ? 'missing_metric' : age < 3 ? 'too_new' : known < 10 ? 'too_few' : 'scored';
    const scored = status === 'scored';
    rows.push({ row, want: { status, compared: n, median: scored ? twice / 2 : null, score: scored ? tenth(value, twice) : null } });
    if (hasNumber) known++;
  }
  return rows;
}

export function generate() {
  const all = [];
  const add = o => all.push(...series(o));
  // A spike only sits on the last post, so it never enters another post's comparison.
  for (let k = 0; k < 8; k++) add({ account: `rising_${k}`, format: 'reel', start: 100 + k * 37, step: 3 + k, count: 34, spike: { 33: 5000 + k * 777 } });
  for (let k = 0; k < 6; k++) add({ account: `falling_${k}`, format: 'reel', start: 9001 + k, step: -(7 + k), count: 30, spike: { 29: 12345 * (k + 1) } });
  for (let k = 0; k < 6; k++) add({ account: `ties_${k}`, format: 'reel', start: 200 * (k + 1), step: 0, count: 25, spike: { 24: 250 * (k + 1) } });
  for (let k = 0; k < 4; k++) add({ account: `zero_${k}`, format: 'reel', start: 0, step: 0, count: 14, spike: { 13: k * 1000 } });
  for (let k = 0; k < 5; k++) add({ account: `missing_${k}`, format: 'reel', start: 500, step: 11, count: 28, missing: [2, 9, 10 + k, 20, 27] });
  for (let k = 0; k < 5; k++) { // two formats, posted in between each other, at very different levels
    add({ account: `mixed_${k}`, format: 'reel', start: 1000, step: 10, count: 22, spike: { 21: 7000 } });
    add({ account: `mixed_${k}`, format: 'carousel', start: 90000, step: -100, count: 12, offset: 3600000 });
  }
  for (let k = 0; k < 5; k++) add({ account: `new_${k}`, format: 'reel', start: 400, step: 4, count: 20, gap: 1, newest: k }); // ages 0 to 4 days
  for (let k = 0; k < 4; k++) add({ account: `nine_${k}`, format: 'reel', start: 800, step: 5, count: 9 });
  add({ account: 'eleven', format: 'reel', start: 800, step: 5, count: 11 });
  add({ account: 'two_platforms', format: 'video', start: 100, step: 1, count: 12 });
  add({ account: 'two_platforms', format: 'video', start: 50000, step: 1, count: 12, platform: 'tiktok', offset: 60000 });
  for (const [i, x] of all.entries()) if (x.row.platform === 'tiktok') x.row.url = `https://www.tiktok.com/@two_platforms/video/${i}`;
  // A fixed shuffle: file order must not matter.
  const order = all.map((x, i) => [(i * 7919 + 13) % 104729, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return { rows: order.map(x => x.row), want: new Map(order.map(x => [x.row.url, x.want])), accounts: new Set(all.map(x => x.row.account)).size };
}

const cell = v => (v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const toCsv = rows => ['url,account,platform,format,posted_at,read_at,views,length_s',
  ...rows.map(r => [r.url, r.account, r.platform, r.format, r.posted_at, r.read_at, r.value, r.length_s].map(cell).join(','))].join('\n') + '\n';
export const toJson = rows => JSON.stringify(rows);
// Only reels exist in this export, and it carries no read date.
export const toApify = rows => JSON.stringify(rows.map(r => ({ url: r.url, ownerUsername: r.account, productType: 'clips', timestamp: r.posted_at, videoPlayCount: r.value, videoDuration: r.length_s, caption: 'made by hand' })));
