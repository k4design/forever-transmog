// Page logic: the outfit being worn, the library beside it, sets, ideas, saving and sharing.
// outfit.js has the dressing and colour rules, viewer.js the 3D stage. Data files are described in README.md.
import { RACES, SLOTS, SCHEMES, dressSpec, readyPose, firstLook, outfitPalette, distance, nearColour, scheme, lab, unlab, chroma, hue, labOf, dE } from './outfit.js';

const $ = id => document.getElementById(id);
const wide = matchMedia('(min-width:900px) and (min-height:561px)'), touch = matchMedia('(hover:none)');
/* bring the start of a list (or of the whole tab) back into view: the library scrolls by itself on a computer, the page does on a phone, under the colours that stay put there */
function toTop(all){
  if (wide.matches) return $('lib').scrollTo({ top: 0 });
  const col = $(tab === 'sets' ? 'scol' : 'f-col'), side = $('room').offsetHeight > innerHeight * .9;
  const y = scrollY + (all ? $('top').getBoundingClientRect().top - (side ? 0 : $('room').offsetHeight) - 6 : $('c-' + tab).lastElementChild.getBoundingClientRect().top - parseFloat(getComputedStyle(col).top) - col.offsetHeight);
  if (scrollY > y) scrollTo({ top: y });
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const HOME = location.origin + location.pathname, PAGE = 90, GRID = 6;
const COLORS = { red: '#b8231d', orange: '#e07a1f', gold: '#d9b23a', brown: '#7a4f2a', green: '#3e9a3a', teal: '#249a94', blue: '#2c62c9', purple: '#7a3dc9', pink: '#d65aa8', white: '#f1efe9', silver: '#b6b8bd', grey: '#6f7075', black: '#1b1b1d' };
const QUAL = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const KINDS = ['Cloth', 'Leather', 'Mail', 'Plate', 'Cloak', 'Misc', 'Sword', 'Axe', 'Mace', 'Dagger', 'Fist weapon', 'Polearm', 'Staff', 'Bow', 'Gun', 'Crossbow', 'Thrown', 'Wand', 'Fishing pole'];
const SOURCE = { 2: 'Quest', 3: 'Vendor', 4: 'World drop', 8: 'Crafted' };
const LEVELS = [['Any', 1, 70], ['1–19', 1, 19], ['20–39', 20, 39], ['40–59', 40, 59], ['60', 60, 60], ['61–70', 61, 70]];
const LEFT = ['Head', 'Shoulder', 'Back', 'Chest', 'Shirt', 'Tabard', 'Wrist'], RIGHT = ['Hands', 'Waist', 'Legs', 'Feet', 'Main hand', 'Off hand', 'Ranged'];
const RAW = { 'Main hand': ['One-hand', 'Main hand', 'Two-hand'], 'Off hand': ['One-hand', 'Off hand', 'Shield', 'Held in off hand'] };
const VIEW = { Head: 'helm', Shoulder: 'shoulders', Back: 'cape', Chest: 'chest', Shirt: 'chest', Tabard: 'full', Wrist: 'wrist', Hands: 'hands', Waist: 'waist', Legs: 'legs', Feet: 'feet', 'Main hand': 'weapon', 'Off hand': 'full', Ranged: 'weapon' };
// class: [mask bit, armor, weapons] as in Classic
const W = { m: 'Mace', s: 'Sword', a: 'Axe', d: 'Dagger', f: 'Fist weapon', p: 'Polearm', t: 'Staff', b: 'Bow', g: 'Gun', c: 'Crossbow', h: 'Thrown', w: 'Wand' };
const CLASS = { Warrior: [1, 4, 'msadfptbgch'], Paladin: [2, 4, 'msap'], Hunter: [4, 3, 'sadfptbgch'], Rogue: [8, 2, 'msdfbgch'], Priest: [16, 1, 'mdtw'], Shaman: [64, 3, 'madft'], Mage: [128, 1, 'sdtw'], Warlock: [256, 1, 'sdtw'], Druid: [1024, 2, 'mdft'] };
const ARMOR = ['Cloth', 'Leather', 'Mail', 'Plate'];
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9.2C4 6.500 6 5 8 5c1.700 0 3.200 1 4 2.600C12.800 6 14.300 5 16 5c2 0 4 1.500 4 4.200C20 15 12 20 12 20z"/></svg>';

let rows = [], byA = new Map(), sets = [], chars = [], shown = [], limit = PAGE, stage = null, ready = false;
let outfit = { name: '', slots: {} }, saved = [], sel = null, focus = null, tab = 'looks';
const who = { race: 'human', sex: 'm' }, looks = {}, marks = { fav: new Set(), have: new Set() }, prefs = { light: 'studio', weapons: 'drawn' };
const f = { kind: new Set(), col: new Set(), q: new Set(), src: new Set(), cls: '', lv: [1, 70], mark: '', text: '', exact: null, sort: 'suits' };

const ch = () => chars.find(c => c.key === `${who.race}-${who.sex}`) || chars[0];
const look = () => { const c = ch(), l = looks[c.key]; return l && l.length === c.options.length && l.every((v, i) => c.options[i].ch[v]) ? l : (looks[c.key] = firstLook(c)); };
let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); };
const pic = r => r.fb === 'none' ? '<div class="pic"></div>' : `<div class="pic" style="background-image:url(sheets/p${r.sp[0]}.webp);background-position:${r.sp[1] % GRID * 20}% ${Math.floor(r.sp[1] / GRID) * 20}%"></div>`;
const strip = pal => `<span class="strip">${pal.map(([h, w]) => `<i style="--c:${esc(h)};--w:${w}"></i>`).join('')}</span>`;
const isRobe = r => r?.dr?.g?.[13] === 2;

/* ---------- what fits where ---------- */
function targetSlot(r, slots = outfit.slots){
  if (r.slot === 'One-hand') return sel === 'Off hand' || (sel !== 'Main hand' && slots['Main hand'] && !slots['Off hand'] && byA.get(slots['Main hand'])?.slot !== 'Two-hand') ? 'Off hand' : 'Main hand';
  if (r.slot === 'Two-hand') return 'Main hand';
  return r.slot === 'Shield' || r.slot === 'Held in off hand' ? 'Off hand' : r.slot;
}
function put(slots, r, s = targetSlot(r, slots)){
  const o = { ...slots, [s]: r.a };
  if (r.slot === 'Two-hand') delete o['Off hand'];
  if (s === 'Off hand' && byA.get(o['Main hand'])?.slot === 'Two-hand') delete o['Main hand'];
  return o;
}
const wearable = (r, cls) => {
  if (!cls) return true;
  const [bit, a, w] = CLASS[cls], k = ARMOR.indexOf(r.kind);
  if (!r.items.some(i => !i.c || i.c & bit)) return false;
  if (k >= 0) return k < a;
  if (r.slot === 'Shield') return ['Warrior', 'Paladin', 'Shaman'].includes(cls);
  if (r.slot === 'Two-hand' && cls === 'Rogue') return false;
  if (r.slot === 'Two-hand' && ['Priest', 'Mage', 'Warlock'].includes(cls)) return r.kind === 'Staff';
  const t = Object.values(W).includes(r.kind); return !t || [...w].some(c => W[c] === r.kind);
};

/* ---------- the worn outfit ---------- */
let past = [], future = [];
function change(slots, name){
  past.push(JSON.stringify([outfit.slots, outfit.name])); if (past.length > 80) past.shift(); future = [];
  outfit.slots = slots; if (name !== undefined) outfit.name = name;
  drawOutfit();
}
function step(from, to){
  if (!from.length) return;
  to.push(JSON.stringify([outfit.slots, outfit.name])); [outfit.slots, outfit.name] = JSON.parse(from.pop()); drawOutfit(); if (tab === 'looks') apply();
}
$('undo').onclick = () => step(past, future); $('redo').onclick = () => step(future, past);
function keep(){ ls.set('ftl.current', outfit); window.claude?.hot?.snapshot?.(() => ({ outfit, tab })); }

