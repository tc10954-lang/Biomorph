/* ═══════════════════════════════════════════════════════════════════════
   BIOMORPH — ADVANCED EVOLUTION SYSTEM
   Owns: lifetime/spendable DNA, six stages + milestones, six branches,
   hybrids, branch mastery, genome capacity, equip vs unlock, respec,
   persistence (progression + explored regions + creature body), and the
   SINGLE shared anatomical permission check (window.BIOMORPH_UNLOCKS)
   used by Lab, Genetics and Journal.
   Integration is additive: gain/update/statsOf/refresh/rebuild/openLab are
   wrapped, never replaced. No other file is modified by this module.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
if (window.__biomorphEvolution) return;
window.__biomorphEvolution = true;

/* ── config (balancing lives here) ─────────────────────────────────── */
const CFG = {
  key: 'biomorph.evolution.v1',
  worldKey: 'biomorph.world.v1',
  designKey: 'biomorph-creature',   // reuses the Lab's existing manual-save key
  thresholds: [0, 80, 350, 1000, 2500, 5000],
  slots: [6, 9, 12, 15, 18, 22],
  capacity: [4, 6, 8, 11, 14, 18],
  respecRefund: 0.7,
  freeParts: ['eye', 'jaw', 'fin', 'tail'],
  drain: { vents: 0.9, trench: 0.7 },
  maxParts: 24
};
const BR = [
  ['pred', 'PREDATION', '#ff426f'], ['def', 'DEFENCE', '#ffb13d'],
  ['mob', 'MOBILITY', '#62f0dc'], ['sen', 'SENSES', '#8a6bff'],
  ['ada', 'ADAPTATION', '#7dff6b'], ['bio', 'BIOELECTRICITY', '#5570d8']
];
/* id, branch(es), tier, name, dna, capacity, text, effects */
const AB = [
  ['p1', ['pred'], 1, 'Lunge', 60, 1, 'Explosive short-range strike. +0.3 bite reach, +3 bite.', { reach: .3, bite: 3 }],
  ['p2', ['pred'], 2, 'Grapple', 140, 2, 'A holding bite leaves prey satiated and unable to counterattack for 2.5s.', { bite: 4, fx: 'grapple' }],
  ['p3', ['pred'], 3, 'Rend', 300, 3, 'Tearing bites leave a bleeding wound (mild toxin).', { bite: 6, fx: 'rend' }],
  ['pC', ['pred'], 4, 'Apex Jaws', 650, 4, 'Executes anything below 15% vitality. +12 bite.', { bite: 12, fx: 'execute' }],
  ['d1', ['def'], 1, 'Thick Hide', 60, 1, 'Denser dermis. +8% damage guard.', { guard: .08 }],
  ['d2', ['def'], 2, 'Shed Spines', 140, 2, 'When struck, release a spine burst (8 dmg in 6m, 6s cooldown).', { fx: 'spines' }],
  ['d3', ['def'], 3, 'Bracing', 300, 3, 'While holding still, +18% guard.', { fx: 'brace' }],
  ['dC', ['def'], 4, 'Living Fortress', 650, 4, '+40 vitality and +12% guard.', { hp: 40, guard: .12 }],
  ['m1', ['mob'], 1, 'Fast Twitch', 60, 1, 'Quicker turns. +0.25 turn rate.', { turn: .25 }],
  ['m2', ['mob'], 2, 'Acceleration', 140, 2, 'Stronger cruise. +2.5 speed.', { speed: 2.5 }],
  ['m3', ['mob'], 3, 'Jet Propulsion', 300, 3, 'Dash energy regenerates far faster. +1.5 speed.', { speed: 1.5, fx: 'jet' }],
  ['mC', ['mob'], 4, 'Pelagic Master', 650, 4, '+4 speed, +0.3 turn, quicker energy regen.', { speed: 4, turn: .3, fx: 'pelagic' }],
  ['s1', ['sen'], 1, 'Wide Angle', 60, 1, 'See through kelp concealment within 24m. Clearer water.', { fog: .001, fx: 'reveal24' }],
  ['s2', ['sen'], 2, 'Track Scent', 140, 2, 'Field studies resolve 30% faster.', { fx: 'track' }],
  ['s3', ['sen'], 3, 'Predator Sight', 300, 3, 'Reveal concealment to 40m; studies a further 20% faster.', { fx: 'reveal40' }],
  ['sC', ['sen'], 4, 'Omniscience', 650, 4, 'Nothing hides from you. Studies 50% faster, +vision.', { fog: .002, fx: 'omni' }],
  ['a1', ['ada'], 1, 'Vent Resistance', 60, 1, 'Immune to vent-field heat stress.', { fx: 'vent' }],
  ['a2', ['ada'], 2, 'Pressure Adaptation', 140, 2, 'Immune to trench pressure stress.', { fx: 'trench' }],
  ['a3', ['ada'], 3, 'Regenerative', 300, 3, '+0.8 vitality per second.', { fx: 'regen8' }],
  ['aC', ['ada'], 4, 'Abyssal Body', 650, 4, 'No environmental stress, +1.2/s regen, +5% guard.', { guard: .05, fx: 'abyssal' }],
  ['b1', ['bio'], 1, 'Static Skin', 60, 1, 'Attackers take 4 shock on contact.', { thorns: 4 }],
  ['b2', ['bio'], 2, 'Stun Pulse', 140, 2, 'Your zap stuns targets for 2.5s.', { fx: 'stun' }],
  ['b3', ['bio'], 3, 'Chain Arc', 300, 3, 'Zap arcs to 2 extra targets within 12m of each hit.', { fx: 'chain' }],
  ['bC', ['bio'], 4, 'Storm Organ', 650, 4, 'Zap radius +6m, damage ×1.5, stun 4s.', { fx: 'storm' }],
  ['h1', ['pred', 'mob'], 3, 'Ambush Strike', 420, 3, 'After 2s motionless, your next bite hits ×2.5.', { fx: 'ambush', req: ['p2', 'm2'] }],
  ['h2', ['def', 'ada'], 3, 'Living Armour', 420, 3, '+10% guard and immunity to all environmental stress.', { guard: .10, fx: 'living' }],
  ['h3', ['sen', 'bio'], 3, 'Electroreception', 420, 3, 'Reveal concealment to 40m; zap stun reach +4m.', { fx: 'electro' }]
];
const ABY = {}; AB.forEach(a => ABY[a[0]] = a);
const DEEDS = {
  pC: ['25 specimens taken', () => C.taken >= 25],
  dC: ['10 strikes survived', () => C.strikes >= 10],
  mC: ['4,000m travelled', () => C.distance >= 4000],
  sC: ['5 species catalogued', () => J() && J().countTier(1) >= 5],
  aC: ['6 regions visited', () => zonesSeen() >= 6],
  bC: ['40 zaps discharged', () => C.zaps >= 40]
};

