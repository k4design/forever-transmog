// Turns a set of chosen looks into what the 3D stage should put on (paint, body shapes, hanging pieces).
export const RACES = [['human','Human'],['dwarf','Dwarf'],['nightelf','Night Elf'],['gnome','Gnome'],['orc','Orc'],['undead','Undead'],['tauren','Tauren'],['troll','Troll']];
export const SLOTS = ['Head','Shoulder','Back','Chest','Shirt','Tabard','Wrist','Hands','Waist','Legs','Feet','Main hand','Off hand','Ranged'];
// armor paint goes on in the game's order: under-layers first
const DRAW = ['Shirt','Legs','Feet','Chest','Wrist','Hands','Waist','Tabard','Back','Head','Shoulder','Main hand','Off hand','Ranged'];
// where a weapon rests when it is put away, by the game's sheath type: [main hand, off hand]
const SHEATH = { 1: [26, 27], 2: [30, 31], 3: [32, 33], 4: [28, 28] };
const LEFT_HANDED = new Set(['Bow']);
const guessSheath = r => r.slot === 'Shield' ? 4 : r.kind === 'Staff' || r.kind === 'Polearm' ? 2 : r.slot === 'Two-hand' || ['Bow','Gun','Crossbow'].includes(r.kind) ? 1 : r.slot === 'Held in off hand' || r.kind === 'Thrown' ? 0 : 3;

export function dressSpec(slots, ch, byA, ranged = false){      // ranged: show the ranged weapon instead of what is in the hands
  const d = { layers: [], geosets: {}, hide: [], cape: null, attach: [] }, sex = ch.sex ? 'f' : 'm';
  const main = !ranged && byA.get(slots['Main hand']), off = !ranged && byA.get(slots['Off hand']);
  for (const s of DRAW){
    const r = byA.get(slots[s]); if (!r) continue;
    const dr = r.dr || {}, a = String(r.a);
    if (dr.ov){ const c = dr.ov[sex] || dr.ov.m || dr.ov.f; if (c) d.layers.push({ c, k: r.kind }); }
    if (dr.g) Object.assign(d.geosets, dr.g);
    if (s === 'Feet') d.geosets[20] = dr.g?.[20] === 0 ? 1 : 2;      // a proper shoe, except for sandals
    if (s === 'Back' && dr.cp) d.cape = dr.cp;
    if (s === 'Head'){
      d.hide = dr.hh?.[sex]?.[ch.rid] || [];
      const f = dr.hr?.[ch.key];      // helms are made per race
      if (f) d.attach.push({ slot: s, point: 11, bundle: dr.hb, keys: [`${a}@${f}`], raced: true });
      else if (r.m !== undefined) d.attach.push({ slot: s, point: 11, bundle: r.m, keys: [a] });
      continue;
    }
    if (r.m === undefined) continue;
    const hang = (point, side) => d.attach.push({ slot: s, point, sheath: (SHEATH[r.sh ?? guessSheath(r)] || [])[side], bundle: r.m, keys: [a] });
    if (s === 'Shoulder') for (const part of [0, 1]) d.attach.push({ slot: s, point: part ? 5 : 6, bundle: r.m, keys: [a], part });
    else if (s === 'Main hand') main && hang(1, 0);
    else if (s === 'Off hand') off && hang(r.slot === 'Shield' ? 0 : 2, 1);
    else if (s === 'Ranged' && !main && !off) hang(LEFT_HANDED.has(r.kind) ? 2 : 1, 0);
  }
  return d;
}

/* a good first look for each character: a step through its options, picked by eye */
const FIRST = { 'human-m': 4, 'human-f': 1, 'dwarf-m': 4, 'dwarf-f': 4, 'nightelf-m': 2, 'nightelf-f': 4, 'gnome-m': 5, 'gnome-f': 2, 'orc-m': 3, 'orc-f': 0, 'undead-m': 4, 'undead-f': 5, 'tauren-m': 4, 'tauren-f': 5, 'troll-m': 2, 'troll-f': 1 };
export function firstLook(ch){
  const i = FIRST[ch.key] || 0;
  return ch.options.map(o => {
    const n = o.ch.length;
    if (['Hair Style', 'Horn Style', 'Skin Color', 'Face'].includes(o.n)) return Math.floor(i * n / 9);
    if (o.n === 'Hair Color') return i * 3 % n;
    return ['Facial Hair', 'Beard', 'Mustache', 'Hair', 'Foremane', 'Tusks'].includes(o.n) ? i % n : 0;
  });
}