/* room and accent colours follow the outfit: the wall takes the opposite hue, so the clothes stand out */
function moodOf(pal){
  const lead = [...pal].sort((a, b) => b.w * (4 + chroma(b.l)) - a.w * (4 + chroma(a.l)))[0], c = lead ? chroma(lead.l) : 0;
  if (!lead || c < 9) return { wall: '#27464a', al: '#2b6a70', ad: '#8fd0d2' };
  const t = hue(lead.l) * Math.PI / 180, at = (L, k, a) => unlab([L, Math.cos(a) * k, Math.sin(a) * k]);
  return { wall: at(28, Math.min(20, 9 + c * .25), t + Math.PI), al: at(38, Math.max(30, Math.min(62, c)), t), ad: at(78, Math.max(26, Math.min(48, c)), t) };
}
function drawOutfit(){
  const pal = outfitPalette(outfit.slots, byA), m = moodOf(pal), root = document.documentElement.style;
  root.setProperty('--wall', m.wall); root.setProperty('--al', m.al); root.setProperty('--ad', m.ad);
  for (const [id, list] of [['sl', LEFT], ['sr', RIGHT]]) $(id).innerHTML = list.map(s => {
    const r = byA.get(outfit.slots[s]), g = r || plain[s];
    return `<button type="button" class="slot${r ? ' full' : ''}" data-s="${s}" aria-pressed="${sel === s}" ${r ? `style="--qc:var(--q${r.items[0].q})"` : ''} title="${s}: ${r ? esc(r.items[0].n) : 'empty'}" aria-label="${s}: ${r ? esc(r.items[0].n) : 'empty'}">${g ? pic(g) : ''}</button>`;
  }).join('');
  $('pal').innerHTML = pal.map(p => `<button type="button" data-h="${p.hex}" style="--c:${p.hex};--w:${p.w.toFixed(3)}" title="Find looks in ${p.hex}" aria-label="Find looks in ${p.hex}"></button>`).join('');
  if ($('oname').value !== outfit.name) $('oname').value = outfit.name;
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  stage?.setPodium(m.wall, m.wall); dressStage(outfit.slots);
  document.querySelectorAll('.card').forEach(c => { const on = Object.values(outfit.slots).some(a => byA.get(a)?.a === +c.dataset.a); c.classList.toggle('on', on); });
  drawAbout(); keep();
}
const plain = {};
function dressStage(slots){ if (sheet === 'who'){ slots = { ...slots }; delete slots.Head; }      // no helm while choosing a face and hair
  if (stage) return stage.dress(dressSpec(slots, ch(), byA, sel === 'Ranged')).then(() => { if (stage.pose.startsWith('ready')) stage.setPose(readyPose(slots, byA)); }).catch(() => {}); }
function wear(r){
  const s = targetSlot(r), was = byA.get(outfit.slots[s]);
  if (was?.a === r.a){ const o = { ...outfit.slots }; delete o[s]; change(o); }
  else change(put(outfit.slots, r, s));
  focus = r; drawAbout();
}
const takeOff = s => { const o = { ...outfit.slots }; delete o[s]; change(o); };

/* choosing a place on the body filters the library and moves the camera there */
function choose(s, keepView){
  sel = s; limit = PAGE; focus = s ? byA.get(outfit.slots[s]) || null : null;
  document.querySelectorAll('.slot').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === s));
  document.querySelectorAll('#f-slot .chip').forEach(b => b.setAttribute('aria-pressed', (b.dataset.s || null) === s));
  $('f-slot').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (stage && !keepView){ lookAt(s === 'Chest' && isRobe(byA.get(outfit.slots.Chest)) ? 'full' : s ? VIEW[s] : 'full'); if (s === 'Ranged' || stage.showing === 'Ranged') dressStage(outfit.slots); stage.showing = s; }
  apply();
}
function lookAt(v){ stage.look(v); $('turn').textContent = v === 'cape' || v === 'back' ? 'Front' : 'Back'; }
$('turn').onclick = () => { if (!stage) return; const b = $('turn').textContent === 'Back'; lookAt(b ? 'back' : 'full'); };
for (const id of ['sl', 'sr']){
  $(id).onclick = e => { const b = e.target.closest('.slot'); if (b){ setTab('looks'); choose(sel === b.dataset.s ? null : b.dataset.s); toTop(); } };
  $(id).oncontextmenu = e => { const b = e.target.closest('.slot.full'); if (b){ e.preventDefault(); takeOff(b.dataset.s); } };
}
$('pal').onclick = e => { const b = e.target.closest('button'); if (b){ setTab('looks'); setExact(b.dataset.h); } };
$('oname').oninput = e => { outfit.name = e.target.value; keep(); };

/* ---------- library: looks ---------- */
const chip = (t, on, attr = '') => `<button type="button" class="chip" aria-pressed="${!!on}" ${attr}>${t}</button>`;
const sw = (n, on) => `<button type="button" class="sw" data-c="${n}" aria-pressed="${!!on}" title="${n}" aria-label="${n}"><i style="--c:${COLORS[n]}"></i></button>`;
const clsSelect = (id, v) => `<select id="${id}" aria-label="Class"><option value="">Any class</option>${Object.keys(CLASS).map(c => `<option${c === v ? ' selected' : ''}>${c}</option>`).join('')}</select>`;
const flip = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
function buildFilters(){
  $('f-slot').innerHTML = [['', 'All'], ...[...LEFT, ...RIGHT].map(s => [s, s])].map(([s, n]) => chip(n, !s, `data-s="${s}"`)).join('');
  $('f-slot').onclick = e => { const b = e.target.closest('.chip'); if (b){ choose(b.dataset.s || null); toTop(); } };
  $('f-col').innerHTML = Object.keys(COLORS).map(n => sw(n)).join('') + '<label class="chip">Exact <input type="color" id="pick" value="#2c62c9" aria-label="Match an exact colour"></label>';
  $('f-col').onclick = e => { const b = e.target.closest('.sw'); if (!b) return; flip(f.col, b.dataset.c); b.setAttribute('aria-pressed', f.col.has(b.dataset.c)); refilter(); };
  $('pick').onchange = e => setExact(e.target.value);
  $('filters').innerHTML = `<div><h3>Type</h3><div class="row" data-f="kind">${KINDS.map(k => chip(k, 0, `data-v="${k}"`)).join('')}</div></div>
    <div><h3>Class</h3><div class="row">${clsSelect('fcls', '')}<span class="note">Armor and weapon types as in Classic.</span></div></div>
    <div><h3>Level</h3><div class="row"><input id="lvmin" type="number" min="1" max="70" value="1" aria-label="Lowest level">to<input id="lvmax" type="number" min="1" max="70" value="70" aria-label="Highest level">${LEVELS.map(([n, a, b], i) => chip(n, !i, `data-a="${a}" data-b="${b}"`)).join('')}</div><p class="note" style="margin-top:6px">Items without a level in the game data use an estimate from their item level.</p></div>
    <div><h3>Quality</h3><div class="row" data-f="q">${QUAL.map((q, i) => chip(`<span class="q${i}">${q}</span>`, 0, `data-v="${i}"`)).join('')}</div></div>
    <div><h3>Where from</h3><div class="row" data-f="src">${Object.entries(SOURCE).map(([v, n]) => chip(n, 0, `data-v="${v}"`)).join('')}</div></div>
    <div><h3>Your marks</h3><div class="row" id="fmark">${[['', 'All'], ['fav', 'Favourites'], ['have', 'Collected'], ['need', 'Not collected']].map(([v, n]) => chip(n, !v, `data-v="${v}"`)).join('')}</div></div>
    <button class="chip" type="button" id="freset" style="justify-self:start">Reset filters</button>`;
  $('filters').querySelectorAll('[data-f]').forEach(row => row.onclick = e => { const b = e.target.closest('.chip'); if (!b) return; const s = f[row.dataset.f]; flip(s, b.dataset.v); b.setAttribute('aria-pressed', s.has(b.dataset.v)); refilter(); });
  $('fcls').onchange = e => { f.cls = e.target.value; refilter(); };
  $('fmark').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; f.mark = b.dataset.v; $('fmark').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); refilter(); };
  const lvChips = () => $('filters').querySelectorAll('[data-a]').forEach(c => c.setAttribute('aria-pressed', +c.dataset.a === f.lv[0] && +c.dataset.b === f.lv[1]));
  $('filters').querySelectorAll('[data-a]').forEach(c => c.onclick = () => { f.lv = [+c.dataset.a, +c.dataset.b]; [$('lvmin').value, $('lvmax').value] = f.lv; lvChips(); refilter(); });
  let lt; for (const id of ['lvmin', 'lvmax']) $(id).oninput = () => { clearTimeout(lt); lt = setTimeout(() => { const n = (v, d) => Math.max(1, Math.min(70, +v || d)); f.lv = [n($('lvmin').value, 1), n($('lvmax').value, 70)].sort((a, b) => a - b); lvChips(); refilter(); }, 300); };
  $('freset').onclick = () => { for (const k of ['kind', 'col', 'q', 'src']) f[k].clear(); f.cls = f.mark = ''; f.lv = [1, 70]; f.exact = null; const open = !$('filters').hidden; buildFilters(); $('filters').hidden = !open; choose(sel, true); toTop(); };
  $('fopen').onclick = () => { const h = $('filters').hidden = !$('filters').hidden; $('fopen').setAttribute('aria-expanded', !h); };
}
const refilter = () => { limit = PAGE; apply(); toTop(); };
function setExact(h){ f.exact = h; refilter(); }
$('pill').onclick = () => { f.exact = null; refilter(); };
$('sort').onchange = e => { f.sort = e.target.value; refilter(); };
$('more').onclick = () => { limit += PAGE; draw(); };
let qt; $('q').oninput = e => { clearTimeout(qt); qt = setTimeout(() => { f.text = e.target.value.trim().toLowerCase(); limit = PAGE; tab === 'sets' ? drawSets() : (tab !== 'looks' && setTab('looks'), apply()); if (wide.matches) toTop(); }, 120); };