/* ── live handles ───────────────────────────────────────────────────── */
const g = n => { try { return window[n]; } catch (e) { return undefined; } };
const J = () => window.BIOMORPH_JOURNAL || null;
const gZones = () => { try { return ZONES || null; } catch (e) { return null; } };
const gDesign = () => { try { return design || null; } catch (e) { return null; } };
const zonesSeen = () => { const Z = gZones(); if (!Z) return 0; return Object.values(Z).filter(z => z.seen).length; };
const gen = () => { try { const s = window.BIOMORPH_GENETICS && window.BIOMORPH_GENETICS.store(); return (s && s.you && s.you.gen) || 1; } catch (e) { return 1; } };
const bossDead = () => { const b = g('boss'); return !!(b && b.dead); };
const clampF = (v, a, b) => (v < a ? a : v > b ? b : v);
const clampI = (v, a, b) => (v < a ? a : v > b ? b : v);
const numIn = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? clampF(v, a, b) : d);

/* ── state ──────────────────────────────────────────────────────────── */
const S = { unlocked: [], equipped: [], spent: 0, respecs: 0 };
const C = { taken: 0, strikes: 0, zaps: 0, distance: 0 };
let lastFlat = { guard: 0, bite: 0 }, stillT = 0, ambushArmed = false;
let spinesCd = 0, prevBite = 0, prevZap = 0, prevHp = null, prevPos = null;
let drainSaid = {}, lastName = '', hudT = 0;

function load() {
  try {
    const raw = localStorage.getItem(CFG.key);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return;
    S.unlocked = Array.isArray(p.unlocked) ? p.unlocked.filter(id => ABY[id]) : [];
    S.equipped = (Array.isArray(p.equipped) ? p.equipped : []).filter(id => S.unlocked.indexOf(id) >= 0);
    S.spent = +p.spent || 0; S.respecs = +p.respecs || 0;
    C.taken = +p.cTaken || 0; C.strikes = +p.cStrikes || 0; C.zaps = +p.cZaps || 0; C.distance = +p.cDist || 0;
    const me = g('me');
    if (me) {
      me.dna = Math.max(0, +p.dna || 0);
      me.total = Math.max(me.total || 0, +p.lifetime || 0);
      me.stage = clampI(+p.stage || 0, 0, 5);
    }
  } catch (e) {}
}
function save() {
  const me = g('me') || {};
  try {
    localStorage.setItem(CFG.key, JSON.stringify({
      v: 1, dna: me.dna | 0, lifetime: me.total | 0, stage: me.stage | 0,
      unlocked: S.unlocked, equipped: S.equipped, spent: S.spent, respecs: S.respecs,
      cTaken: C.taken, cStrikes: C.strikes, cZaps: C.zaps, cDist: Math.round(C.distance)
    }));
  } catch (e) {}
}
const has = id => S.unlocked.indexOf(id) >= 0;
const equipped = id => S.equipped.indexOf(id) >= 0;
const mastery = br => S.unlocked.filter(id => ABY[id][1].indexOf(br) >= 0).length;
const capacity = () => CFG.capacity[clampI((g('me') || {}).stage || 0, 0, 5)];
const used = () => S.equipped.reduce((a, id) => a + ABY[id][4], 0);
const slots = () => CFG.slots[clampI((g('me') || {}).stage || 0, 0, 5)];

