// The 3D dressing room: one living character on a stage, dressed in library looks.
//   const s = new Stage(hostElement); await s.setCharacter(charRecord, look); await s.dress(outfitSpec)
// Characters come from scripts/characters.py (bones, skin weights, the game's animations, every look option).
// Item models live in bundles (models/b<N>.json = {key: glTF}); armor paint in dress/d<N>.webp sheets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* light added on top of whatever is behind, the page included (so glows have no dark edge on a clear canvas) */
const GLOW = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false, side: THREE.DoubleSide };

/* ---------- loading ---------- */
const cache = new Map();
function once(key, make){
  if (!cache.has(key)) cache.set(key, make().catch(e => { cache.delete(key); throw e; }));
  return cache.get(key);
}
const json = url => once(url, async () => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); });
const picture = uri => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = uri; });
// the page host may block fetch() of data: addresses, which GLTFLoader uses for embedded files: decode those here instead
const inline = parser => {
  parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
  parser.loadBuffer = async i => bytes(parser.json.buffers[i].uri.split(',')[1]).buffer;
  return { name: 'inline' };
};
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

// small least-recently-used store for things that hold memory
class Lru {
  constructor(n, drop){ this.n = n; this.m = new Map(); this.drop = drop; }
  get(k){ const v = this.m.get(k); if (v !== undefined){ this.m.delete(k); this.m.set(k, v); } return v; }
  set(k, v){ this.m.set(k, v); if (this.m.size > this.n){ const [o, w] = this.m.entries().next().value; this.m.delete(o); this.drop?.(w); } return v; }
}

/* armor paint: a cell of a dressing sheet (512 px cells, 4 x 4 per sheet) */
const CELL = 512, SHEET = 4;
const cells = new Lru(160), sheets = new Lru(60);
function cell([s, c]){
  const k = s + ':' + c;
  return cells.get(k) || cells.set(k, (async () => {
    const blob = await (sheets.get(s) || sheets.set(s, fetch(`dress/d${s}.webp`).then(r => { if (!r.ok) throw new Error('sheet'); return r.blob(); })));
    return createImageBitmap(blob, (c % SHEET) * CELL, Math.floor(c / SHEET) * CELL, CELL, CELL);
  })());
}

const gltf = new GLTFLoader().register(inline);
const models = new Lru(80);
export function itemModel(bundle, key){
  return models.get(key) || models.set(key, (async () => {
    const b = await json(`models/b${bundle}.json`);
    if (!b[key]) throw new Error('no model ' + key);
    // textures are shared per bundle: "#img:<hash>" points into b._img
    const text = JSON.stringify(b[key], (k, v) => k === 'uri' && typeof v === 'string' && v.startsWith('#img:') ? b._img[v.slice(5)] : v);
    const g = await gltf.parseAsync(text, '');
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.map) m.map.anisotropy = 8;
      if (m.userData?.additive) o.material = new THREE.MeshBasicMaterial({ map: m.map, ...GLOW });
      else { m.roughness = .62; m.metalness = .12; m.envMapIntensity = .8; o.castShadow = o.receiveShadow = true; }
    });
    return g.scene;
  })());
}

/* ---------- characters ---------- */
// variant shown when nothing chooses one: ears and faces use 2, jewellery-like groups stay off
const GROUP_DEFAULT = { 7: 2, 32: 2, 16: 0, 17: 0, 34: 0, 35: 0, 36: 0, 37: 0, 38: 0, 39: 0, 51: 0 };

function readClips(pack, rest){
  const buf = bytes(pack.bin).buffer, out = {};
  for (const [name, c] of Object.entries(pack.clips)){
    const tracks = c.tr.map(([bone, ch, n, off]) => {
      const t = Float32Array.from(new Uint16Array(buf, off, n), v => v / 1000);
      const o = off + Math.ceil(n * 2 / 4) * 4, id = 'b' + bone;
      if (ch === 'r') return new THREE.QuaternionKeyframeTrack(id + '.quaternion', t, Float32Array.from(new Int16Array(buf, o, n * 4), v => v / 32767));
      const v = new Float32Array(buf, o, n * 3).slice();
      if (ch === 't') for (let i = 0; i < v.length; i++) v[i] += rest[bone][1 + i % 3];      // moves are relative to the joint
      return new THREE.VectorKeyframeTrack(id + (ch === 't' ? '.position' : '.scale'), t, v);
    });
    out[name] = { clip: new THREE.AnimationClip(name, c.dur, tracks), speed: c.speed };
  }
  return out;
}