/* how well a look suits the rest of the outfit: colours first, then pieces of the same set or family */
function suitor(slot, slots = outfit.slots){
  const rest = { ...slots }; if (slot) delete rest[slot];
  const pal = outfitPalette(rest, byA); if (!pal.length) return null;
  const kin = new Set(); for (const a of Object.values(rest)) for (const s of byA.get(a)?._sets || []) for (const x of s._rows) kin.add(x);
  return r => distance(r, pal) - (kin.has(r) ? 9 : 0);
}
/* with no slot chosen, take turns between slots (empty ones first) and leave out of the lead what is already worn */
function mixSlots(list){
  const worn = new Set(Object.values(outfit.slots).map(a => byA.get(a)?.a)), n = {}, rank = new Map();
  const place = r => r.slot === 'One-hand' || r.slot === 'Two-hand' ? 'Main hand' : r.slot === 'Shield' || r.slot === 'Held in off hand' ? 'Off hand' : r.slot;
  for (const r of list){ const s = place(r); rank.set(r, worn.has(r.a) ? 1e6 : (n[s] = (n[s] || 0) + 1) + (outfit.slots[s] ? .5 : 0)); }
  return list.sort((a, b) => rank.get(a) - rank.get(b));
}
function apply(){
  if (!ready) return;
  const raw = sel && (RAW[sel] || [sel]), lvAny = f.lv[0] === 1 && f.lv[1] === 70;
  shown = rows.filter(r => (!raw || raw.includes(r.slot)) && (!f.kind.size || f.kind.has(r.kind)) && (!f.q.size || r.items.some(i => f.q.has(String(i.q)))) &&
    (!f.src.size || r.items.some(i => f.src.has(String(i.s)))) && wearable(r, f.cls) && (lvAny || r.items.some(i => i._l >= f.lv[0] && i._l <= f.lv[1])) &&
    [...f.col].every(c => r.col.includes(c)) && (!f.mark || (f.mark === 'need' ? !marks.have.has(r.a) : marks[f.mark].has(r.a))) && (!f.text || f.text.split(' ').every(w => r._txt.includes(w))));
  const name = (a, b) => a.items[0].n.localeCompare(b.items[0].n), key = (fn, dir = 1) => { for (const r of shown) r._s = fn(r); shown.sort((a, b) => dir * (a._s - b._s) || name(a, b)); };
  let how = '';
  if (f.exact){ const l = lab(f.exact); key(r => nearColour(r, l)); how = ', closest to your colour first'; }
  else if (f.sort === 'suits'){ const s = suitor(sel); if (s){ key(s); if (!sel) shown = mixSlots(shown); how = ', best with your outfit first'; } else shown.sort(name); }
  else if (f.sort === 'name') shown.sort(name); else if (f.sort === 'lv') key(r => Math.max(...r.items.map(i => i._l)), -1); else if (f.sort === 'q') key(r => r.items[0].q, -1); else key(r => r.items.length, -1);
  const n = shown.length, what = { Head: 'head looks', Shoulder: 'shoulder looks', Back: 'cloaks', Chest: 'chest looks', Shirt: 'shirts', Tabard: 'tabards', Wrist: 'bracers', Hands: 'gloves', Waist: 'belts', Legs: 'leg looks', Feet: 'boots', 'Main hand': 'main-hand weapons', 'Off hand': 'off-hand looks', Ranged: 'ranged weapons' }[sel] || 'looks';
  $('count').textContent = n ? `${n.toLocaleString()} ${n === 1 ? what.replace(/s$/, '') : what}${how}` : 'No looks match these filters';
  $('pill').hidden = !f.exact; if (f.exact) $('pill').innerHTML = `<i style="width:18px;height:18px;border-radius:50%;background:${esc(f.exact)}"></i>Clear colour`;
  const on = f.kind.size + f.q.size + f.src.size + !!f.cls + !lvAny + !!f.mark; $('fopen').textContent = on ? `Filters (${on})` : 'Filters';
  draw();
}
function draw(){
  const worn = new Set(Object.values(outfit.slots).map(a => byA.get(a)?.a));
  $('grid').innerHTML = shown.slice(0, limit).map(r => { const i = r.items[0];
    return `<div class="card${worn.has(r.a) ? ' on' : ''}" data-a="${r.a}"><button type="button" aria-label="${esc(i.n)}, ${esc(r.kind)} ${esc(r.slot)}">${pic(r)}${strip(r.pal)}<span class="n q${i.q}">${esc(i.n)}</span><small>${esc(sel && !RAW[sel] ? r.kind : r.slot === r.kind ? r.slot : r.kind === 'Cloak' ? 'Cloak' : `${r.kind} · ${r.slot.toLowerCase()}`)}${r.items.length > 1 ? ` · ${r.items.length} items` : ''}</small></button>${marks.have.has(r.a) ? '<span class="own">Have it</span>' : ''}<button type="button" class="fav" aria-pressed="${marks.fav.has(r.a)}" aria-label="Favourite">${HEART}</button></div>`; }).join('');
  $('more').hidden = limit >= shown.length; drawAbout();
}
$('grid').onclick = e => { const c = e.target.closest('.card'); if (!c) return; const r = byA.get(+c.dataset.a); if (e.target.closest('.fav')) return mark('fav', r); clearTimeout(ht); hovering = null; wear(r); };
/* pointing at a card tries it on */
let ht, hovering = null;
$('grid').addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const c = e.target.closest('.card'), r = c && byA.get(+c.dataset.a); if (!r || r === hovering) return; clearTimeout(ht); ht = setTimeout(() => { hovering = r; dressStage(put(outfit.slots, r)); }, 110); });
$('grid').addEventListener('pointerleave', () => { clearTimeout(ht); ht = setTimeout(() => { if (hovering){ hovering = null; dressStage(outfit.slots); } }, 140); });

function mark(k, r){
  flip(marks[k], r.a); ls.set('ftl.marks', { fav: [...marks.fav], have: [...marks.have] });
  if (db) markDoc().set({ fav: [...marks.fav], have: [...marks.have], at: Date.now() }).catch(() => {});
  document.querySelectorAll(`.card[data-a="${r.a}"]`).forEach(c => { c.querySelector('.fav').setAttribute('aria-pressed', marks.fav.has(r.a)); c.querySelector('.own')?.remove(); if (marks.have.has(r.a)) c.insertAdjacentHTML('beforeend', '<span class="own">Have it</span>'); });
  drawAbout();
}