/* ── world (region discovery) persistence ───────────────────────────── */
let seenSig = null;
function seenList() {
  const Z = gZones(); if (!Z) return [];
  return Object.keys(Z).filter(k => Z[k] && Z[k].seen);
}
function restoreWorld() {
  try {
    const raw = localStorage.getItem(CFG.worldKey);
    if (!raw) return;
    const p = JSON.parse(raw);
    const Z = gZones();
    if (!p || !Array.isArray(p.seen) || !Z) return;
    p.seen.forEach(k => { if (Z[k]) Z[k].seen = true; });
  } catch (e) {}
  seenSig = seenList().sort().join(',');
}
function saveWorld(force) {
  const now = seenList().sort().join(',');
  if (!force && now === seenSig) return;
  seenSig = now;
  try { localStorage.setItem(CFG.worldKey, JSON.stringify({ v: 1, seen: now ? now.split(',') : [] })); } catch (e) {}
}

/* ── creature body persistence (reuses the Lab's own save key) ──────── */
let designTimer = 0;
function restoreDesign() {
  try {
    const raw = localStorage.getItem(CFG.designKey);
    if (!raw) return;
    const d = JSON.parse(raw);
    const design = gDesign();
    if (!d || !design || !Array.isArray(d.parts)) return;
    lastName = typeof d.name === 'string' ? d.name : '';
    const parts = d.parts
      .filter(p => p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.u) && p.u.length === 3)
      .slice(0, CFG.maxParts);
    if (!parts.length) return;
    design.len = numIn(d.len, .65, 1.9, design.len);
    design.girth = numIn(d.girth, .6, 1.7, design.girth);
    if (typeof d.colour === 'number') design.colour = d.colour;
    if (typeof d.accent === 'number') design.accent = d.accent;
    if (typeof d.pattern === 'string') design.pattern = d.pattern;
    if (typeof d.finish === 'string') design.finish = d.finish;
    design.parts = parts;
  } catch (e) {}
}
function saveDesign() {
  const design = gDesign(); if (!design) return;
  try {
    const el = document.getElementById('creature-name');
    if (el && el.value) lastName = el.value;
    localStorage.setItem(CFG.designKey, JSON.stringify({
      len: design.len, girth: design.girth, colour: design.colour, accent: design.accent,
      pattern: design.pattern, finish: design.finish, parts: design.parts, name: lastName
    }));
  } catch (e) {}
}
function scheduleDesignSave() {
  clearTimeout(designTimer);
  designTimer = setTimeout(saveDesign, 600);
}

/* ── milestones / stages ────────────────────────────────────────────── */
const MILE = [
  null,
  ['Catalogue 1 species', () => J() && J().countTier(1) >= 1],
  ['Catalogue 3 species and visit 3 regions', () => J() && J().countTier(1) >= 3 && zonesSeen() >= 3],
  ['Analyse 2 species', () => J() && J().countTier(2) >= 2],
  ['Analyse the deep hunter and reach generation 3', () => J() && J().tierOf('deep') >= 2 && gen() >= 3],
  ['Defeat the Terror and analyse 4 species', () => bossDead() && J() && J().countTier(2) >= 4]
];
const stageName = i => (g('STAGES') && g('STAGES')[i] && g('STAGES')[i][0]) ||
  ['Primitive', 'Developing', 'Adapted', 'Specialised', 'Advanced', 'Exceptional'][i];
function stageEligible() {
  const me = g('me'); if (!me || me.stage >= 5) return null;
  const n = me.stage + 1;
  const dna = me.total >= CFG.thresholds[n];
  const ms = MILE[n] ? MILE[n][1]() : true;
  return { n, dna, ms, ready: dna && ms };
}
function checkStage() { refreshHUD(); if (ui.open) render(); }
function evolve() {
  const e = stageEligible(); const me = g('me');
  if (!e || !e.ready || !me) return;
  me.stage = e.n;
  try { window.rebuild(); me.hp = window.maxHp(); } catch (x) {}
  say('Evolved: ' + stageName(e.n) + '. Press E for the Lab, T for the Evolution Tree.');
  save(); refreshHUD(); render();
}

/* ── shared anatomical permission (single source of truth) ──────────── */
function reason(id) {
  if (CFG.freeParts.indexOf(id) >= 0) return null;
  const j = J();
  if (j && j.researchReason) return j.researchReason(id) || null;
  return null;
}
window.BIOMORPH_PERMS = { reason, free: CFG.freeParts.slice() };
window.BIOMORPH_UNLOCKS = id => reason(id);