async function readBody(key){
  const j = await json(`chars/${key}.json`);
  return once('body:' + key, async () => {
    const un = (b, lo, hi) => { const q = new Uint16Array(b.buffer), k = lo.length, o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = lo[i % k] + q[i] / 65535 * (hi[i % k] - lo[i % k]); return o; };
    const pos = new THREE.BufferAttribute(un(bytes(j.pos), j.lo, j.hi), 3), uv = new THREE.BufferAttribute(un(bytes(j.uv), j.ulo, j.uhi), 2);
    const nor = new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(j.nor).buffer), v => v / 127), 3);
    const si = new THREE.BufferAttribute(bytes(j.si), 4), sw = new THREE.BufferAttribute(bytes(j.sw), 4, true);
    const idx = new Uint16Array(bytes(j.idx).buffer), img = {};
    await Promise.all(Object.entries(j.img).map(async ([f, u]) => { try { img[f] = await picture(u); } catch {} }));
    const parts = j.parts.map(p => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', uv); g.setAttribute('skinIndex', si); g.setAttribute('skinWeight', sw);
      g.setIndex(new THREE.BufferAttribute(idx.subarray(p.s, p.s + p.n), 1));
      return { ...p, geo: g };
    });
    return { j, parts, img, clips: readClips(j.anim, j.bones) };
  });
}

const tex = (src, srgb = true) => {
  const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
};
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// blend modes of the game's texture layers
const BLEND = { 4: 'multiply', 6: 'overlay', 7: 'screen' };

/* Everything a chosen look switches on: body parts and textures, honouring choices that depend on another choice. */
export function resolveLook(ch, look){
  const geo = {}, mat = {};
  const meets = d => !d || look[d[0]] === d[1];
  ch.options.forEach((o, i) => {
    const c = o.ch[look[i]]; if (!c) return;
    for (const [g, v, d] of c.g || []) if (meets(d)) geo[g] = v;
    for (const [t, f, d] of c.x || []) if (meets(d)) mat[t] = f;
  });
  return { geo, mat };
}

/* ---------- lights ---------- */
export const LIGHTS = {
  studio:    { name: 'Studio',    hemi: [0xffffff, 0x8a8078, 1.25], key: [0xfff3e2, 2.3, [2.2, 3.4, 1.7]], rim: [0xcfdcff, 1.5, [-2.4, 2.6, -1.8]], env: .55, exp: 1 },
  day:       { name: 'Daylight',  hemi: [0xdcebff, 0x9a8a62, 1.5],  key: [0xfff0c9, 3.0, [1.6, 3.6, 2.2]], rim: [0xbfd8ff, .8, [-2, 2, -2]],     env: .4, exp: 1.02 },
  torch:     { name: 'Torchlight',hemi: [0x5b4a5c, 0x2a1a14, .9],   key: [0xff9a4a, 3.4, [2.4, 1.6, 1.5]], rim: [0xff5a24, 1.6, [-1.5, 1.4, -2.2]], env: .18, exp: 1 },
  moon:      { name: 'Moonlight', hemi: [0x6f86c9, 0x171b33, .95],  key: [0xa9c1ff, 2.1, [1.2, 3.8, -.6]], rim: [0x7ea2ff, 2.1, [-2.2, 2.4, -1.4]], env: .22, exp: 1 },
};

/* camera views: which part to look at, frame height (in body heights, or head sizes for the head), turn from the front, tilt */
export const VIEWS = {
  full: { h: 1.48, az: .5, el: .1 }, card: { h: 1.24, az: .5, el: .1 }, back: { h: 1.48, az: Math.PI - .45, el: .1 }, weapon: { h: 1.48, az: 1.05, el: .08 }, head: { at: 'head', h: 2.1, az: .5, el: .05 }, helm: { at: 'head', h: 2.8, az: .5, el: .06 },
  shoulders: { at: 'shoulders', h: .56, az: .4, el: .14 }, chest: { at: 'chest', h: .5, az: .35, el: .08 }, waist: { at: 'waist', h: .36, az: .3, el: .08 }, legs: { at: 'legs', h: .66, az: .42, el: .06 },
  feet: { at: 'feet', h: .32, az: .65, el: .24 }, hands: { at: 'hand', h: .36, az: .9, el: .1 }, wrist: { at: 'wrist', h: .36, az: .9, el: .1 }, cape: { h: 1.25, az: Math.PI - .4, el: .08 },
};
// moves that need free hands: weapons go to their sheaths meanwhile
const FREE = new Set(['wave','cheer','dance','laugh','bow','kneel','sit','applaud','salute','talk','flex','point','cast','castomni']);