/* the piece in focus: where it comes from, its other colours */
const LINES = i => [i.rl ? `Level ${i.rl}` : i._l > 1 ? `About level ${i._l}` : 'Any level', `item level ${i.il}`, i.p ? `${i.p} pattern` : SOURCE[i.s], i.c && Object.entries(CLASS).filter(([, c]) => i.c & c[0]).map(([n]) => n).join(', ') + ' only', i.set].filter(Boolean).map(esc).join(' · ');
function drawAbout(){
  const box = $('about'), r = focus; box.hidden = !r || tab !== 'looks'; if (box.hidden) return;
  const i = r.items[0], on = SLOTS.find(s => byA.get(outfit.slots[s])?.a === r.a), kin = r.v === undefined ? [] : rows.filter(x => x.v === r.v && x.slot === r.slot), open = box.querySelector('details')?.open;
  const score = suitor(targetSlot(r)); if (score) kin.sort((a, b) => score(a) - score(b));
  box.innerHTML = `<div class="hd">${pic(r)}<div><h2 class="q${i.q}">${esc(i.n)}</h2><p class="note">${esc(r.kind === r.slot ? r.kind : r.kind + ' · ' + r.slot.toLowerCase())} · ${LINES(i)}</p></div><button class="x" type="button" id="ax" aria-label="Close">×</button></div>
    <div class="row"><button class="chip ${on ? '' : 'pri'}" type="button" id="awear">${on ? 'Take off' : 'Wear it'}</button><button class="chip" type="button" id="amore" aria-expanded="${box.classList.contains('open')}">${box.classList.contains('open') ? 'Less' : kin.length > 1 ? `${kin.length} colours` : 'Details'}</button>${chip('Favourite', marks.fav.has(r.a), 'id="afav"')}${chip('Collected', marks.have.has(r.a), 'id="ahave"')}${r.pal.slice(0, 5).map(([h]) => `<button type="button" class="sw" data-h="${esc(h)}" title="Find looks in ${esc(h)}" aria-label="Find looks in ${esc(h)}"><i style="--c:${esc(h)}"></i></button>`).join('')}</div>
    ${kin.length > 1 ? `<div class="minis" aria-label="Same design, other colours">${kin.slice(0, 40).map(x => `<button type="button" data-a="${x.a}" aria-pressed="${x === r}" title="${esc(x.items[0].n)}" aria-label="${esc(x.items[0].n)}">${pic(x)}</button>`).join('')}</div>` : ''}
    <details${open ? ' open' : ''}><summary class="note" style="cursor:pointer;padding:10px 0 0">${r.items.length === 1 ? 'The item with this look' : `All ${r.items.length} items with this look`}</summary><ul>${r.items.map(x => `<li><a class="q${x.q}" href="https://www.wowhead.com/classic/item=${+x.id}">${esc(x.n)}</a><small>${LINES(x)}</small></li>`).join('')}</ul></details>`;
  $('ax').onclick = () => { focus = null; drawAbout(); }; $('amore').onclick = () => { box.classList.toggle('open'); drawAbout(); }; $('awear').onclick = () => on ? takeOff(on) : wear(r);
  $('afav').onclick = () => mark('fav', r); $('ahave').onclick = () => mark('have', r);
  box.querySelectorAll('.sw').forEach(b => b.onclick = () => setExact(b.dataset.h));
  box.querySelectorAll('.minis button').forEach(b => b.onclick = () => { const x = byA.get(+b.dataset.a); if (x !== r){ on ? change(put(outfit.slots, x, on)) : change(put(outfit.slots, x)); focus = x; drawAbout(); } });
}

/* ---------- pictures of whole outfits, worn by your character ---------- */
const snaps = new Map(), queue = []; let snapStage = null, busy = false;
const snapKey = slots => ch().key + '|' + look().join() + '|' + JSON.stringify(slots);
const seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && e.target._slots){ seen.unobserve(e.target); queue.push(e.target); work(); } }, { rootMargin: '120px' });
const watch = (el, slots) => { el._slots = slots; seen.observe(el); };
async function work(){
  if (busy || !stage) return; busy = true;
  try {
    const { Stage } = await import('./viewer.js');
    while (queue.length){
      const el = queue.shift(); if (!el.isConnected) continue;
      const slots = el._slots, k = snapKey(slots);
      if (!snaps.has(k)){
        if (!snapStage){ const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:-900px;top:0;width:330px;height:440px'; document.body.append(h); snapStage = new Stage(h, { capture: true, ratio: 1 }); }
        const c = ch(), lk = look().join(); if (snapStage.now !== c.key + lk){ snapStage.now = c.key + lk; await snapStage.setCharacter(c, look()); }
        const m = moodOf(outfitPalette(slots, byA)); snapStage.setPodium(m.wall, m.wall);
        await snapStage.dress(dressSpec(slots, c, byA)); snapStage.look('card', true); snapStage.frame(.3); snapStage.frame(0);
        snaps.set(k, await new Promise(r => snapStage.renderer.domElement.toBlob(b => r(b && URL.createObjectURL(b)), 'image/webp', .85)));
        if (snaps.size > 240){ const [o, u] = snaps.entries().next().value; URL.revokeObjectURL(u); snaps.delete(o); }
      }
      el.src = snaps.get(k) || ''; el.style.opacity = 1;
      await new Promise(r => setTimeout(r, 8));
    }
  } catch (e) { console.error(e); }
  busy = false;
}
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
/* cards for sets, ideas and saved outfits: el, list of {n, sub, slots, buttons} */
function drawFits(el, list){
  el.innerHTML = list.map((o, i) => { const pal = outfitPalette(o.slots, byA); return `<div class="fit" data-i="${i}" style="--w1:${moodOf(pal).wall}"><button type="button" aria-label="Wear ${esc(o.n)}"><img class="ph" alt="" src="${BLANK}">${strip(pal.map(p => [p.hex, p.w.toFixed(3)]))}<h3>${esc(o.n)}</h3><small>${esc(o.sub || '')}</small></button>${o.more || ''}</div>`; }).join('');
  el.querySelectorAll('.fit').forEach(c => { const o = list[c.dataset.i]; watch(c.querySelector('img'), o.slots); c.firstElementChild.onclick = () => o.go(); });
}
function redrawFits(){ document.querySelectorAll('.fit img').forEach(im => im._slots && watch(im, im._slots)); }

/* ---------- sets ---------- */
const sf = { k: '', c: '', col: new Set() }; let setLimit = 48;
const toSlots = p => { let o = {}; for (const [, a] of Object.entries(p)){ const r = byA.get(a); if (r) o = put(o, r, r.slot === 'One-hand' ? (o['Main hand'] ? 'Off hand' : 'Main hand') : undefined); } return o; };
function buildSets(){
  $('c-sets').innerHTML = `<div class="scroll" id="sk">${['', ...ARMOR].map(k => chip(k || 'All sets', !k, `data-v="${k}"`)).join('')}${clsSelect('scls', '')}</div><div class="scroll" id="scol">${Object.keys(COLORS).map(n => sw(n)).join('')}</div><div class="say"><h2 id="scount"></h2></div>`;
  $('p-sets').innerHTML = `<div class="fits" id="sgrid"></div><button class="big" id="smore" type="button">Show more</button>`;
  $('sk').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; sf.k = b.dataset.v; $('sk').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); setLimit = 48; drawSets(); toTop(); };
  $('scls').onchange = e => { sf.c = e.target.value; setLimit = 48; drawSets(); toTop(); };
  $('scol').onclick = e => { const b = e.target.closest('.sw'); if (!b) return; flip(sf.col, b.dataset.c); b.setAttribute('aria-pressed', sf.col.has(b.dataset.c)); setLimit = 48; drawSets(); toTop(); };
  $('smore').onclick = () => { setLimit += 48; drawSets(); };
}
function drawSets(){
  const L = sets.filter(s => (!sf.k || s.k === sf.k) && (!sf.c || (!s.c || s.c & CLASS[sf.c][0]) && (!s.k || ARMOR.indexOf(s.k) < CLASS[sf.c][1])) && [...sf.col].every(c => s._col.includes(c)) && (!f.text || s.n.toLowerCase().includes(f.text)));
  $('scount').textContent = L.length ? `${L.length} sets, shown on your character` : 'No sets match'; $('smore').hidden = setLimit >= L.length;
  drawFits($('sgrid'), L.slice(0, setLimit).map(s => ({ n: s.n, slots: s._slots, sub: `${Object.keys(s.p).length} pieces · ${s.k || 'Mixed'}${s.l ? ` · level ${s.l}` : ''}`, go(){ const o = { ...outfit.slots }; for (const k of SLOTS) if (!s._slots[k] && !['Main hand', 'Off hand', 'Ranged', 'Back', 'Tabard'].includes(k)) delete o[k]; change({ ...o, ...s._slots }, s.n); outfit.id = undefined; if (sel) choose(null); lookAt('full'); toast(`Wearing ${s.n}`); } })));
}