/* ── ability rules ──────────────────────────────────────────────────── */
const brName = id => (BR.find(b => b[0] === id) || [, id])[1];
function abilityState(id) {
  const a = ABY[id]; if (!a) return { ok: false, why: 'Unknown node' };
  const me = g('me') || { stage: 0, dna: 0 };
  if (has(id)) return { ok: true, owned: true };
  const needStage = a[2] >= 4 ? 4 : a[2];
  if (me.stage < needStage) return { ok: false, why: 'Requires stage ' + stageName(needStage) };
  for (const br of a[1]) {
    const need = a[1].length > 1 ? 2 : a[2] - 1;
    if (mastery(br) < need) return { ok: false, why: 'Requires ' + brName(br) + ' mastery ' + need };
  }
  if (a[7] && a[7].req) for (const r of a[7].req) if (!has(r)) return { ok: false, why: 'Requires ' + ABY[r][3] };
  const deed = DEEDS[id];
  if (deed && !deed[1]()) return { ok: false, why: 'Deed: ' + deed[0] };
  if (me.dna < a[3]) return { ok: false, why: 'Needs ' + a[3] + ' DNA' };
  return { ok: true };
}
function unlock(id) {
  const stt = abilityState(id); const me = g('me');
  if (!stt.ok || stt.owned || !me) return say(stt.why || 'Cannot unlock.');
  me.dna -= ABY[id][3]; S.spent += ABY[id][3]; S.unlocked.push(id);
  if (used() + ABY[id][4] <= capacity()) S.equipped.push(id);
  say('Unlocked ' + ABY[id][3] + '.');
  save(); refreshHUD(); render();
}
function toggleEquip(id) {
  if (!has(id)) return;
  const i = S.equipped.indexOf(id);
  if (i >= 0) S.equipped.splice(i, 1);
  else {
    if (used() + ABY[id][4] > capacity()) return say('Not enough genome capacity. Unequip something first.');
    S.equipped.push(id);
  }
  try { window.rebuild(); } catch (e) {}
  save(); refreshHUD(); render();
}
function respec() {
  const refund = Math.round(S.spent * CFG.respecRefund);
  const me = g('me'); if (!me) return;
  me.dna += refund; S.spent = 0; S.unlocked = []; S.equipped = []; S.respecs++;
  try { window.rebuild(); } catch (e) {}
  say('Genome respecialised. ' + refund + ' DNA returned (70%).');
  save(); refreshHUD(); render();
}

/* ── stat integration (wrap statsOf; flat bonuses) ──────────────────── */
const OS = window.statsOf;
function flatMods() {
  const m = { speed: 0, turn: 0, bite: 0, reach: 0, thorns: 0, hp: 0, guard: 0, fog: 0, lure: 0 };
  for (const id of S.equipped) {
    const fx = ABY[id][7] || {};
    for (const k in m) if (fx[k]) m[k] += fx[k];
  }
  return m;
}
if (typeof OS === 'function') {
  window.statsOf = function (d, st) {
    const s = OS(d, st);
    const m = flatMods();
    s.speed += m.speed; s.turn += m.turn; s.bite += m.bite; s.reach += m.reach;
    s.thorns += m.thorns; s.hp += m.hp; s.lure += m.lure;
    s.guard = Math.min(.75, s.guard + m.guard);
    s.fog = Math.max(.004, s.fog - m.fog);
    lastFlat = { guard: s.guard, bite: s.bite };
    return s;
  };
}
const fxOn = k => S.equipped.some(id => (ABY[id][7] || {}).fx === k);
const modifiers = {
  studyMul: () => (fxOn('omni') ? .5 : fxOn('reveal40') ? .6 : fxOn('track') ? .7 : 1),
  coneAdd: () => (fxOn('omni') ? .08 : fxOn('reveal40') ? .05 : 0),
  revealRadius: () => (fxOn('omni') || fxOn('reveal40') || fxOn('electro') ? 40 : fxOn('reveal24') ? 24 : 0)
};