/* the stance that suits what is held */
export function readyPose(slots, byA){
  const m = byA.get(slots['Main hand']), o = byA.get(slots['Off hand']), r = byA.get(slots['Ranged']);
  if (m?.slot === 'Two-hand') return 'ready2h';
  if (m || o) return 'ready1h';
  if (r) return r.kind === 'Bow' ? 'readybow' : r.kind === 'Gun' || r.kind === 'Crossbow' ? 'readyrifle' : 'ready';
  return 'ready';
}

/* ---------- colour ---------- */
export const lab = hex => {
  let [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92);
  let x = (r * .4124 + g * .3576 + b * .1805) / .95047, y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  [x, y, z] = [x, y, z].map(v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
export const unlab = ([L, a, b]) => {
  const y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200, f = v => v ** 3 > .008856 ? v ** 3 : (v - 16 / 116) / 7.787;
  const X = f(x) * .95047, Y = f(y), Z = f(z) * 1.08883;
  const rgb = [X * 3.2406 - Y * 1.5372 - Z * .4986, -X * .9689 + Y * 1.8758 + Z * .0415, X * .0557 - Y * .204 + Z * 1.057];
  return '#' + rgb.map(v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - .055))).toString(16).padStart(2, '0')).join('');
};
export const chroma = l => Math.hypot(l[1], l[2]);
export const hue = l => (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360;
export const dE = (a, b) => Math.hypot((a[0] - b[0]) * .8, a[1] - b[1], a[2] - b[2]);
export const labOf = r => r._lab || (r._lab = r.pal.map(([h, w]) => [lab(h), w]));

/* palette of a whole outfit: like colours merged, biggest pieces count most */
const WEIGHT = { Chest: 3, Legs: 2.2, Back: 2, Shoulder: 1.6, Head: 1.6, 'Main hand': 1.2, 'Off hand': 1.2, Hands: 1, Feet: 1.2, Tabard: 1.6, Shirt: .5, Wrist: .5, Waist: .7, Ranged: .6 };
export function outfitPalette(slots, byA, n = 6){
  const pts = [];
  for (const [s, a] of Object.entries(slots)){ const r = byA.get(a); if (r) for (const [l, w] of labOf(r)) pts.push([l, w * (WEIGHT[s] || 1)]); }
  pts.sort((a, b) => b[1] - a[1]);
  const out = [];
  for (const [l, w] of pts){
    const c = out.find(o => dE(o.l, l) < 14);
    if (c){ const k = w / (c.w + w); c.l = c.l.map((v, i) => v + (l[i] - v) * k); c.w += w; } else out.push({ l, w });
  }
  const tot = out.reduce((s, o) => s + o.w, 0) || 1;
  return out.sort((a, b) => b.w - a.w).slice(0, n).map(o => ({ hex: unlab(o.l), l: o.l, w: o.w / tot }));
}

/* how far a look is from a palette (0 = same colours). Every colour of the look should have a home in the
   palette, and its main colour counts more than its trim. */
export function distance(r, pal){
  const p = labOf(r); if (!p.length || !pal.length) return 999;
  let s = 0, t = 0;
  for (const [l, w] of p){ let m = 999; for (const o of pal) m = Math.min(m, dE(l, o.l) + (1 - Math.min(1, o.w * 4)) * 4); s += w * m; t += w; }
  return s / t;
}
/* how close a look comes to one exact colour, with weight for how much of it there is */
export const nearColour = (r, l) => { const p = labOf(r); return p.length ? Math.min(...p.map(([c, w]) => dE(c, l) + 30 * (1 - Math.min(1, w * 2)))) : 999; };

/* colour schemes around a base colour */
export const SCHEMES = {
  match: ['Same colours', [0]], near: ['Neighbours', [0, 28, -28]], opposite: ['Opposite accent', [0, 180]], split: ['Split accent', [0, 150, 210]], triad: ['Three-way', [0, 120, 240]],
};
export function scheme(name, base){
  const l = base, c = Math.max(chroma(l), 26), h = hue(l) * Math.PI / 180;
  return SCHEMES[name][1].map((d, i) => { const t = h + d * Math.PI / 180, L = i ? Math.min(66, Math.max(34, l[0])) : l[0]; const q = [L, Math.cos(t) * c, Math.sin(t) * c]; return { l: q, hex: unlab(q), w: i ? .22 : .6 }; });
}