/* ---------- ideas ---------- */
const plan = { keep: null, scheme: 'match', base: null, armor: '', cls: '', lv: 70, arms: true, head: true, words: [], pal: null, title: '' };
let ideas = [];
function buildIdeas(){
  const worn = SLOTS.filter(s => outfit.slots[s]); if (!plan.keep) plan.keep = new Set(worn.length > 5 ? worn.filter(s => s === 'Chest') : worn);
  const pal = outfitPalette(outfit.slots, byA);
  $('p-ideas').innerHTML = `<div class="plan">
    <div><h3>Keep these pieces</h3>${worn.length ? `<div class="keep">${worn.map(s => `<button type="button" data-s="${s}" aria-pressed="${plan.keep.has(s)}" title="${s}: ${esc(byA.get(outfit.slots[s]).items[0].n)}" aria-label="Keep ${s}">${pic(byA.get(outfit.slots[s]))}</button>`).join('')}</div>` : '<p class="note">Nothing worn yet, so ideas start from a colour.</p>'}</div>
    <div><h3>Colours</h3><div class="row"><input type="color" id="ibase" value="${plan.base || pal[0]?.hex || '#8a2f2a'}" aria-label="Main colour">${Object.entries(SCHEMES).map(([k, [n]]) => chip(n, plan.scheme === k, `data-k="${k}"`)).join('')}</div></div>
    <div><h3>Limits</h3><div class="row"><select id="iarm" aria-label="Armor type"><option value="">Any armor</option>${ARMOR.map(a => `<option${a === plan.armor ? ' selected' : ''}>${a}</option>`).join('')}</select>${clsSelect('icls', plan.cls)}<label class="chip">Up to level <input type="number" id="ilv" min="1" max="70" value="${plan.lv}" style="height:32px;width:64px"></label>${chip('With weapons', plan.arms, 'id="iw"')}${chip('With helm', plan.head, 'id="ih"')}</div></div>
    <div class="ask" id="askrow" hidden><input id="iask" maxlength="200" placeholder="Or describe it: a frost mage who raids in rags" aria-label="Describe an outfit"><button type="button" class="chip" id="iaskgo" style="height:44px">Ask Claude</button></div>
    <button type="button" class="chip pri" id="igo" style="justify-self:start;height:48px;padding:0 24px;border-radius:12px">Make six outfits</button></div>
    <p class="note" id="inote" style="margin-bottom:10px" hidden></p><div class="fits" id="igrid"></div>`;
  $('p-ideas').querySelectorAll('.keep button').forEach(b => b.onclick = () => { flip(plan.keep, b.dataset.s); b.setAttribute('aria-pressed', plan.keep.has(b.dataset.s)); });
  $('p-ideas').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { plan.scheme = b.dataset.k; $('p-ideas').querySelectorAll('[data-k]').forEach(c => c.setAttribute('aria-pressed', c === b)); });
  $('ibase').oninput = e => { plan.base = e.target.value; }; $('iarm').onchange = e => { plan.armor = e.target.value; }; $('icls').onchange = e => { plan.cls = e.target.value; };
  $('ilv').oninput = e => { plan.lv = Math.max(1, Math.min(70, +e.target.value || 70)); };
  for (const [id, k] of [['iw', 'arms'], ['ih', 'head']]) $(id).onclick = e => { plan[k] = !plan[k]; e.currentTarget.setAttribute('aria-pressed', plan[k]); };
  $('igo').onclick = () => { plan.pal = null; plan.words = []; plan.title = ''; $('inote').hidden = true; makeIdeas(); };
  $('iaskgo').onclick = askClaude; $('iask').onkeydown = e => { if (e.key === 'Enter') askClaude(); };
  if (ask) $('askrow').hidden = false;
  showIdeas();
}
function makeIdeas(){
  const keepSlots = Object.fromEntries(Object.entries(outfit.slots).filter(([s]) => plan.keep.has(s))), kept = outfitPalette(keepSlots, byA);
  const base = lab(plan.base || kept[0]?.hex || outfitPalette(outfit.slots, byA)[0]?.hex || '#8a2f2a'), target = plan.pal || scheme(plan.scheme, base), accents = target.slice(1), used = new Map();
  const pool = {}; for (const r of rows){ if (r.fb || !r.pal.length || !wearable(r, plan.cls)) continue; const l = Math.min(...r.items.map(i => i._l)); if (l > plan.lv) continue; if (plan.armor && ARMOR.includes(r.kind) && r.kind !== plan.armor) continue; (pool[r.slot] ||= []).push(r); }
  const lvl = r => Math.max(...r.items.filter(i => i._l <= plan.lv).map(i => i._l)), top = r => Math.max(...r.items.map(i => i.q));
  const order = ['Chest', 'Shoulder', 'Legs', ...(plan.head ? ['Head'] : []), 'Hands', 'Feet', 'Waist', 'Back', 'Wrist', ...(plan.arms ? ['Main hand', 'Off hand'] : [])];
  ideas = [];
  for (let n = 0; n < 6; n++){
    let slots = { ...keepSlots };
    for (const s of order){
      if (slots[s]) continue;
      const main = byA.get(slots['Main hand']); if (s === 'Off hand' && (!main || main.slot === 'Two-hand')) continue;
      const list = (RAW[s] || [s]).flatMap(q => pool[q] || []); if (!list.length) continue;
      const own = outfitPalette(slots, byA, 5), pal = [...target, ...own.map(p => ({ ...p, w: p.w * .5 }))], fam = suitor(s, slots), lead = byA.get(slots.Chest), trim = ['Waist', 'Hands', 'Feet', 'Back', 'Wrist'].includes(s);
      let best = null, bs = 1e9;
      for (const r of list){
        let v = distance(r, pal) + Math.random() * (s === 'Chest' ? 9 : 5) + (used.get(r.a) || 0) * 9;
        if (fam && Object.keys(slots).length) v += Math.min(0, fam(r) - distance(r, outfitPalette({}, byA).length ? own : own)) * .6;     // set-mates pull together
        if (accents.length && trim) v -= Math.max(0, 8 - Math.min(...accents.map(a => nearColour(r, a.l))) * .3);
        if (lead && s !== 'Chest'){ v += Math.abs(lvl(r) - lvl(lead)) * .13 + Math.abs(top(r) - top(lead)) * 1.4; if (ARMOR.includes(r.kind) && r.kind !== lead.kind) v += 3; }
        if (r.kind === 'Fishing pole' || r.kind === 'Misc' && s !== 'Off hand' || r._fun) v += 30;      // no bunny ears unless asked for
        if (plan.words.length && plan.words.some(w => r._txt.includes(w))) v -= 7;
        if (v < bs){ bs = v; best = r; }
      }
      if (best){ slots = put(slots, best, s); used.set(best.a, (used.get(best.a) || 0) + 1); }
    }
    ideas.push(slots);
  }
  showIdeas();
}
/* a plain name for an outfit's colours: greys by lightness, the rest by hue */
const HUES = Object.entries(COLORS).filter(([n]) => !['white', 'silver', 'grey', 'black'].includes(n)).map(([n, h]) => [n, lab(h)]);
const nameOf = l => {
  if (chroma(l) < 9 || l[0] < 9) return l[0] < 26 ? 'black' : l[0] < 58 ? 'grey' : l[0] < 82 ? 'silver' : 'white';
  let b = '', d = 1e9; for (const [n, c] of HUES){ const h = Math.abs(hue(l) - hue(c)) % 360, x = Math.min(h, 360 - h) + Math.abs(l[0] - c[0]) * (n === 'brown' || n === 'orange' || n === 'gold' ? .7 : .25); if (x < d){ d = x; b = n; } }
  return b;
};
const colourName = pal => [...new Set([...pal].sort((a, b) => b.w * (5 + chroma(b.l)) - a.w * (5 + chroma(a.l))).map(p => nameOf(p.l)))].slice(0, 2).join(' and ').replace(/^./, c => c.toUpperCase());
function showIdeas(){
  if (!$('igrid')) return;
  drawFits($('igrid'), ideas.map((slots, i) => ({ n: plan.title ? `${plan.title} ${i + 1}` : colourName(outfitPalette(slots, byA)), slots, sub: byA.get(slots.Chest)?.items[0].n || '', go(){ change({ ...(outfit.slots.Shirt ? { Shirt: outfit.slots.Shirt } : {}), ...slots }, plan.title || colourName(outfitPalette(slots, byA))); outfit.id = undefined; if (sel) choose(null); lookAt('full'); toast('Wearing this idea. Undo brings your old outfit back.'); } })));
}
let ask = null;
async function askClaude(){
  const q = $('iask').value.trim(); if (!q || !ask) return;
  const b = $('iaskgo'), note = $('inote'); b.disabled = true; b.textContent = 'Thinking…'; note.hidden = true;
  try {
    const r = await ask.json(`You style World of Warcraft Classic transmog outfits. Turn this request into a search plan: ${JSON.stringify(q)}\nReply with JSON only: {"name": a short outfit name, "colours": 3 or 4 hex colours from most to least used, realistic for painted fantasy armor (muted rather than neon), "armor": "Cloth"|"Leather"|"Mail"|"Plate"|"", "class": "Warrior"|"Paladin"|"Hunter"|"Rogue"|"Priest"|"Shaman"|"Mage"|"Warlock"|"Druid"|"", "words": up to 12 lowercase words likely to be in fitting item names (materials, themes, creatures), "note": one plain sentence on the idea}`, { modelTier: 'default' });
    const hex = (r?.colours || []).filter(h => /^#[0-9a-f]{6}$/i.test(h)).slice(0, 4); if (!hex.length) throw new Error('empty');
    plan.pal = hex.map((h, i) => ({ hex: h, l: lab(h), w: [.5, .25, .15, .1][i] })); plan.words = (r.words || []).map(w => String(w).toLowerCase()).filter(w => /^[a-z' -]{3,20}$/.test(w)); plan.title = String(r.name || '').slice(0, 40);
    if (ARMOR.includes(r.armor)) plan.armor = $('iarm').value = r.armor; if (CLASS[r.class]) plan.cls = $('icls').value = r.class;
    plan.keep.clear(); $('p-ideas').querySelectorAll('.keep button').forEach(x => x.setAttribute('aria-pressed', false));
    makeIdeas(); if (r.note){ note.textContent = String(r.note).slice(0, 220); note.hidden = false; }
  } catch (e) { if (e?.code === 'not_granted'){ ask = null; $('askrow').hidden = true; } else { note.textContent = e?.code === 'rate_limited' ? 'Claude is busy right now. Try again in a minute.' : 'That did not work. Try other words, or make outfits from a colour.'; note.hidden = false; } }
  b.disabled = false; b.textContent = 'Ask Claude';
}

/* ---------- saved outfits: your account when available, else this browser ---------- */
let db = null, uid = null, storeNote = 'Outfits are saved in this browser.';
const col = () => db.collection('data/users/' + uid + '/outfits'), markDoc = () => db.collection('data/users/' + uid + '/marks').doc('looks');
function buildSaved(){
  $('p-saved').innerHTML = `<div class="say"><h2>${saved.length ? `${saved.length} saved outfit${saved.length > 1 ? 's' : ''}` : 'No saved outfits yet'}</h2><button class="chip" type="button" id="snew">Start a new outfit</button></div>
    <p class="note">${esc(storeNote)}</p><div class="fits" id="vgrid" style="margin:14px 0"></div>${saved.length ? '' : '<p class="empty">Dress your character, give the outfit a name and press Save. It appears here, worn by your character.</p>'}
    <div class="plan"><div><h3>Open a shared outfit</h3><div class="ask"><input id="code" placeholder="Paste an outfit code or link" aria-label="Outfit code or link" autocomplete="off"><button class="chip" type="button" id="codego" style="height:44px">Open</button></div></div></div>`;
  $('snew').onclick = () => { change({}, ''); outfit = { name: '', slots: {} }; drawOutfit(); toast('Fresh start. Undo brings the old outfit back.'); };
  $('codego').onclick = () => readCode($('code').value) || toast('That code has no outfit in it'); $('code').onkeydown = e => { if (e.key === 'Enter') $('codego').click(); };
  drawFits($('vgrid'), saved.map(o => ({ n: o.name || 'Untitled', slots: Object.fromEntries(Object.entries(o.slots || {}).filter(([, a]) => byA.has(a))), sub: `${Object.keys(o.slots || {}).length} pieces`, more: `<div class="row"><button type="button" class="chip" data-del="${esc(o.id)}">Delete</button></div>`, go(){ change({ ...o.slots }, o.name || ''); outfit.id = o.id; keep(); if (sel) choose(null); toast(`Wearing ${o.name || 'your outfit'}`); } })));
  $('p-saved').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (b.dataset.sure !== '1'){ b.dataset.sure = '1'; b.textContent = 'Really delete?'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Delete'; }, 3000); return; }
    const id = b.dataset.del; if (outfit.id === id) outfit.id = undefined;
    if (db){ try { await col().doc(id).delete(); } catch { toast('Could not delete'); } } else { saved = saved.filter(x => x.id !== id); ls.set('ftl.outfits', saved); buildSaved(); }
  });
}
async function save(copy){
  if (!Object.keys(outfit.slots).length) return toast('Add a piece first');
  const id = !copy && outfit.id || 'o' + Date.now().toString(36), rec = { name: outfit.name || colourName(outfitPalette(outfit.slots, byA)), slots: { ...outfit.slots }, at: Date.now() };
  outfit.id = id; if (!outfit.name){ outfit.name = rec.name; $('oname').value = rec.name; } keep();
  if (db){ try { await col().doc(id).set(rec); toast('Saved'); } catch { toast('Could not save'); } }
  else { saved = [{ id, ...rec }, ...saved.filter(x => x.id !== id)]; ls.set('ftl.outfits', saved); toast('Saved in this browser'); if (tab === 'saved') buildSaved(); }
}
$('osave').onclick = () => save();
async function connect(){
  saved = ls.get('ftl.outfits', []); const m = ls.get('ftl.marks', {}); (m.fav || []).forEach(a => marks.fav.add(a)); (m.have || []).forEach(a => marks.have.add(a));
  window.claude?.use?.('sample').then(s => { ask = s; if (s && $('askrow')) $('askrow').hidden = false; }, () => {});
  window.claude?.use?.('downloads').then(d => { dl = d; }, () => {});
  try {
    const [d, u] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]); if (!d || !u) return;
    const me = await u.id(); if (!me) return; db = d; uid = me; storeNote = 'Outfits are saved to your account.';
    markDoc().get().then(s => { const v = s.data?.(); if (v){ for (const k of ['fav', 'have']) (v[k] || []).forEach(a => marks[k].add(a)); if (tab === 'looks') draw(); } }).catch(() => {});
    col().orderBy('at', 'desc').onSnapshot(snap => {
      saved = snap.docs.map(s => ({ id: s.id, ...s.data() }));
      const local = ls.get('ftl.outfits', []);
      if (local.length && !snap.metadata?.fromCache){ local.forEach(o => { if (!saved.some(x => x.id === o.id)) col().doc(o.id).set({ name: o.name, slots: o.slots, at: o.at }).catch(() => {}); }); ls.set('ftl.outfits', []); }   // move browser-only outfits over once
      if (tab === 'saved' && ready) buildSaved();
    }, () => {});
  } catch {}
}