/* ── gameplay tick (wrap update; pre + post) ─────────────────────────── */
function zoneStress() {
  const Z = gZones(), b = g('body'); if (!Z || !b) return null;
  for (const key of ['vents', 'trench']) {
    const z = Z[key];
    if (z && Math.hypot(b.position.x - z.x, b.position.z - z.z) < z.r) return key;
  }
  return null;
}
function pre(dt) {
  const me = g('me'), st = g('stats'), b = g('body');
  if (!me || !st || !b) return;
  const speedNow = prevPos ? b.position.distanceTo(prevPos) / Math.max(dt, .0001) : 99;
  stillT = speedNow < 2 ? stillT + dt : 0;
  st.guard = clampF(lastFlat.guard + (fxOn('brace') && stillT > .5 ? .18 : 0), 0, .8);
  ambushArmed = fxOn('ambush') && stillT > 2;
  st.bite = lastFlat.bite * (ambushArmed ? 2.5 : 1);
  if (fxOn('jet')) me.energy = clampF(me.energy + .35 * dt, 0, 1);
  if (fxOn('pelagic')) me.energy = clampF(me.energy + .12 * dt, 0, 1);
  const rr = modifiers.revealRadius();
  if (rr) for (const c of (g('npcs') || [])) if (c && c.hidden && c.mesh && c.mesh.position.distanceTo(b.position) < rr) c.hidden = false;
  for (const c of (g('npcs') || [])) if (c && c.evoStun > 0) c._px = c.mesh.position.clone();
}
function post(dt, t) {
  const me = g('me'), st = g('stats'), b = g('body');
  if (!me || !b) return;
  const npcs = g('npcs') || [];
  if (prevPos) C.distance += b.position.distanceTo(prevPos);
  prevPos = b.position.clone();
  const zone = zoneStress();
  const immune = fxOn('abyssal') || fxOn('living') || (zone === 'vents' && fxOn('vent')) || (zone === 'trench' && fxOn('trench'));
  if (zone && !immune) {
    me.hp -= CFG.drain[zone] * dt;
    if (!drainSaid[zone]) { drainSaid[zone] = true; say(zone === 'vents' ? 'Vent heat is scalding you. Adaptation would nullify it.' : 'Trench pressure is crushing you. Adaptation would nullify it.'); }
  } else if (zone) drainSaid[zone] = false;
  if (fxOn('abyssal')) me.hp = Math.min(window.maxHp(), me.hp + 1.2 * dt);
  else if (fxOn('regen8')) me.hp = Math.min(window.maxHp(), me.hp + .8 * dt);
  const biteFired = me.bite > prevBite + .2;
  const zapFired = me.zapCd > prevZap + 1;
  const hpDrop = prevHp !== null && me.hp < prevHp - 1.2;
  spinesCd = Math.max(0, spinesCd - dt);
  if (biteFired) {
    if (ambushArmed) { stillT = 0; ambushArmed = false; }
    let target = null, td = 1e9;
    const reach = (b.scale.x + 1) * 4;
    for (const c of npcs) if (c && !c.dead && c.mesh) { const d = c.mesh.position.distanceTo(b.position); if (d < reach && d < td) { td = d; target = c; } }
    if (target) {
      if (fxOn('grapple')) { target.cd = Math.max(target.cd || 0, 2.5); target.hunger = 14; }
      if (fxOn('rend')) { target.tox = Math.max(target.tox || 0, 3); target.toxT = Math.max(target.toxT || 0, 3); }
      if (fxOn('execute') && target.hp / target.k.hp < .15) safeHurt(target, 9999);
    }
  }
  if (zapFired) {
    C.zaps++;
    const stunT = fxOn('storm') ? 4 : fxOn('stun') ? 2.5 : 0;
    const radius = 8 + (st ? st.zap : 0) * 3 + (fxOn('storm') ? 6 : 0) + (fxOn('electro') ? 4 : 0);
    const hit = [];
    for (const c of npcs) if (c && !c.dead && c.mesh && c.mesh.position.distanceTo(b.position) < radius) { hit.push(c); if (stunT) { c.evoStun = stunT; c.cd = Math.max(c.cd || 0, stunT); } }
    if (fxOn('storm') && st) for (const c of hit) safeHurt(c, st.zap * 9);
    if (fxOn('chain') && st) {
      let extra = 0;
      for (const c of npcs) {
        if (extra >= 2) break;
        if (!c || c.dead || !c.mesh || hit.indexOf(c) >= 0) continue;
        if (hit.some(h => h.mesh.position.distanceTo(c.mesh.position) < 12)) { safeHurt(c, st.zap * 18); if (stunT) c.evoStun = stunT; extra++; }
      }
    }
  }
  if (hpDrop) {
    C.strikes++;
    if (fxOn('spines') && spinesCd <= 0) {
      spinesCd = 6;
      for (const c of npcs) if (c && !c.dead && c.mesh && c.mesh.position.distanceTo(b.position) < 6) safeHurt(c, 8);
    }
    if (has('b1') && equipped('b1')) {
      let near = null, nd = 6;
      for (const c of npcs) if (c && !c.dead && c.k.dmg > 0 && c.mesh) { const d = c.mesh.position.distanceTo(b.position); if (d < nd) { nd = d; near = c; } }
      if (near) safeHurt(near, 4);
    }
  }
  for (const c of npcs) if (c && c.evoStun > 0) { c.evoStun -= dt; if (c._px) c.mesh.position.copy(c._px); }
  for (const c of npcs) {
    if (c && c._wasDead === false && c.dead === true && biteFired) C.taken++;
    if (c) c._wasDead = !!c.dead;
  }
  prevBite = me.bite; prevZap = me.zapCd; prevHp = me.hp;
  saveWorld(false);
  hudT += dt;
  if (hudT > 1) { hudT = 0; refreshHUD(); }
  saveThrottled();
}
function safeHurt(c, d) { try { window.hurt(c, d); } catch (e) {} }
const OU = window.update;
if (typeof OU === 'function') window.update = function (dt, t) { pre(dt); OU(dt, t); post(dt, t); };
let saveT = 0;
function saveThrottled() { clearTimeout(saveT); saveT = setTimeout(save, 800); }
/* DNA intake: bank both currencies, defer stage decisions to this module. */
window.gain = function (n) { const m = g('me'); if (!m) return; m.dna += n; m.total += n; checkStage(); };