export class Stage {
  constructor(host, opt = {}){
    this.host = host; this.opt = opt;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opt.capture, powerPreference: 'high-performance' });
    r.setPixelRatio(opt.ratio || Math.min(devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:' + (opt.touch || 'none') + ';outline:none';
    host.append(r.domElement);
    const sc = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(r), .04).texture; pm.dispose();
    sc.environment = this.env;
    this.hemi = new THREE.HemisphereLight(); this.key = new THREE.DirectionalLight(); this.rim = new THREE.DirectionalLight();
    this.key.castShadow = true; this.key.shadow.mapSize.set(opt.capture ? 1024 : 2048, opt.capture ? 1024 : 2048); this.key.shadow.bias = -.0004; this.key.shadow.normalBias = .02; this.key.shadow.radius = 5;
    sc.add(this.hemi, this.key, this.key.target, this.rim);
    this.camera = new THREE.PerspectiveCamera(26, 1, .05, 60);
    const c = this.controls = new OrbitControls(this.camera, r.domElement);
    c.enableDamping = true; c.dampingFactor = .09; c.enablePan = false; c.minPolarAngle = .35; c.maxPolarAngle = 1.78; c.zoomSpeed = .7; c.rotateSpeed = .75;
    c.addEventListener('start', () => { this.fly = null; this.view = null; });
    // the podium
    const top = this.podium = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.03, .07, 96, 1), [
      new THREE.MeshStandardMaterial({ color: 0x3a3338, roughness: .55, metalness: .1 }), new THREE.MeshStandardMaterial({ color: 0x4a4248, roughness: .8 }), new THREE.MeshBasicMaterial({ visible: false })]);
    disc.position.y = -.035; disc.receiveShadow = true;
    const step = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.28, .07, 96, 1), disc.material); step.position.y = -.105; step.receiveShadow = true;
    top.add(disc, step); this.disc = disc; if (!opt.bare) sc.add(top);
    this.body = new THREE.Group(); sc.add(this.body);
    this.slots = new Map(); this.meshes = []; this.weapons = 'drawn'; this.pose = 'stand'; this.zoom = 1;
    this.paint = canvas(1024, 512); this.shine = canvas(256, 128);
    this.setLight('studio');
    this.clock = new THREE.Clock(); this.alive = true; this.visible = true;
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size();
    this.io = new IntersectionObserver(e => { this.visible = e[0].isIntersecting; if (this.visible) this.clock.getDelta(); }); this.io.observe(host);
    if (!opt.capture){ const tick = () => { if (!this.alive) return; requestAnimationFrame(tick); if (this.visible && !document.hidden) this.frame(Math.min(this.clock.getDelta(), .1)); }; tick(); }
  }
  dispose(){ this.alive = false; this.ro.disconnect(); this.io.disconnect(); this.controls.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); }

  size(){
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.view) this.look(this.view, true);
  }

  /* ----- light and mood ----- */
  setLight(name){
    const l = LIGHTS[name] || LIGHTS.studio; this.light = name;
    this.hemi.color.set(l.hemi[0]); this.hemi.groundColor.set(l.hemi[1]); this.hemi.intensity = l.hemi[2];
    this.key.color.set(l.key[0]); this.key.intensity = l.key[1]; this.keyDir = V3(...l.key[2]);
    this.rim.color.set(l.rim[0]); this.rim.intensity = l.rim[1]; this.rim.position.set(...l.rim[2]);
    this.envLevel = l.env; this.renderer.toneMappingExposure = l.exp;
    this.placeLights(); this.eachMat(m => { m.envMapIntensity = l.env * (m.userData.env ?? 1); });
  }
  placeLights(){
    const h = this.parts?.H || 2, k = this.key;
    k.position.copy(this.keyDir).multiplyScalar(h * .9); k.target.position.set(0, h * .45, 0);
    const c = k.shadow.camera; c.left = c.bottom = -h * .95; c.right = c.top = h * .95; c.near = .1; c.far = h * 7; c.updateProjectionMatrix();
    const r = Math.max(h * .27, (this.parts?.wide || 0) * .42); this.podium.scale.set(r, h * .3, r);
  }
  setPodium(top, side){ this.disc.material[1].color.set(top); this.disc.material[0].color.set(side); }
  eachMat(f){ this.body.traverse(o => { if (o.isMesh) f(o.material); }); }

  /* ----- character ----- */
  async setCharacter(ch, look){
    const turn = this.charTurn = (this.charTurn || 0) + 1;
    const same = this.ch?.key === ch.key;
    const [B, skinTex] = await Promise.all([readBody(ch.key), this.lookTextures(ch, look)]);
    if (turn !== this.charTurn) return;
    this.B = B;
    if (!same) this.build(ch, B);
    this.ch = ch; this.lookNow = look;
    const { geo, mat } = resolveLook(ch, look);
    this.lookGeo = geo;
    // compose the skin, and the hair, eye and jewellery textures
    const byType = {};
    for (const [type, target, mode, rect] of ch.layers){
      const im = skinTex[mat[target]]; if (!im) continue;
      const c = byType[type] || (byType[type] = type === 1 ? canvas(1024, 512) : canvas(im.width, im.height)), x = c.getContext('2d');
      x.globalCompositeOperation = BLEND[mode] || 'source-over';
      if (rect) x.drawImage(im, rect[0] * c.width, rect[1] * c.height, rect[2] * c.width, rect[3] * c.height); else x.drawImage(im, 0, 0, c.width, c.height);
      x.globalCompositeOperation = 'source-over';
    }
    this.skin = byType[1] || canvas(1024, 512);
    for (const t of [6, 8, 10, 19, 20]) this.typeMap(t, byType[t]);
    if (!same){ this.measure(); this.mixer = null; this.startIdle(); this.placeLights(); if (this.view || !this.framed){ this.look(this.view || 'full', !this.framed); this.framed = true; } }
    await this.dress(this.outfit || {});
  }
  async lookTextures(ch, look){
    const at = n => ch.options.findIndex(o => o.n === n), files = ['look'];
    const s = at('Skin Color'), h = at('Hair Color');
    if (s >= 0) files.push('skin' + (look[s] >> 2));              // four skin colours or five hair colours to a file
    if (h >= 0) files.push('hair' + Math.floor(look[h] / 5));
    const { mat } = resolveLook(ch, look), want = new Set(Object.values(mat)), out = {};
    await Promise.all(files.map(async f => {
      let j; try { j = await json(`chars/${ch.key}-${f}.json`); } catch { return; }
      await Promise.all(Object.keys(j).map(async k => { if (want.has(+k)) try { out[k] = await once(ch.key + f + k, () => picture(j[k])); } catch {} }));
    }));
    return out;
  }
  typeMap(t, c){
    const m = this.mats[t]; if (!m) return;
    m.map?.dispose(); m.map = c ? tex(c) : null; m.visible = !!c || this.clay; m.needsUpdate = true;
  }

  build(ch, B){
    this.slots.clear(); this.body.clear(); this.meshes = []; this.action = null;
    const bones = B.j.bones.map(([p, x, y, z], i) => { const b = new THREE.Bone(); b.name = 'b' + i; b.position.set(x, y, z); return b; });
    B.j.bones.forEach(([p], i) => p >= 0 && bones[p].add(bones[i]));
    const root = new THREE.Group(); B.j.bones.forEach(([p], i) => p < 0 && root.add(bones[i]));
    root.updateMatrixWorld(true);
    const inv = bones.map(b => new THREE.Matrix4().makeTranslation(...new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).negate().toArray()));
    this.skeleton = new THREE.Skeleton(bones, inv); this.bones = bones;
    // rest every bone in the first frame of the standing animation, so parts an emote leaves alone stay put
    this.clips = { ...B.clips }; this.moves = null;
    for (const t of this.clips.stand?.clip.tracks || []){
      const [n, k] = t.name.split('.'), b = bones[+n.slice(1)];
      k === 'quaternion' ? b.quaternion.fromArray(t.values).normalize() : b[k].fromArray(t.values);
    }
    const std = (o = {}) => new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0, side: THREE.DoubleSide, alphaTest: .45, ...o });
    const paintTex = tex(this.paint), shineTex = tex(this.shine, false);
    this.mats = { 1: std({ map: paintTex, roughnessMap: shineTex, metalnessMap: shineTex, roughness: 1, metalness: 1 }), 2: std({ roughness: .9 }), 6: std({ roughness: .7 }), 8: std(), 10: std({ roughness: .75 }), 19: std({ alphaTest: 0, roughness: .25 }), 20: std({ roughness: .35, metalness: .5 }) };
    this.paintTex = paintTex; this.shineTex = shineTex;
    const own = {};
    for (const p of B.parts){
      let m = this.mats[p.t];
      if (p.t === 0){
        const im = B.img[p.x]; if (!im) continue;
        m = own[p.x + ':' + (p.b || 0)] ||= p.b >= 2 ? new THREE.MeshBasicMaterial({ map: tex(im), ...GLOW, ...(p.b === 2 ? { blending: THREE.NormalBlending } : {}) })
          : std({ map: tex(im), roughness: .4, metalness: .35 });
      }
      if (!m) continue;
      const mesh = new THREE.SkinnedMesh(p.geo, m);
      mesh.bind(this.skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = !(p.b >= 2); mesh.receiveShadow = true;
      mesh.userData = { g: p.g, t: p.t }; mesh.visible = false;
      this.meshes.push(mesh); root.add(mesh);
    }
    this.root = root; this.body.add(root);
    // points where helms, shoulders and weapons hang
    this.at = {};
    for (const [id, [b, x, y, z]] of Object.entries(B.j.at)){ const g = new THREE.Group(); g.position.set(x, y, z); bones[b].add(g); this.at[id] = g; }
    // the closed hand, laid over any animation while something is held
    this.fist = { r: [], l: [] };
    for (const t of B.clips.hands?.clip.tracks || []){
      const [n, k] = t.name.split('.'), i = +n.slice(1), side = B.j.fingers[i];
      if (side && k === 'quaternion') this.fist[side].push([bones[i], new THREE.Quaternion().fromArray(t.values).normalize()]);
    }
    this.headBone = bones[B.j.head]; this.gaze = { y: 0, p: 0 };
    this.eachMat(m => { m.envMapIntensity = this.envLevel * (m.userData.env ?? 1); });
  }

  /* ----- clothes ----- */
  /* d = { layers: [{c:[sheet,cell], k:'Plate'}] armor paint in draw order, geosets: {group: variant}, hide: [groups],
           cape: [sheet,cell]|null, attach: [{slot, point, sheath, bundle, keys, part, raced}] } */
  async dress(d){
    const turn = this.dressTurn = (this.dressTurn || 0) + 1;
    this.outfit = d;
    const [layers, cape, items] = await Promise.all([
      Promise.all((d.layers || []).map(l => cell(l.c).then(b => ({ b, k: l.k }), () => null))),
      d.cape ? cell(d.cape).catch(() => null) : null,
      Promise.all((d.attach || []).map(async a => {
        for (const [i, k] of a.keys.entries()) try { return { ...a, m: await itemModel(a.bundle, k), first: i === 0 }; } catch {}
        return null;
      })),
    ]);
    if (turn !== this.dressTurn || !this.bones) return false;
    this.repaint(layers.filter(Boolean));
    if (cape){
      const c = canvas(256, 256); c.getContext('2d').drawImage(cape, 0, 0, 256, 256);
      this.mats[2].map?.dispose(); this.mats[2].map = tex(c); this.mats[2].needsUpdate = true;
    }
    // body parts
    const st = { ...this.lookGeo, ...(d.geosets || {}) };
    for (const g of d.hide || []) st[g] = g === 0 ? -1 : -2;
    if (st[4] > 1 && d.geosets?.[8] ) st[8] = 1;          // gauntlets go over flared sleeves
    if (d.geosets?.[13] === 2) st[9] = st[5] = 1;                          // a robe covers kneepads and boot tops
    for (const m of this.meshes){
      const { g, t } = m.userData, grp = Math.floor(g / 100), v = g % 100;
      let on = grp === 0 ? v === 0 || v === (st[0] ?? 0) : v === (st[grp] ?? GROUP_DEFAULT[grp] ?? 1);
      if (grp === 15 && !cape) on = false;
      if (this.only && !(this.only.has(grp) || (this.only.has('paint') && t === 1))) on = false;
      m.visible = on;
    }
    // things that hang on the body
    for (const g of this.slots.values()) g.removeFromParent();
    this.slots.clear(); this.held = { r: false, l: false };
    for (const a of items){
      if (!a) continue;
      const g = new THREE.Group(), src = a.part !== undefined ? a.m.children[a.part] : a.m;
      if (!src) continue;
      const o = src.clone(true);
      if (a.part !== undefined) o.position.z += a.part === 0 ? -.35 : .35;     // both pads share a file, set apart sideways
      g.add(o); g.userData = a; this.slots.set(a.slot + (a.part ?? '') , g);
    }
    this.hang();
    this.eachMat(m => { m.envMapIntensity = this.envLevel * (m.userData.env ?? 1); });
    return true;
  }
  /* put weapons in the hands or in their sheaths, and everything else on its point */
  hang(){
    this.held = { r: false, l: false };
    for (const g of this.slots.values()){
      const a = g.userData, weapon = a.point === 1 || a.point === 2 || a.point === 0;
      let p = a.point;
      const mode = this.stowed && this.weapons === 'drawn' ? 'sheathed' : this.weapons;
      if (weapon && mode === 'hidden'){ g.removeFromParent(); continue; }
      if (weapon && mode === 'sheathed'){ if (!a.sheath || !this.at[a.sheath]){ g.removeFromParent(); continue; } p = a.sheath; }
      else if (a.point === 1) this.held.r = true; else if (a.point === 2) this.held.l = true;
      (this.at[p] || this.at[2])?.add(g);
    }
  }
  setWeapons(mode){ this.weapons = mode; this.hang(); }

  repaint(layers){
    const c = this.paint, x = c.getContext('2d'), sh = this.shine.getContext('2d');
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, c.width, c.height);
    if (!this.naked) x.drawImage(this.clay ? this.clayOf(this.skin) : this.skin, 0, 0, c.width, c.height);
    // green = roughness, blue = metal: plate catches the light, cloth does not
    sh.globalCompositeOperation = 'source-over'; sh.fillStyle = 'rgb(0,205,0)'; sh.fillRect(0, 0, 256, 128);
    const G = { Plate: [120, 88], Mail: [150, 58], Leather: [196, 4], Cloth: [232, 0] };
    for (const { b, k } of layers){
      x.drawImage(b, 0, 0, c.width / 2, c.height);
      const [r, m] = G[k] || G.Cloth, t = this._t ||= canvas(128, 128), y = t.getContext('2d');
      y.globalCompositeOperation = 'copy'; y.drawImage(b, 0, 0, 128, 128);
      y.globalCompositeOperation = 'source-in'; y.fillStyle = `rgb(0,${r},${m})`; y.fillRect(0, 0, 128, 128);
      sh.drawImage(t, 0, 0);
    }
    this.paintTex.needsUpdate = true; this.shineTex.needsUpdate = true;
  }
  /* mannequin: the skin's own shading in one quiet tone */
  clayOf(src){
    if (this._clay?.src === src) return this._clay.c;
    const c = canvas(src.width, src.height), x = c.getContext('2d');
    x.filter = 'grayscale(1) contrast(.42) brightness(1.02)'; x.drawImage(src, 0, 0); x.filter = 'none';
    x.globalCompositeOperation = 'multiply'; x.fillStyle = this.clay; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0);
    this._clay = { src, c };
    return c;
  }

  /* ----- movement ----- */
  async clipFor(name){
    if (this.clips[name]) return this.clips[name];
    const key = this.ch.key;
    const m = this.moves || (this.moves = once('moves:' + key, async () => readClips(await json(`chars/${key}-moves.json`), this.B.j.bones)));
    const got = await m;
    if (this.ch.key === key) Object.assign(this.clips, got);
    return got[name];
  }
  startIdle(){
    this.mixer = new THREE.AnimationMixer(this.root); this.action = null; this.idleFor = 0;
    this.mixer.addEventListener('finished', () => this.play(this.pose, .35));
    this.play(this.pose, 0).then(() => { if (still || this.opt.capture) this.mixer.update(0); });
  }
  /* name: a clip; looped poses stay, one-off moves return to the current pose */
  async play(name, fade = .28, once = false){
    const mx = this.mixer, turn = this.playTurn = (this.playTurn || 0) + 1;
    const c = await this.clipFor(name) || this.clips.stand;
    if (!c || mx !== this.mixer || turn !== this.playTurn) return;
    const a = mx.clipAction(c.clip);
    if (a === this.action && a.isRunning() && !once) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1).setEffectiveTimeScale(1);
    if (this.action && this.action !== a && fade){ a.play(); this.action.crossFadeTo(a, fade, false); } else { if (this.action !== a) this.action?.stop(); a.play(); }
    this.action = a; this.clipName = name; this.idleFor = 0;
    if (this.stowed !== FREE.has(name)){ this.stowed = FREE.has(name); this.hang(); }
  }
  setPose(name){ this.pose = name; return this.play(name, .35); }
  act(name){ return this.play(name, .22, true); }

  frame(dt){
    if (this.mixer){
      if (!still || this.clipName !== 'stand') this.mixer.update(dt);
      // now and then, shift weight or look around
      if (this.clipName === 'stand' && !still && !this.opt.capture){
        this.idleFor += dt;
        if (this.idleFor > 9){ const v = ['stand2', 'stand3', 'stand4'].filter(k => this.clips[k]); this.idleFor = 0; if (v.length) this.play(v[Math.floor(Math.random() * v.length)], .4, true); }
      }
      for (const s of ['r', 'l']) if (this.held?.[s]) for (const [b, q] of this.fist[s]) b.quaternion.copy(q);
      if (this.pose === 'stand' && this.clipName.startsWith('stand') && !this.opt.capture) this.meetGaze(dt);
    }
    if (this.fly) this.flyStep(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
  /* the character turns its head a little toward the viewer */
  meetGaze(dt){
    const h = this.headBone; if (!h) return;
    const c = this.camera.position, az = Math.atan2(-c.z, c.x), inFront = Math.abs(az) < 1.9;
    const y = inFront ? THREE.MathUtils.clamp(az, -.75, .75) * .8 : 0, p = THREE.MathUtils.clamp(Math.atan2(c.y - this.parts.head.y, Math.hypot(c.x, c.z)), -.35, .35) * .6;
    const k = 1 - Math.exp(-dt * 3.2); this.gaze.y += (y - this.gaze.y) * k; this.gaze.p += (p - this.gaze.p) * k;
    const R = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.gaze.y, this.gaze.p, 'YZX')), P = h.parent.getWorldQuaternion(new THREE.Quaternion());
    h.quaternion.premultiply(P.clone().invert().multiply(R).multiply(P));
  }

  /* ----- camera ----- */
  /* where the parts of this body are in its standing pose (races stoop and stretch very differently) */
  measure(){
    this.root.updateMatrixWorld(true); this.skeleton.update();
    const box = ms => { const b = new THREE.Box3(), v = V3(); for (const m of ms){ const ix = m.geometry.index; for (let i = 0; i < ix.count; i += 3){ const k = ix.getX(i); v.fromBufferAttribute(m.geometry.attributes.position, k); m.applyBoneTransform(k, v); b.expandByPoint(v); } } return b; };
    const w = id => this.at[id] ? this.at[id].getWorldPosition(V3()) : null, G = f => this.meshes.filter(m => f(m.userData.g, m.userData.t));
    const face = box(G(g => g === 3202)), body = box(G((g, t) => g === 0 && t === 1)); body.union(face);
    const H = body.max.y, sh = w(5) && w(6) ? w(5).add(w(6)).multiplyScalar(.5) : V3(0, H * .8, 0), belt = w(53) || V3(0, H * .55, 0), hand = w(1) || V3(0, H * .5, H * .2), fs = face.getSize(V3());
    const head = face.getCenter(V3()); head.y += fs.y * .06;
    this.parts = { H, headSize: Math.max(fs.y, fs.x * .9), wide: body.max.z - body.min.z, head, shoulders: V3(0, sh.y + H * .07, 0), chest: V3(0, (sh.y + belt.y) / 2 + H * .01, 0), waist: V3(0, belt.y, 0), legs: V3(0, belt.y * .52, 0), feet: V3(0, H * .08, 0),
      hand: hand.clone().add(V3(0, H * .03, 0)), wrist: hand.clone().add(V3(0, H * .1, 0)) };
  }
  goal(name){
    const v = VIEWS[name] || VIEWS.full, q = this.parts || { H: 2, headSize: .3, wide: 1, head: V3(0, 1.8, 0) }, a = this.camera.aspect, whole = !v.at;
    let need = v.at === 'head' ? v.h * q.headSize : v.h * q.H;
    // leave room at the sides on narrow stages; whole-body views also clear the shoulders and a drawn weapon
    need = Math.max(need, (whole ? Math.max(q.wide * 1.25, q.H * (this.opt.wide || .74)) : need * .72) / Math.max(a, .2));
    const cover = this.cover || 0; need /= 1 - cover * .85;      // a panel hides the bottom of the room: fit above it
    const d = need / 2 / Math.tan(this.camera.fov * Math.PI / 360), t = whole ? V3(0, q.H * (name === 'card' ? .54 : .575), 0) : (q[v.at] || V3(0, q.H * .5, 0)).clone();
    t.y -= cover / 2 * need;
    const p = V3(Math.cos(v.az) * Math.cos(v.el), Math.sin(v.el), Math.sin(v.az) * Math.cos(v.el)).multiplyScalar(d).add(t);
    return { t, p, d };
  }
  look(name, now = false){
    const g = this.goal(name); this.view = name; const H = this.parts?.H || 2;
    this.controls.minDistance = H * .3; this.controls.maxDistance = Math.max(H * 5, g.d * 1.6);
    if (now || still || this.opt.capture){ this.camera.position.copy(g.p); this.controls.target.copy(g.t); this.fly = null; this.controls.update(); return; }
    // fly around the body, not through it
    const from = this.camera.position.clone().sub(this.controls.target), s0 = new THREE.Spherical().setFromVector3(from), s1 = new THREE.Spherical().setFromVector3(g.p.clone().sub(g.t));
    let dth = s1.theta - s0.theta; dth -= Math.round(dth / (2 * Math.PI)) * 2 * Math.PI;
    this.fly = { k: 0, s0, dth, dph: s1.phi - s0.phi, r1: s1.radius, t0: this.controls.target.clone(), t1: g.t };
  }
  flyStep(dt){
    const f = this.fly; f.k = Math.min(1, f.k + dt / .75); const e = 1 - (1 - f.k) ** 3;
    this.controls.target.lerpVectors(f.t0, f.t1, e);
    const s = new THREE.Spherical(f.s0.radius + (f.r1 - f.s0.radius) * e, f.s0.phi + f.dph * e, f.s0.theta + f.dth * e);
    this.camera.position.setFromSpherical(s).add(this.controls.target);
    if (f.k >= 1) this.fly = null;
  }
  /* a still picture on a transparent ground */
  shot(w, h, view = null){
    const r = this.renderer, a = this.camera.aspect, pr = r.getPixelRatio(), pos = this.camera.position.clone(), tg = this.controls.target.clone();
    r.setPixelRatio(1); r.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (view){ const g = this.goal(view); this.camera.position.copy(g.p); this.camera.lookAt(g.t); }
    r.render(this.scene, this.camera);
    const c = canvas(w, h); c.getContext('2d').drawImage(r.domElement, 0, 0);
    r.setPixelRatio(pr); this.camera.aspect = a; this.camera.position.copy(pos); this.controls.target.copy(tg); this.size(); this.controls.update();
    return c;
  }
}

/* One item turning on its own (weapons, shields, helms, shoulders). */
export async function spin(host, bundle, key){
  const s = new Stage(host, { bare: true });
  s.controls.autoRotate = !still; s.controls.autoRotateSpeed = 2; s.controls.addEventListener('start', () => { s.controls.autoRotate = false; });
  const o = (await itemModel(bundle, key)).clone(true), box = new THREE.Box3().setFromObject(o), c = box.getCenter(V3()), r = box.getSize(V3()).length() || 1;
  o.position.sub(c); s.body.add(o); s.controls.minPolarAngle = 0; s.controls.maxPolarAngle = Math.PI;
  s.camera.position.set(r * 1.1, r * .4, r * 1.9); s.controls.target.set(0, 0, 0); s.controls.minDistance = r * .5; s.controls.maxDistance = r * 5;
  s.key.position.set(r * 2, r * 3, r * 2); s.camera.near = r / 50; s.camera.far = r * 30; s.camera.updateProjectionMatrix();
  return s;
}