/* ---------- sharing ---------- */
let dl = null;
const code = () => `fit-${ch().key.replace('-', '')}` + SLOTS.map((s, i) => outfit.slots[s] ? '-' + String.fromCharCode(97 + i) + Number(outfit.slots[s]).toString(36) : '').join('');
function readCode(text){
  const m = /fit-([a-z]+)([mf])((?:-[a-n][0-9a-z]+)+)/.exec(text || ''); if (!m) return false;
  const slots = {}; for (const p of m[3].slice(1).split('-')){ const a = parseInt(p.slice(1), 36), s = SLOTS[p.charCodeAt(0) - 97]; if (byA.has(a)) slots[s] = a; }
  if (!Object.keys(slots).length) return false;
  if (RACES.some(([k]) => k === m[1])){ who.race = m[1]; who.sex = m[2]; }
  change(slots, 'Shared outfit'); outfit.id = undefined; setCharacter(); toast('Opened the shared outfit'); return true;
}
addEventListener('hashchange', () => ready && readCode(location.hash));
const copy = async (t, m) => { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('Copying was blocked by the browser'); } };
const worn = () => SLOTS.filter(s => byA.get(outfit.slots[s])).map(s => [s, byA.get(outfit.slots[s])]);
function takePhoto(){
  if (!stage) return;
  const w = 1200, h = 1500, wall = getComputedStyle(document.documentElement).getPropertyValue('--wall').trim() || '#27464a', c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const tone = (k, a) => { x.fillStyle = wall; x.fill(); x.fillStyle = k; x.globalAlpha = a; x.fill(); x.globalAlpha = 1; };
  const L = worn(), names = L.map(([, r]) => r.items[0].n), body = h - 250;
  x.beginPath(); x.rect(0, 0, w, h); tone('#000', 0);
  x.beginPath(); x.roundRect(210, 90, 780, body, [390, 390, 0, 0]); tone('#fff', .13); x.save(); x.clip(); x.beginPath(); x.rect(210, 90, 34, body); tone('#000', .1); x.restore();
  x.beginPath(); x.rect(0, body - 60, w, h); tone('#000', .3);
  const cover = stage.cover; stage.cover = 0; x.drawImage(stage.shot(w, body + 60, /^(back|cape)$/.test(stage.view) ? 'back' : 'full'), 0, 0); stage.cover = cover;
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '600 64px Grenze, Georgia, serif'; x.fillText(outfit.name || 'My outfit', w / 2, h - 158, w - 120);
  x.font = '400 26px "Alegreya Sans", sans-serif'; x.globalAlpha = .88; let line = '', y = h - 112; for (const n of names){ const t = line ? line + '  ·  ' + n : n; if (x.measureText(t).width > w - 130){ x.fillText(line, w / 2, y); y += 34; line = n; if (y > h - 40) break; } else line = t; } if (y <= h - 40) x.fillText(line, w / 2, y); x.globalAlpha = 1;
  $('phimg').src = c.toDataURL('image/png'); $('phnote').innerHTML = dl ? '<button class="lb" type="button" id="phsave">Save picture</button>' : touch.matches ? 'Press and hold the picture to save it.' : 'Right-click the picture to save it.';
  if (dl) $('phsave').onclick = () => c.toBlob(async b => { try { await dl.save({ filename: (outfit.name || 'outfit').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.png', data: b }); toast('Picture saved'); } catch { toast('The picture was not saved'); } }, 'image/png');
  $('photo').showModal();
}
$('phx').onclick = () => $('photo').close();

/* ---------- panels over the room ---------- */
const MOVES = [['Stand', 'stand'], ['Ready to fight', 'ready'], ['Walk', 'walk'], ['Run', 'run'], ['Sit', 'sit'], ['Kneel', 'kneel'], ['Dance', 'dance']], ACTS = [['Attack', 'attack'], ['Cast', 'cast'], ['Wave', 'wave'], ['Cheer', 'cheer'], ['Bow', 'bow'], ['Flex', 'flex'], ['Roar', 'roar'], ['Point', 'point'], ['Laugh', 'laugh'], ['Applaud', 'applaud'], ['Salute', 'salute'], ['Talk', 'talk']];
let sheet = null, fresh = false;
const SHEETS = {
  who(){
    const c = ch(), l = look();
    return ['Character', `<div class="races">${['m', 'f'].map((x, j) => RACES.map(([k, n], i) => `<button type="button" data-r="${k}" data-x="${x}" aria-pressed="${who.race === k && who.sex === x}" style="background-position:${i / 7 * 100}% ${j * 100}%" title="${n} ${j ? 'female' : 'male'}" aria-label="${n} ${j ? 'female' : 'male'}"></button>`).join('')).join('')}</div>
      ${c.options.map((o, i) => { if (o.hide) return ''; const dots = o.ch.every(q => q.s);
        return `<div class="opt"><span>${esc(o.n)}</span>${dots ? `<div class="dots">${o.ch.map((q, j) => `<button type="button" data-o="${i}" data-j="${j}" aria-pressed="${l[i] === j}" aria-label="${esc(o.n)} ${j + 1}"><i style="--c:${q.s[1] ? `linear-gradient(135deg,${q.s[0]} 50%,${q.s[1]} 50%)` : q.s[0]}"></i></button>`).join('')}</div>` : `<div class="step"><button type="button" data-o="${i}" data-d="-1" aria-label="Previous ${esc(o.n)}">‹</button><span>${esc(o.ch[l[i]].n || `${l[i] + 1} of ${o.ch.length}`)}</span><button type="button" data-o="${i}" data-d="1" aria-label="Next ${esc(o.n)}">›</button></div>`}</div>`; }).join('')}
      <div class="row" style="margin-top:10px"><button class="chip" type="button" data-rnd>Surprise me</button><button class="chip" type="button" data-def>Start over</button></div>`];
  },
  moves(){ return ['Moves', `<div class="row">${MOVES.map(([n, k]) => chip(n, k === 'ready' ? stage?.pose.startsWith('ready') : stage?.pose === k, `data-p="${k}"`)).join('')}</div><p class="note" style="margin:12px 0 6px">Once</p><div class="row">${ACTS.map(([n, k]) => chip(n, 0, `data-act="${k}"`)).join('')}</div>`]; },
  light(){ return ['Light', `<div class="row">${Object.entries(lights).map(([k, l]) => chip(l.name, prefs.light === k, `data-l="${k}"`)).join('')}</div>`]; },
  share(){ const ids = worn().map(([, r]) => +r.items[0].id); return ['Share this outfit', ids.length ? `<div class="row"><button class="chip" type="button" data-sh="photo">Take a photo</button><button class="chip" type="button" data-sh="link">Copy link</button><button class="chip" type="button" data-sh="code">Copy code</button><button class="chip" type="button" data-sh="list">Copy item list</button><button class="chip" type="button" data-sh="copy">Save as a copy</button><button class="chip" type="button" data-sh="macro">Copy try-on command</button></div><p class="note" style="margin-top:12px">Paste the try-on command into the game’s chat to see the outfit in the dressing room there. It has not been tested in WoW Forever yet. The link opens for people who can open this page.</p>` : '<p class="note">Dress your character first.</p>']; },
};
let lights = {};
function openSheet(k){
  sheet = sheet === k ? null : k; $('sheet').hidden = !sheet;
  document.querySelectorAll('#tools [data-s]').forEach(b => b.setAttribute('aria-expanded', b.dataset.s === sheet));
  if (k === 'who' && !fresh || !sheet) dressStage(outfit.slots);
  if (!sheet){ if (stage){ stage.cover = 0; lookAt(k === 'who' ? 'full' : stage.view || 'full'); } return; }
  const [t, html] = SHEETS[sheet](), y = $('sheet').scrollTop; $('sheet').innerHTML = `<div><h2>${t}</h2><button class="x" type="button" aria-label="Close" data-close>×</button></div>${html}`; $('sheet').scrollTop = y;
  const c = getComputedStyle($('sheet')).position === 'fixed' ? 0 : $('sheet').offsetHeight / $('room').offsetHeight;
  if (stage && (Math.abs((stage.cover || 0) - c) > .02 || sheet === 'who' && !fresh)){ stage.cover = c; lookAt(sheet === 'who' ? 'head' : /^(back|cape)$/.test(stage.view) ? stage.view : 'full'); }
}
const redoSheet = () => { const k = sheet; if (k){ sheet = null; fresh = true; openSheet(k); fresh = false; } };
$('tools').onclick = e => { const b = e.target.closest('[data-s]'); if (b) openSheet(b.dataset.s); };
$('sheet').onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
  if ('close' in d) return openSheet(sheet);
  if (d.r){ who.race = d.r; who.sex = d.x; setCharacter(); return redoSheet(); }
  const l = look(), c = ch(), head = o => !/Skin/.test(c.options[o].n);
  if (d.o){ const i = +d.o, n = c.options[i].ch.length; l[i] = d.d ? (l[i] + +d.d + n) % n : +d.j; setCharacter(); if (stage && (stage.view === 'head') !== head(i)) lookAt(head(i) ? 'head' : 'full'); return redoSheet(); }
  if ('rnd' in d){ c.options.forEach((o, i) => { if (!o.hide) l[i] = Math.floor(Math.random() * o.ch.length); }); setCharacter(); return redoSheet(); }
  if ('def' in d){ delete looks[c.key]; setCharacter(); return redoSheet(); }
  if (d.p){ if (stage){ stage.setPose(d.p === 'ready' ? readyPose(outfit.slots, byA) : d.p); if (stage.view && stage.view !== 'full') lookAt('full'); } return redoSheet(); }
  if (d.act){ if (stage) stage.act(d.act === 'attack' ? (byA.get(outfit.slots['Main hand'])?.slot === 'Two-hand' ? 'attack2h' : 'attack1h') : d.act); return; }
  if (d.l){ prefs.light = d.l; stage?.setLight(d.l); ls.set('ftl.prefs', prefs); return redoSheet(); }
  if (d.sh === 'photo') takePhoto(); if (d.sh === 'copy') save(true);
  if (d.sh === 'link') copy(`${HOME}#${code()}`, 'Link copied'); if (d.sh === 'code') copy(code(), 'Code copied');
  if (d.sh === 'list') copy((outfit.name ? outfit.name + '\n' : '') + worn().map(([s, r]) => `${s}: ${r.items.map(i => i.n).join(' / ')}`).join('\n'), 'Item list copied');
  if (d.sh === 'macro') copy(`/run for _,i in pairs{${worn().map(([, r]) => +r.items[0].id).join(',')}}do DressUpItemLink("item:"..i)end`, 'Try-on command copied');
};
const ARMS = { drawn: 'Drawn', sheathed: 'Sheathed', hidden: 'Hidden' };
const showArms = () => { $('arms').lastElementChild.textContent = ARMS[prefs.weapons]; stage?.setWeapons(prefs.weapons); };
$('arms').onclick = () => { const k = Object.keys(ARMS); prefs.weapons = k[(k.indexOf(prefs.weapons) + 1) % 3]; ls.set('ftl.prefs', prefs); showArms(); };

/* ---------- character ---------- */
async function setCharacter(){
  ls.set('ftl.who', who); look(); ls.set('ftl.looks', looks);
  if (!stage) return;
  const slow = setTimeout(() => { $('msg').hidden = false; $('msg').textContent = 'Changing character…'; }, 250);
  try { const sl = { ...outfit.slots }; if (sheet === 'who') delete sl.Head; stage.outfit = dressSpec(sl, ch(), byA, sel === 'Ranged'); await stage.setCharacter(ch(), [...look()]); } catch (e) { console.error(e); toast('That character did not load. Try again.'); }
  clearTimeout(slow); $('msg').hidden = true; redrawFits();
}

/* ---------- tabs ---------- */
function setTab(t){
  if (tab === t && !$('p-' + t).hidden) return; tab = t; keep();
  for (const k of ['looks', 'sets', 'ideas', 'saved']){ $('p-' + k).hidden = k !== t; $('t-' + k).setAttribute('aria-selected', k === t); if ($('c-' + k)) $('c-' + k).hidden = k !== t; }
  if (!ready) return;
  if (t === 'looks') apply(); if (t === 'sets') drawSets(); if (t === 'ideas'){ plan.keep = null; buildIdeas(); if (!ideas.length) makeIdeas(); } if (t === 'saved') buildSaved();
  toTop(true);
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) setTab(b.id.slice(2)); };
$('tabs').onkeydown = e => { if (!/^Arrow(Left|Right)$/.test(e.key)) return; const k = ['looks', 'sets', 'ideas', 'saved'], n = k[(k.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 3)) % 4]; setTab(n); $('t-' + n).focus(); };
addEventListener('keydown', e => {
  if (e.key === 'Escape' && sheet) return openSheet(sheet);
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === '/'){ e.preventDefault(); $('q').focus(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z'){ e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); }
});

/* ---------- start ---------- */
async function fetchData(){
  const res = await fetch('data.json'); if (!res.ok) throw new Error('data'); const parts = [], rd = res.body.getReader(); let got = 0;
  for (;;){ const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('count').textContent = `Loading the library… ${(got / 1048576).toFixed(1)} MB`; }
  return JSON.parse(await new Blob(parts).text());
}
/* about 30% of items have no required level in the game data: take the usual one for their item level */
function levels(data){
  const by = {}; for (const r of data) for (const i of r.items) if (i.rl) (by[i.il] ||= []).push(i.rl);
  const med = {}; for (const [il, a] of Object.entries(by)) med[il] = a.sort((x, y) => x - y)[a.length >> 1];
  const ils = Object.keys(med).map(Number), near = il => med[ils.reduce((b, x) => Math.abs(x - il) < Math.abs(b - il) ? x : b, ils[0])];
  for (const r of data) for (const i of r.items) i._l = i.rl || (i.il <= 1 ? 1 : Math.max(1, Math.min(70, med[i.il] ?? near(i.il))));
}
async function start(d){
  Object.assign(who, ls.get('ftl.who', {})); Object.assign(looks, ls.get('ftl.looks', {})); Object.assign(prefs, ls.get('ftl.prefs', {})); showArms(); buildFilters(); connect();
  try {
    const [data, st, idx] = await Promise.all([fetchData(), fetch('sets.json').then(r => r.json()), fetch('chars/index.json').then(r => r.json())]);
    levels(data); chars = idx.chars; sets = st;
    const twin = new Map();                       // looks identical to the eye are one entry; every id still opens it
    for (const r of data){ const t = r.x !== undefined && twin.get(r.x); if (t){ t.items.push(...r.items); byA.set(r.a, t); } else { if (r.x !== undefined) twin.set(r.x, r); rows.push(r); byA.set(r.a, r); } }
    for (const r of rows){ r.items.sort((a, b) => b.q - a.q || b.il - a.il); r._fun = r.items.every(i => i.il <= 1 && i.q > 0) || /bunny|chef|costume|party|lunar|winter hat|pumpkin|tuxedo|wedding|flower|lantern|fish/i.test(r.items[0].n); r._txt = (r.items.map(i => i.n + ' ' + (i.set || '')).join(' ') + ' ' + r.kind + ' ' + r.slot).toLowerCase(); }
    for (const s of SLOTS) plain[s] = rows.find(r => (RAW[s] || [s]).includes(r.slot) && !r.fb && r.items[0].q > 0);
  } catch (e) { console.error(e); $('count').textContent = 'The library did not load. Reload the page to try again.'; $('msg').hidden = true; return; }
  for (const s of sets){ s._rows = Object.values(s.p).map(a => byA.get(a)).filter(Boolean); s._slots = toSlots(s.p); const c = {}; for (const r of s._rows) for (const k of r.col) c[k] = (c[k] || 0) + 1; s._col = Object.keys(c).filter(k => c[k] >= s._rows.length * .4); for (const r of s._rows) (r._sets ||= []).push(s); }
  ready = true; buildSets();
  outfit = d?.outfit || ls.get('ftl.current', null) || { name: '', slots: {} }; outfit.slots ||= {}; outfit.name ||= '';
  if (!Object.keys(outfit.slots).length && !outfit.name){ const s = sets.find(x => x.n === "Warlord's Threads") || sets[0]; outfit = { name: s.n, slots: { ...s._slots } }; }     // first visit: start dressed
  if (!readCode(location.hash)) drawOutfit();
  if (d?.tab && d.tab !== 'looks') setTab(d.tab); else apply();
  try {
    const V = await import('./viewer.js'); lights = V.LIGHTS;
    stage = new V.Stage($('view'), { touch: 'pan-y' }); window.stage = stage; stage.renderer.domElement.style.touchAction = 'pan-y';
    stage.setLight(prefs.light); stage.weapons = prefs.weapons; $('view').addEventListener('pointerdown', () => { if (sheet) openSheet(sheet); });
    const m = getComputedStyle(document.documentElement).getPropertyValue('--wall').trim(); stage.setPodium(m, m);
    await setCharacter(); stage.renderer.domElement.classList.add('in'); work();
  } catch (e) { console.error(e); $('msg').hidden = false; $('msg').textContent = 'The 3D room needs WebGL, which is not available here.'; }
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
addEventListener('claude:export', e => e.detail.setRows('#grid', shown.map(r => ({ Look: r.items[0].n, Slot: r.slot, Type: r.kind, Colours: r.col.join(', '), Items: r.items.map(i => i.n).join('; ') }))));