/* ── Lab / editor hooks: autosave the body, restore its name ─────────── */
const ORF = window.refresh;
if (typeof ORF === 'function') {
  window.refresh = function () { const r = ORF.apply(this, arguments); scheduleDesignSave(); return r; };
}
const ORB = window.rebuild;
if (typeof ORB === 'function') {
  window.rebuild = function () { const r = ORB.apply(this, arguments); scheduleDesignSave(); return r; };
}
const OLAB = window.openLab;
if (typeof OLAB === 'function') {
  window.openLab = function () {
    const r = OLAB.apply(this, arguments);
    try {
      const el = document.getElementById('creature-name');
      if (el && lastName && !el.value) el.value = lastName;
    } catch (e) {}
    return r;
  };
}

/* ── HUD strip + launcher ───────────────────────────────────────────── */
let strip, launchBtn;
function buildChrome() {
  strip = document.createElement('div');
  strip.id = 'evo-strip';
  document.body.appendChild(strip);
  launchBtn = document.createElement('button');
  launchBtn.id = 'evo-launch'; launchBtn.type = 'button';
  launchBtn.setAttribute('aria-label', 'Open Evolution Tree (T)');
  launchBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v6M12 9c-4 0-6 3-6 6M12 9c4 0 6 3 6 6M6 15v3M18 15v3M12 9v9"/><circle cx="12" cy="3" r="1.6"/><circle cx="6" cy="19.4" r="1.6"/><circle cx="18" cy="19.4" r="1.6"/><circle cx="12" cy="19.4" r="1.6"/></svg>' +
    '<span class="el-txt"><span class="el-main">EVOLUTION TREE</span><span class="el-sub">PRESS T</span></span><span class="el-badge" id="evo-badge"></span>';
  document.body.appendChild(launchBtn);
  launchBtn.onclick = () => openTree();
  const actions = document.querySelector('.menu-actions');
  if (actions && !document.getElementById('evo-menu-btn')) {
    const b = document.createElement('button');
    b.id = 'evo-menu-btn'; b.type = 'button'; b.className = 'secondary-button';
    b.innerHTML = 'EVOLUTION TREE <span>✦</span>';
    b.onclick = () => openTree();
    actions.appendChild(b);
  }
  refreshHUD();
}
function refreshHUD() {
  const me = g('me'); if (!strip || !me) return;
  const e = stageEligible();
  strip.innerHTML =
    '<span class="es-stage">' + stageName(me.stage) + '</span>' +
    '<span class="es-life">LIFETIME <b>' + Math.round(me.total) + '</b></span>' +
    '<span class="es-cap">GENOME <b>' + used() + '/' + capacity() + '</b></span>' +
    (e && e.ready ? '<button class="es-go" id="es-go">EVOLVE READY</button>' : '');
  const go = document.getElementById('es-go');
  if (go) go.onclick = evolve;
  const badge = document.getElementById('evo-badge');
  if (badge) badge.textContent = S.unlocked.length + '/' + AB.length;
  document.body.classList.toggle('evo-ready', !!(e && e.ready));
}
function say(t) { try { window.say(t); } catch (e) {} }

/* ── tree UI ────────────────────────────────────────────────────────── */
const ui = { open: false, sel: null, root: null, wasMenu: false };
const W = 1330, H = 880;
const bx = i => 115 + i * 218, ty = t => 165 + (t - 1) * 165;
function nodePos(a) {
  if (a[1].length > 1) {
    const i0 = BR.findIndex(b => b[0] === a[1][0]), i1 = BR.findIndex(b => b[0] === a[1][1]);
    return [(bx(i0) + bx(i1)) / 2, ty(3) + 82];
  }
  return [bx(BR.findIndex(b => b[0] === a[1][0])), ty(a[2])];
}
function buildTree() {
  ui.root = document.createElement('div');
  ui.root.id = 'evo';
  ui.root.setAttribute('role', 'dialog'); ui.root.setAttribute('aria-modal', 'true');
  ui.root.setAttribute('aria-label', 'Evolution Tree');
  ui.root.innerHTML =
    '<div class="ev-scrim"></div><div class="ev-shell">' +
    '<header class="ev-head"><div class="ev-mark"><b>EVOLUTION TREE</b><span>BIOMORPH · ADVANCED EVOLUTION SYSTEM</span></div>' +
    '<div class="ev-dna"><span>SPENDABLE <b id="ev-dna">0</b></span><span>LIFETIME <b id="ev-life">0</b></span></div>' +
    '<div class="ev-capwrap"><span class="ev-caplab">GENOME CAPACITY</span><div class="ev-cap"><i id="ev-capfill"></i></div><b id="ev-captxt">0/0</b></div>' +
    '<div class="ev-tools"><button class="ev-btn" id="ev-respec" type="button">RESPEC (70% REFUND)</button><button class="ev-btn ev-close" id="ev-close" type="button">CLOSE</button></div></header>' +
    '<div class="ev-rail" id="ev-rail"></div>' +
    '<div class="ev-body"><div class="ev-canvas" id="ev-canvas"></div><aside class="ev-insp" id="ev-insp"></aside></div>' +
    '</div>';
  document.body.appendChild(ui.root);
  document.getElementById('ev-close').onclick = () => closeTree(false);
  document.getElementById('ev-respec').onclick = respec;
}
function render() {
  if (!ui.root) return;
  const me = g('me') || { dna: 0, total: 0, stage: 0 };
  document.getElementById('ev-dna').textContent = Math.round(me.dna);
  document.getElementById('ev-life').textContent = Math.round(me.total);
  document.getElementById('ev-captxt').textContent = used() + '/' + capacity();
  document.getElementById('ev-capfill').style.width = (capacity() ? used() / capacity() * 100 : 0) + '%';
  const e = stageEligible();
  let rail = '<div class="ev-stages">';
  for (let i = 0; i < 6; i++) {
    rail += '<span class="ev-st' + (i === me.stage ? ' on' : i < me.stage ? ' done' : '') + '"><b>' + (i + 1) + '</b>' + stageName(i) + '<small>' + CFG.thresholds[i] + ' DNA · ' + CFG.slots[i] + ' slots</small></span>';
  }
  rail += '</div>';
  if (e) {
    rail += '<div class="ev-next"><span class="ev-nextlab">NEXT STAGE · ' + stageName(e.n) + '</span>' +
      '<span class="ev-req' + (e.dna ? ' ok' : '') + '">' + (e.dna ? '✓' : '○') + ' Lifetime DNA ' + Math.round(me.total) + ' / ' + CFG.thresholds[e.n] + '</span>' +
      '<span class="ev-req' + (e.ms ? ' ok' : '') + '">' + (e.ms ? '✓' : '○') + ' ' + MILE[e.n][0] + '</span>' +
      (e.ready ? '<button class="ev-evolve" id="ev-evolve">EVOLVE NOW</button>' : '') + '</div>';
  } else rail += '<div class="ev-next"><span class="ev-nextlab">FINAL STAGE REACHED</span><span class="ev-req ok">✓ Exceptional</span></div>';
  document.getElementById('ev-rail').innerHTML = rail;
  const eb = document.getElementById('ev-evolve'); if (eb) eb.onclick = evolve;
  let svg = '<svg class="ev-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">';
  for (let i = 0; i < 6; i++) {
    const col = BR[i][2];
    svg += '<line x1="' + bx(i) + '" y1="60" x2="' + bx(i) + '" y2="' + ty(4) + '" stroke="' + col + '" stroke-opacity=".22" stroke-width="2"/>';
    for (let t = 1; t < 4; t++) svg += '<line x1="' + bx(i) + '" y1="' + ty(t) + '" x2="' + bx(i) + '" y2="' + ty(t + 1) + '" stroke="' + col + '" stroke-opacity=".3" stroke-width="2"/>';
  }
  for (const a of AB) if (a[1].length > 1) {
    const p = nodePos(a);
    for (const br of a[1]) {
      const q2 = [bx(BR.findIndex(b => b[0] === br)), ty(2)];
      svg += '<path d="M' + q2[0] + ' ' + q2[1] + ' Q' + q2[0] + ' ' + p[1] + ' ' + p[0] + ' ' + p[1] + '" fill="none" stroke="#d8c58a" stroke-opacity=".35" stroke-width="2" stroke-dasharray="5 4"/>';
    }
  }
  svg += '</svg>';
  let nodes = '';
  for (const a of AB) {
    const p = nodePos(a), stt = abilityState(a[0]);
    const cls = equipped(a[0]) ? 'eq' : has(a[0]) ? 'own' : stt.ok ? 'can' : 'lock';
    const col = a[1].length > 1 ? '#d8c58a' : BR.find(b => b[0] === a[1][0])[2];
    nodes += '<button type="button" class="ev-node ' + cls + (ui.sel === a[0] ? ' sel' : '') + '" data-id="' + a[0] + '" style="--nc:' + col + ';left:' + p[0] + 'px;top:' + p[1] + 'px" aria-label="' + a[3] + '">' +
      '<span class="ev-ring"></span><span class="ev-core">' + a[2] + '</span>' +
      '<span class="ev-nm">' + a[3] + '</span><span class="ev-cost">' + (has(a[0]) ? (equipped(a[0]) ? 'EQUIPPED' : 'OWNED') : a[3] + ' DNA · ' + a[4] + ' CAP') + '</span></button>';
  }
  let mast = '<div class="ev-mast">';
  for (const b of BR) mast += '<span style="color:' + b[2] + '">' + b[1] + ' <b>' + mastery(b[0]) + '/4</b></span>';
  mast += '</div>';
  document.getElementById('ev-canvas').innerHTML = mast + svg + '<div class="ev-nodes" style="width:' + W + 'px;height:' + H + 'px">' + nodes + '</div>';
  document.getElementById('ev-canvas').querySelectorAll('.ev-node').forEach(n => { n.onclick = () => { ui.sel = n.dataset.id; render(); }; });
  const insp = document.getElementById('ev-insp');
  if (!ui.sel) {
    insp.innerHTML = '<div class="ev-i-empty"><b>SELECT A NODE</b><p>Click any ability in the tree to inspect its effects, requirements, DNA cost and genome capacity. Unlocking is permanent; equipping is free and limited only by capacity.</p></div>';
  } else {
    const a = ABY[ui.sel], stt = abilityState(ui.sel);
    const reqs = [];
    reqs.push(['Stage ' + stageName(a[2] >= 4 ? 4 : a[2]), (g('me') || { stage: 0 }).stage >= (a[2] >= 4 ? 4 : a[2])]);
    for (const br of a[1]) reqs.push([brName(br) + ' mastery ' + (a[1].length > 1 ? 2 : a[2] - 1), mastery(br) >= (a[1].length > 1 ? 2 : a[2] - 1)]);
    if (a[7] && a[7].req) for (const r of a[7].req) reqs.push([ABY[r][3], has(r)]);
    if (DEEDS[ui.sel]) reqs.push([DEEDS[ui.sel][0], DEEDS[ui.sel][1]()]);
    reqs.push([a[3] + ' DNA', (g('me') || { dna: 0 }).dna >= a[3]]);
    insp.innerHTML = '<div class="ev-i-head" style="--nc:' + (a[1].length > 1 ? '#d8c58a' : BR.find(b => b[0] === a[1][0])[2]) + '"><b>' + a[3] + '</b><span>' + a[1].map(brName).join(' + ') + ' · TIER ' + a[2] + '</span></div>' +
      '<p class="ev-i-desc">' + a[6] + '</p>' +
      '<div class="ev-i-nums"><span>DNA COST <b>' + a[3] + '</b></span><span>CAPACITY <b>' + a[4] + '</b></span></div>' +
      '<ul class="ev-i-reqs">' + reqs.map(r => '<li class="' + (r[1] ? 'ok' : '') + '">' + (r[1] ? '✓' : '○') + ' ' + r[0] + '</li>').join('') + '</ul>' +
      (has(ui.sel)
        ? '<div class="ev-i-acts"><button class="ev-btn ' + (equipped(ui.sel) ? 'ev-on' : 'ev-primary') + '" id="ev-eq">' + (equipped(ui.sel) ? 'UNEQUIP' : 'EQUIP') + '</button></div>'
        : '<div class="ev-i-acts"><button class="ev-btn ev-primary" id="ev-unlock"' + (stt.ok ? '' : ' disabled') + '>UNLOCK · ' + a[3] + ' DNA</button>' + (stt.ok ? '' : '<p class="ev-i-why">' + stt.why + '</p>') + '</div>');
    const ub = document.getElementById('ev-unlock'); if (ub) ub.onclick = () => unlock(ui.sel);
    const qb = document.getElementById('ev-eq'); if (qb) qb.onclick = () => toggleEquip(ui.sel);
  }
}
function openTree() {
  if (ui.open) return;
  try { if (document.getElementById('editor') && !document.getElementById('editor').hidden) return; } catch (e) {}
  ui.open = true; ui.wasMenu = !!(document.getElementById('start') && !document.getElementById('start').hidden);
  try { window.paused = true; } catch (e) {}
  try { for (const k in window.keys) delete window.keys[k]; } catch (e) {}
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  const st = document.getElementById('start'); if (st) st.hidden = true;
  ui.root.classList.add('on');
  document.body.classList.add('evo-open');
  render();
}
function closeTree(toWater) {
  if (!ui.open) return;
  ui.open = false;
  ui.root.classList.remove('on');
  document.body.classList.remove('evo-open');
  save(); saveWorld(true); saveDesign();
  if (ui.wasMenu && !toWater) { const st = document.getElementById('start'); if (st) st.hidden = false; return; }
  try { window.dive(); } catch (e) { try { window.paused = false; window.renderer.domElement.requestPointerLock(); } catch (x) {} }
}
addEventListener('keydown', e => {
  const tag = (e.target && e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (!ui.open) {
    if (e.code === 'KeyT' && !e.repeat) { e.preventDefault(); e.stopPropagation(); openTree(); }
    return;
  }
  if (e.code === 'Escape' || (e.code === 'KeyT' && !e.repeat)) { e.preventDefault(); e.stopPropagation(); closeTree(false); return; }
  e.stopPropagation();
}, true);
document.addEventListener('pointerlockchange', () => {
  if (!ui.open) return;
  const st = document.getElementById('start'); if (st) st.hidden = true;
  try { window.paused = true; } catch (e) {}
});
function flushAll() { save(); saveWorld(true); saveDesign(); }
addEventListener('beforeunload', flushAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushAll(); });

/* ── public API ─────────────────────────────────────────────────────── */
window.BIOMORPH_EVOLUTION = {
  has, equipped, mastery, slots, capacity, used,
  stage: () => (g('me') || { stage: 0 }).stage,
  lifetime: () => (g('me') || { total: 0 }).total,
  spendable: () => (g('me') || { dna: 0 }).dna,
  stageEligible, checkStage, evolve, unlock, toggleEquip, respec,
  modifiers, counters: C, abilities: ABY, open: openTree,
  saveAll: flushAll
};

/* ── boot ───────────────────────────────────────────────────────────── */
load();
restoreWorld();
restoreDesign();
buildChrome();
buildTree();
try {
  window.rebuild();
  const me = g('me');
  if (me) me.hp = Math.min(me.hp, window.maxHp());
} catch (e) {}
save();
saveWorld(true);
refreshHUD();
})();
