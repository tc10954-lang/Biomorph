/* ═══════════════════════════════════════════════════════════════════════
   BIOMORPH — MARINE DISCOVERY JOURNAL
   ---------------------------------------------------------------------
   OBSERVE  hold Q on a calm subject from outside its alert radius,
            near-stationary, unbroken        ->  CATALOGUED
   DISSECT  take specimens of it             ->  ANALYSED
   Studying suppresses your bite and pins dash energy at zero.
   Tiers unlock Evolution Lab anatomy and permanent DNA bonuses.
   All stats / habitats / anatomy / food web are DERIVED from the live
   simulation. NOTES holds prose only. editor.js is NOT modified — the
   Lab's own refresh() and selectOrPlace() are wrapped additively.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__biomorphJournal) return;
  window.__biomorphJournal = true;

  /* ── helpers ───────────────────────────────────────────────────────── */
  const q = (s, r) => (r || document).querySelector(s);
  const qa = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const byId = id => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hex = n => '#' + ((n >>> 0) & 0xffffff).toString(16).padStart(6, '0');
  const rgba = (n, a) => { const v = (n >>> 0) & 0xffffff; return 'rgba(' + (v >> 16 & 255) + ',' + (v >> 8 & 255) + ',' + (v & 255) + ',' + a + ')'; };
  const rgbaCss = (css, a) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(css).trim());
    if (!m) return 'rgba(98,240,220,' + a + ')';
    const v = parseInt(m[1], 16);
    return 'rgba(' + (v >> 16 & 255) + ',' + (v >> 8 & 255) + ',' + (v & 255) + ',' + a + ')';
  };
  const num = n => String(Math.round(n * 10) / 10);
  const titleCase = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ── live handles on the game ──────────────────────────────────────── */
  let KIND = null, ZON = null, HOM = null, SPT = null, NPC = [], ME = null, CAT = null;
  let FLOOR = null, RAD = null, MAKE = null, WIG = null, SCN = null;
  try { KIND = KINDS; } catch (e) {}
  try { ZON = ZONES; } catch (e) {}
  try { HOM = HOMES; } catch (e) {}
  try { SPT = SPOTS; } catch (e) {}
  try { NPC = npcs; } catch (e) {}
  try { ME = me; } catch (e) {}
  try { CAT = CATALOG; } catch (e) {}
  try { FLOOR = floorY; } catch (e) {}
  try { RAD = radii; } catch (e) {}
  try { MAKE = makeCreature; } catch (e) {}
  try { WIG = wiggle; } catch (e) {}
  try { SCN = scene; } catch (e) {}
  const TH = window.THREE;
  if (!FLOOR) FLOOR = () => -19;
  if (!RAD) RAD = () => [.7, .65, 1.1];
  if (!WIG) WIG = function () {};

  const gBody = () => { try { return body || null; } catch (e) { return null; } };
  const gStats = () => { try { return stats || null; } catch (e) { return null; } };
  const gPaused = () => { try { return !!paused; } catch (e) { return true; } };
  const sPaused = v => { try { paused = v; } catch (e) {} };
  const gMap = () => { try { return !!mapOpen; } catch (e) { return false; } };
  const gTool = () => { try { return tool; } catch (e) { return null; } };
  const gCam = () => { try { return camera || null; } catch (e) { return null; } };
  const clearKeys = () => { try { for (const k in keys) delete keys[k]; } catch (e) {} };
  const callDive = () => { try { dive(); return true; } catch (e) { return false; } };
  const gSay = t => { try { say(t); } catch (e) {} };
  const gGain = n => { try { gain(n); } catch (e) {} };
  const st = () => gStats() || { hp: 60, speed: 12, guard: 0, reach: 0, lure: 0, zap: 0, bite: 10 };
  const shown = id => { const e = byId(id); return !!e && !e.hidden; };

  /* ── prose annotations ─────────────────────────────────────────────── */
  const NOTES = {
    nibbler: {
      name: 'Sunlit Nibbler', latin: 'Micromordax lucidus',
      blurb: 'A thumb-sized plankton hoover and the reef\'s most reliable lunch. Nibblers hold loose shoals in the sunlit lanes and scatter the instant anything larger closes on them.',
      diet: 'Filters suspended plankton from open water, breaking off to graze any drifting mote it can reach before its neighbours do.',
      temper: 'Timid and profoundly social. It reads your silhouette long before you read its own, and it will not approach a lure it can see.',
      note: 'Shoal cohesion is strongest in still water. A lone nibbler is usually a nibbler that has already lost an argument.'
    },
    grazer: {
      name: 'Kelp Grazer', latin: 'Phycovora viridis',
      blurb: 'A soft-bodied cropper of the weed beds. Grazers work the kelp margins for plankton and vanish into the fronds the moment a shadow crosses them.',
      diet: 'Crops plankton trapped in the kelp canopy, preferring the still water inside the weed to the open current.',
      temper: 'Nervous, but stubborn about territory. When pressed it makes for the nearest frond stand and holds almost motionless inside it.',
      note: 'Concealment is behavioural, not structural — the grazer has no camouflage organ. It simply knows where the shadows are.'
    },
    snapper: {
      name: 'Reef Snapper', latin: 'Dentiraptor ruber',
      blurb: 'The reef\'s working predator. Twin jaw rows and a reinforced tail let it run down nibblers and grazers across open sand, then return to the coral to digest.',
      diet: 'Active pursuit hunter. It selects the smallest thing in range, chases it down, then observes a short satiation interval before hunting again.',
      temper: 'Bold, opportunistic, and disinclined to abandon a chase. It will strike a creature its own size if provoked, but prefers easy meals.',
      note: 'The second jaw row is a replacement set, not a weapon upgrade — it grows in after the first is worn down on armour.'
    },
    lurker: {
      name: 'Kelp Lurker', latin: 'Insidiator umbrae',
      blurb: 'An ambusher built for patience. The lurker sits almost motionless in the weed and ruins, drifting at a fraction of normal cruise until something edible wanders inside its strike window.',
      diet: 'Sit-and-wait piscivore. It ignores distant prey entirely and commits only when a target is already close.',
      temper: 'Cold, and short-tempered at close range. Its detection bubble is small, which makes it far more dangerous than its speed suggests.',
      note: 'Measured drift is roughly one twentieth of normal cruise. If the weed appears empty, assume it is not.'
    },
    deep: {
      name: 'Trench Deepstalker', latin: 'Bathyvenator caeruleus',
      blurb: 'A heavy, plated hunter of the cold trench and the vent outflow. Armoured flanks and a doubled tail make it slow to turn but very hard to hurt.',
      diet: 'Apex-adjacent predator of the deep water. It takes snappers and lurkers as readily as smaller fare.',
      temper: 'Territorial and unbothered by injury. It gives ground to nothing smaller than the Terror itself.',
      note: 'Vent-field specimens carry a warmer hue than trench specimens. Same species, different water.'
    },
    boss: {
      name: 'Terror of the Reef', latin: 'Terrormax abyssalis',
      blurb: 'The apex animal of The Shallows. Triple jaw rows, full dorsal plating and a crown of spines make it effectively unkillable until you have grown into something that can trade blows.',
      diet: 'Consumes anything in the lair basin that is measurably smaller than itself, which is everything.',
      temper: 'Aggressive at extreme range and leashed to its territory. It pursues far further than any other species, then breaks off at the basin edge.',
      note: 'The red beacon marks the centre of its territory, not the animal. It patrols. Bring armour, and bring a route out.'
    }
  };

  const ANATOMY = {
    eye: { label: 'Optic cluster', colour: '#eaffff', desc: 'Paired lateral eyes. Source of the detection cone the animal uses to notice you.', icon: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6"/>' },
    fin: { label: 'Pectoral fins', colour: '#62f0dc', desc: 'Lateral steering surfaces. Sets turn response during pursuit and escape.', icon: '<path d="M4 12c5-6 11-6 16 0-5 6-11 6-16 0z"/>' },
    tail: { label: 'Caudal drive', colour: '#62f0dc', desc: 'Primary thrust. Extra tail mass raises sustained cruise speed.', icon: '<path d="M4 12h9M13 6l7 6-7 6z"/>' },
    jaw: { label: 'Jaw rows', colour: '#ff426f', desc: 'Biting apparatus. Each row adds reach and bite force in contact.', icon: '<path d="M4 8l8 4 8-4M4 16l8-4 8 4"/>' },
    armour: { label: 'Dorsal plating', colour: '#8a6bff', desc: 'Fused dorsal plates. Absorbs incoming bite damage before the body does.', icon: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>' },
    spike: { label: 'Defensive spines', colour: '#ffb13d', desc: 'Rigid spines. Returns damage to anything that bites the animal.', icon: '<path d="M12 3l2.4 6.2L21 12l-6.6 2.8L12 21l-2.4-6.2L3 12l6.6-2.8z"/>' }
  };

  const THREAT = [
    { min: 22, label: 'APEX THREAT', colour: '#ff426f', cls: 'bad', text: 'Lethal. Do not engage without heavy plating and an escape route.' },
    { min: 16, label: 'HIGH THREAT', colour: '#ff8a3d', cls: 'bad', text: 'Severe. A short exchange will end a small creature.' },
    { min: 10, label: 'MODERATE', colour: '#ffb13d', cls: 'warn', text: 'Dangerous in numbers or in confined water.' },
    { min: 1, label: 'LOW THREAT', colour: '#62f0dc', cls: '', text: 'Will bite, but rarely decides a fight on its own.' },
    { min: 0, label: 'HARMLESS', colour: '#b8ff5c', cls: 'hi', text: 'No offensive capability. Safe to approach and observe.' }
  ];
  const threatOf = d => THREAT.find(t => d >= t.min) || THREAT[THREAT.length - 1];
  const TIER = [
    { label: 'UNIDENTIFIED', colour: '#6d939e' },
    { label: 'CATALOGUED', colour: '#62f0dc' },
    { label: 'ANALYSED', colour: '#8a6bff' }
  ];

  /* Parts the Lab already gives you at spawn, plus what each species teaches. */
  const FREE_PARTS = ['eye', 'fin', 'tail'];
  const TEACH = {
    nibbler: { 1: ['whisker'], 2: ['gills'] },
    grazer: { 1: ['frill'], 2: ['eelTail'] },
snapper: { 1: ['pectoral'], 2: ['fan'] },
     lurker: { 1: ['spike', 'tentacle'], 2: ['horn'] },
    deep: { 1: ['armour', 'dorsal'], 2: ['toxin'] },
    boss: { 1: ['lure'], 2: ['zap'] }
  };
  const partName = id => (CAT && CAT[id] && CAT[id][0]) || titleCase(id);
  const partEffect = id => (CAT && CAT[id] && CAT[id][3]) || '';
  const partCost = id => (CAT && CAT[id] && CAT[id][1]) || 0;

  function partSource(id) {
    if (FREE_PARTS.indexOf(id) >= 0) return null;
    for (const kind in TEACH) {
      for (const t of [1, 2]) if ((TEACH[kind][t] || []).indexOf(id) >= 0) return { kind, tier: t };
    }
    return null;
  }
  function partOpen(id) {
    const src = partSource(id);
    if (!src) return true;
    return tierOf(src.kind) >= src.tier;
  }
  function lockReason(id) {
    const src = partSource(id);
    if (!src || partOpen(id)) return null;
    const m = model(src.kind);
    const known = tierOf(src.kind) >= 1;
    const who = known ? m.name : 'an unidentified species (' + m.no + ')';
    return src.tier === 1
      ? 'Locked — catalogue ' + who + ' by studying it in the water.'
      : 'Locked — analyse ' + who + ' by taking ' + m.need + ' specimen' + (m.need === 1 ? '' : 's') + '.';
  }
window.BIOMORPH_JOURNAL = {
  researchReason: lockReason,
  tierOf: id => tierOf(id),
  countTier: t => countTier(t),
  takenTotal: () => roster.reduce((a, k) => a + ((db.entries[k] && db.entries[k].taken) || 0), 0),
  hitsTotal: () => roster.reduce((a, k) => a + ((db.entries[k] && db.entries[k].hits) || 0), 0)
};
const _researchLock = lockReason;
lockReason = id => (window.BIOMORPH_EVOLUTION ? window.BIOMORPH_EVOLUTION.reason(id) : _researchLock(id));
if (!window.BIOMORPH_UNLOCKS) window.BIOMORPH_UNLOCKS = id => lockReason(id);
  /* ── derived model ─────────────────────────────────────────────────── */
  const ORDER = ['nibbler', 'grazer', 'snapper', 'lurker', 'deep', 'boss'];
  const roster = KIND ? Object.keys(KIND).sort((a, b) => {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return (KIND[a].size || 0) - (KIND[b].size || 0);
  }) : [];
  const TOTAL = roster.length;

  const zonesFor = kind => ((HOM && HOM[kind]) || []).map(id => ZON && ZON[id]).filter(Boolean);
  const engageRadius = kind => (kind === 'boss' ? 35 : kind === 'lurker' ? 14 : 22);
  function alertRadius(kind) {
    const k = KIND[kind];
    if (k.dmg > 0) return engageRadius(kind);
    const s = gStats();
    return (s && s.lure) ? 0 : 10;
  }
  const idleFactor = kind => (kind === 'lurker' ? .05 : .35);
  const studyTime = kind => 4 + KIND[kind].size * 1.6;
  const specimensNeeded = kind => clamp(Math.round(KIND[kind].n / 12), 1, 4);
  const dnaBonus = t => (t >= 2 ? 1 : t >= 1 ? .5 : 0);

  function anatomyFor(k) {
    const p = k.parts || {};
    const want = { eye: 1, fin: 1, tail: 1 + ((p.tail || 0) > 1 ? 1 : 0), jaw: p.jaws || 0, armour: p.armour || 0, spike: p.spikes || 0 };
    const out = [];
    for (const id in want) {
      const n = want[id];
      if (!n) continue;
      const spots = ((SPT && SPT[id]) || []).slice(0, n);
      let count = 0;
      for (const u of spots) {
        const l = Math.hypot(u[0], u[1], u[2]) || 1;
        count += Math.abs(u[0] / l) < .015 ? 1 : 2;
      }
      if (!count) count = n;
      const meta = ANATOMY[id] || { label: titleCase(id), colour: '#62f0dc', desc: 'Recorded anatomical feature.', icon: '<circle cx="12" cy="12" r="7"/>' };
      out.push({ id, count, label: meta.label, colour: meta.colour, desc: meta.desc, icon: meta.icon });
    }
    return out;
  }
  const preyOf = kind => {
    const k = KIND[kind];
    if (!k || k.dmg <= 0) return [];
    return roster.filter(o => o !== kind && KIND[o].size < k.size * .75);
  };
  const predatorsOf = kind => {
    const k = KIND[kind];
    if (!k) return [];
    return roster.filter(o => o !== kind && KIND[o].dmg > 0 && KIND[o].size > k.size * 1.3);
  };

  function model(kind) {
    const k = KIND[kind], n = NOTES[kind] || {}, zs = zonesFor(kind), th = threatOf(k.dmg);
    const s = st(), r = RAD({ len: 1, girth: 1 }), hunter = k.dmg > 0, z0 = zs[0];
    const b = gBody();
    return {
      kind, k,
      no: 'BM-' + String(roster.indexOf(kind) + 1).padStart(3, '0'),
      name: n.name || titleCase(kind),
      latin: n.latin || 'Species incognita',
      blurb: n.blurb || 'A recorded species of The Shallows. Field prose pending further observation.',
      dietNote: n.diet || (hunter ? 'Predatory. Selects smaller animals within range.' : 'Plankton feeder.'),
      temperNote: n.temper || 'Temperament under study.',
      researcher: n.note || 'No researcher annotation on file yet.',
      colour: hex(k.color), soft: rgba(k.color, .17),
      threat: th, zones: zs, hunter,
      seabed: z0 ? FLOOR(z0.x, z0.z) : -19,
      trophic: hunter ? (kind === 'boss' ? 'Apex predator' : kind === 'lurker' ? 'Ambush piscivore' : 'Pursuit piscivore')
        : (kind === 'grazer' ? 'Kelp planktivore' : 'Shoaling planktivore'),
      alert: alertRadius(kind), engage: engageRadius(kind), idle: idleFactor(kind),
study: studyTime(kind) * (window.BIOMORPH_EVOLUTION ? window.BIOMORPH_EVOLUTION.modifiers.studyMul() : 1), need: specimensNeeded(kind),
       length: 2 * r[2] * k.size, girth: 2 * r[0] * k.size,
      playerLength: 2 * r[2] * (b && b.scale ? b.scale.x : 1),
      strikePct: s.hp ? clamp(k.dmg * (1 - (s.guard || 0)) / s.hp * 100, 0, 100) : 0,
      faster: k.speed > (s.speed || 12),
      anatomy: anatomyFor(k), prey: preyOf(kind), predators: predatorsOf(kind),
      schools: kind === 'nibbler', hides: kind === 'grazer',
      teach: TEACH[kind] || { 1: [], 2: [] }
    };
  }

  /* ── persistence ───────────────────────────────────────────────────── */
  const KEY = 'biomorph.journal.v2';
  const blank = () => ({ v: 2, entries: {}, seen: {}, settings: { sound: true, filter: 'all', sort: 'index', selected: null } });
  let db = blank();
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem('biomorph.journal.v1');
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') {
        db = blank();
        db.entries = p.entries && typeof p.entries === 'object' ? p.entries : {};
        db.seen = p.seen && typeof p.seen === 'object' ? p.seen : {};
        db.settings = Object.assign(db.settings, p.settings || {});
        for (const k in db.entries) {
          const e = db.entries[k];
          if (!e) continue;
          if (e.found && typeof e.tier !== 'number') e.tier = 1;
          if (typeof e.taken !== 'number') e.taken = 0;
        }
      }
    }
  } catch (e) { db = blank(); }
  let saveT = 0;
  function save(now) {
    if (now) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} return; }
    clearTimeout(saveT); saveT = setTimeout(() => save(true), 320);
  }
  const rec = kind => db.entries[kind];
  function tierOf(kind) { const e = db.entries[kind]; return e && e.found ? (e.tier || 1) : 0; }
  const countTier = t => roster.filter(k => tierOf(k) >= t).length;
  const rumoured = kind => zonesFor(kind).some(z => z.seen);
  const openPartCount = () => (CAT ? Object.keys(CAT) : []).filter(partOpen).length;

  /* ── audio ─────────────────────────────────────────────────────────── */
  const AU = { ctx: null, master: null, bed: null, ready: false, last: {} };
  function audioInit() {
    if (AU.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { AU.ctx = new AC(); } catch (e) { return; }
    const c = AU.ctx;
    AU.master = c.createGain(); AU.master.gain.value = db.settings.sound ? .5 : 0;
    AU.master.connect(c.destination);
    const n = Math.floor(c.sampleRate * 2), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * .6;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 230; lp.Q.value = .7;
    const g = c.createGain(); g.gain.value = 0;
    src.connect(lp); lp.connect(g); g.connect(AU.master); src.start();
    const lfo = c.createOscillator(); lfo.frequency.value = .07;
    const lg = c.createGain(); lg.gain.value = 65;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    AU.bed = g; AU.ready = true;
  }
  const bedTo = v => { if (AU.ready) AU.bed.gain.setTargetAtTime(v, AU.ctx.currentTime, .5); };
  function ping(f, dur, type, vol, slide) {
    if (!AU.ready || !db.settings.sound) return;
    const c = AU.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .12, t + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + .05);
  }
  function sfx(k) {
    if (!AU.ready || !db.settings.sound) return;
    const now = performance.now(), gap = k === 'tick' ? 200 : 55;
    if (AU.last[k] && now - AU.last[k] < gap) return;
    AU.last[k] = now;
    if (k === 'catalogue') { ping(523, .5, 'sine', .16, 1046); setTimeout(() => ping(784, .55, 'triangle', .11, 1568), 110); setTimeout(() => ping(1046, .7, 'sine', .08), 240); }
    else if (k === 'analyse') { ping(330, .5, 'triangle', .13, 660); setTimeout(() => ping(494, .6, 'sine', .1, 988), 130); setTimeout(() => ping(660, .8, 'sine', .08), 280); }
    else if (k === 'unlock') { ping(784, .2, 'triangle', .1, 1175); setTimeout(() => ping(1046, .3, 'sine', .07), 120); }
    else if (k === 'tick') ping(1320, .04, 'sine', .035);
    else if (k === 'break') ping(200, .22, 'sawtooth', .09, 84);
    else if (k === 'lock') ping(880, .1, 'sine', .05, 1180);
    else if (k === 'select') ping(660, .07, 'sine', .05, 880);
    else if (k === 'open') ping(300, .3, 'sine', .09, 620);
    else if (k === 'close') ping(620, .22, 'sine', .06, 260);
    else if (k === 'ui') ping(900, .05, 'sine', .04);
    else if (k === 'warn') ping(190, .3, 'sawtooth', .1, 90);
  }
  function setSound(v) {
    db.settings.sound = v; save();
    if (AU.ready) AU.master.gain.setTargetAtTime(v ? .5 : 0, AU.ctx.currentTime, .08);
    const b = byId('jrn-sound');
    if (b) { b.classList.toggle('off', !v); q('span', b).textContent = v ? 'AUDIO' : 'MUTED'; b.setAttribute('aria-pressed', String(v)); }
    const a = byId('jrn-audio');
    if (a) { a.classList.toggle('off', !v); a.setAttribute('aria-pressed', String(v)); a.title = v ? 'Sound on — click to mute' : 'Muted — click to unmute'; }
  }

  /* ── glyph ─────────────────────────────────────────────────────────── */
  function glyph(kind, known, W, H) {
    const k = KIND[kind], p = k.parts || {};
    W = W || 46; H = H || 31;
    const sc = clamp(.42 + k.size * .17, .42, 1);
    const cx = W * .46, cy = H * .5, rx = W * .27 * sc, ry = H * .27 * sc;
    const col = known ? hex(k.color) : '#3d5c67';
    const stroke = known ? 'rgba(234,255,255,.55)' : 'rgba(155,189,198,.4)';
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">';
    s += '<g fill="' + col + '" stroke="' + stroke + '" stroke-width="1"' + (known ? '' : ' stroke-dasharray="3 2"') + '>';
    s += '<path d="M' + (cx - rx * .95) + ' ' + cy + ' L' + (cx - rx * 2.05) + ' ' + (cy - ry * .95) + ' L' + (cx - rx * 1.75) + ' ' + cy + ' L' + (cx - rx * 2.05) + ' ' + (cy + ry * .95) + ' Z"/>';
    if ((p.tail || 0) > 1) s += '<path d="M' + (cx - rx * 1.5) + ' ' + cy + ' L' + (cx - rx * 2.5) + ' ' + (cy - ry * .5) + ' L' + (cx - rx * 2.5) + ' ' + (cy + ry * .5) + ' Z" opacity=".7"/>';
    s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"/>';
    s += '<path d="M' + (cx - rx * .1) + ' ' + (cy - ry * .9) + ' L' + (cx + rx * .25) + ' ' + (cy - ry * 2.05) + ' L' + (cx + rx * .55) + ' ' + (cy - ry * .8) + ' Z" opacity=".85"/>';
    s += '<path d="M' + (cx + rx * .1) + ' ' + (cy + ry * .55) + ' L' + (cx - rx * .35) + ' ' + (cy + ry * 1.7) + ' L' + (cx + rx * .5) + ' ' + (cy + ry * .8) + ' Z" opacity=".7"/>';
    if (known) {
      for (let i = 0; i < (p.armour || 0); i++) { const ax = cx - rx * .45 + i * rx * .55; s += '<path d="M' + (ax - rx * .2) + ' ' + (cy - ry * .75) + ' Q' + ax + ' ' + (cy - ry * 1.5) + ' ' + (ax + rx * .2) + ' ' + (cy - ry * .75) + '" fill="none" stroke="#8a6bff" stroke-width="1.6"/>'; }
      for (let i = 0; i < (p.spikes || 0); i++) { const ax = cx - rx * .3 + i * rx * .5; s += '<path d="M' + ax + ' ' + (cy - ry * .8) + ' L' + (ax + rx * .1) + ' ' + (cy - ry * 1.85) + ' L' + (ax + rx * .22) + ' ' + (cy - ry * .78) + ' Z" fill="#ffb13d" stroke="none" opacity=".9"/>'; }
      for (let i = 0; i < (p.jaws || 0); i++) { const ay = cy + ry * (.1 + i * .3); s += '<path d="M' + (cx + rx * .55) + ' ' + ay + ' L' + (cx + rx * 1.02) + ' ' + (ay + ry * .12) + '" fill="none" stroke="#ff426f" stroke-width="1.5"/>'; }
    }
    s += '</g>';
    if (known) s += '<circle cx="' + (cx + rx * .58) + '" cy="' + (cy - ry * .3) + '" r="' + Math.max(1.4, ry * .17) + '" fill="#04202e" stroke="#eaffff" stroke-width=".8"/>';
    else s += '<text x="' + cx + '" y="' + (cy + ry * .38) + '" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="' + Math.max(9, H * .34) + '" font-weight="700" fill="rgba(155,189,198,.75)">?</text>';
    return s + '</svg>';
  }

  /* ── icons + DOM ───────────────────────────────────────────────────── */
  const ICON = {
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15"/><path d="M9 8h7M9 12h5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.5 4.5"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="jw" d="M16.5 8.8a4.5 4.5 0 0 1 0 6.4"/><path class="jw" d="M19.2 6.2a8 8 0 0 1 0 11.6"/>',
    down: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4 19h16"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    star: '<path d="M12 3.5l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 10l6.1-.9z"/>',
    spin: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6.5 10v9h11v-9"/>',
    arrow: '<path d="M12 20V5"/><path d="M6 11l6-6 6 6"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15 9l-2.2 5.4L7.5 16l2.2-5.4z"/>',
    drop: '<path d="M12 3c4.5 3 7 6 7 9.5A7 7 0 0 1 5 12.5C5 9 7.5 6 12 3z"/><path d="M12 8.5v8M9 12h6"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
    blade: '<path d="M5 19L15 5l4 3-10 14z"/><path d="M5 19l3-1"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    scroll: '<path d="M6 4h12v14a3 3 0 0 1-3 3H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>'
  };
  const svg = p => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';

  const launch = document.createElement('button');
  launch.id = 'jrn-launch'; launch.type = 'button';
  launch.setAttribute('aria-label', 'Open Marine Discovery Journal (J)');
  launch.innerHTML = svg(ICON.book) +
    '<span class="jl-txt"><span class="jl-main">FIELD JOURNAL</span><span class="jl-sub">PRESS J</span></span>' +
    '<span class="jl-badge" id="jrn-badge">0/0</span>';
  document.body.appendChild(launch);

  const audioBtn = document.createElement('button');
  audioBtn.id = 'jrn-audio'; audioBtn.type = 'button';
  audioBtn.setAttribute('aria-label', 'Toggle journal sound');
  audioBtn.innerHTML = svg(ICON.sound);
  document.body.appendChild(audioBtn);

  const study = document.createElement('div');
  study.id = 'jrn-study'; study.setAttribute('aria-live', 'polite');
  study.innerHTML =
    '<div class="js-top"><span class="js-mode" id="js-mode">FIELD STUDY</span><span class="js-name" id="js-name">—</span></div>' +
    '<div class="js-track"><i class="js-fill" id="js-fill"></i></div>' +
    '<div class="js-read"><span id="js-dist">—</span><span id="js-alert">—</span></div>' +
    '<div class="js-state" id="js-state">Hold Q to study a subject.</div>' +
    '<div class="js-cost" id="js-cost"></div>';
  document.body.appendChild(study);
  const S = {
    mode: q('#js-mode', study), name: q('#js-name', study), fill: q('#js-fill', study),
    dist: q('#js-dist', study), alert: q('#js-alert', study), state: q('#js-state', study), cost: q('#js-cost', study)
  };

  const ret = document.createElement('div');
  ret.id = 'jrn-ret';
  ret.innerHTML = '<i></i><i></i><i></i><i></i><b id="jrn-ret-t">—</b>';
  document.body.appendChild(ret);
  const retT = q('#jrn-ret-t', ret);

  const toasts = document.createElement('div');
  toasts.id = 'jrn-toasts'; toasts.setAttribute('aria-live', 'polite');
  document.body.appendChild(toasts);

  const root = document.createElement('div');
  root.id = 'journal';
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Marine Discovery Journal');
  root.innerHTML =
'<div class="jrn-scrim"></div><div class="jrn-shell">' +
  '<header class="jrn-head">' +
    '<div class="jrn-mark">' + svg(ICON.drop) + '<div><b>MARINE DISCOVERY JOURNAL</b><span>BIOMORPH · THE SHALLOWS · SURVEY 01</span></div></div>' +
    '<div class="jrn-prog"><div class="jrn-ring">' +
      '<svg viewBox="0 0 52 52"><circle class="jr-bg" cx="26" cy="26" r="22"/>' +
      '<circle class="jr-mid" id="jrn-ring1" cx="26" cy="26" r="22" stroke-dasharray="138.2" stroke-dashoffset="138.2"/>' +
      '<circle class="jr-fg" id="jrn-ring2" cx="26" cy="26" r="16" stroke-dasharray="100.5" stroke-dashoffset="100.5"/></svg>' +
      '<b id="jrn-pct">0%</b></div>' +
      '<div class="jp-txt"><strong id="jrn-count">0 / 0 CATALOGUED</strong><span id="jrn-next">SURVEY IN PROGRESS</span><em id="jrn-analysed">0 ANALYSED</em></div>' +
    '</div>' +
    '<div class="jrn-tools">' +
      '<label class="jrn-search">' + svg(ICON.search) + '<input id="jrn-q" type="search" placeholder="Search species, habitat, diet…" aria-label="Search the catalogue"></label>' +
      '<select class="jrn-sel" id="jrn-sort" aria-label="Sort catalogue">' +
        '<option value="index">SORT · SPECIMEN No.</option><option value="threat">SORT · THREAT</option>' +
        '<option value="size">SORT · SIZE</option><option value="name">SORT · NAME</option><option value="recent">SORT · RECENT</option>' +
      '</select>' +
      '<button class="jrn-btn" id="jrn-proto-btn" type="button">' + svg(ICON.scroll) + '<span>PROTOCOL</span></button>' +
      '<button class="jrn-btn" id="jrn-sound" type="button" aria-pressed="true">' + svg(ICON.sound) + '<span>AUDIO</span></button>' +
      '<button class="jrn-btn" id="jrn-export" type="button">' + svg(ICON.down) + '<span>EXPORT</span></button>' +
      '<button class="jrn-btn danger" id="jrn-reset" type="button">' + svg(ICON.trash) + '<span>RESET</span></button>' +
      '<button class="jrn-btn jrn-close" id="jrn-close" type="button">' + svg(ICON.close) + '<span>CLOSE</span></button>' +
    '</div>' +
  '</header>' +
  '<div class="jrn-body">' +
    '<aside class="jrn-rail">' +
      '<div class="jrn-filters" id="jrn-filters">' +
        '<button class="jrn-chip on" data-f="all" type="button">ALL</button>' +
        '<button class="jrn-chip" data-f="known" type="button">CATALOGUED</button>' +
        '<button class="jrn-chip violet" data-f="analysed" type="button">ANALYSED</button>' +
        '<button class="jrn-chip warn" data-f="unknown" type="button">UNIDENTIFIED</button>' +
        '<button class="jrn-chip star" data-f="starred" type="button">★ MARKED</button>' +
      '</div>' +
      '<div class="jrn-list" id="jrn-list" role="listbox" aria-label="Species catalogue"></div>' +
      '<div class="jrn-rail-foot">' +
        '<div class="jrn-legend"><i class="t0"></i>UNIDENTIFIED — SILHOUETTE ONLY</div>' +
        '<div class="jrn-legend"><i class="t1"></i>CATALOGUED — OBSERVED IN THE FIELD</div>' +
        '<div class="jrn-legend"><i class="t2"></i>ANALYSED — SPECIMENS TAKEN</div>' +
      '</div>' +
    '</aside>' +
    '<section class="jrn-detail" id="jrn-detail"></section>' +
  '</div>' +
  '<div id="jrn-undo"><span id="jrn-undo-txt">Journal cleared.</span><button id="jrn-undo-btn" type="button">UNDO</button></div>' +
'</div>';
  document.body.appendChild(root);

  const listEl = q('#jrn-list', root), detailEl = q('#jrn-detail', root), badgeEl = q('#jrn-badge');

  (function integrate() {
    const actions = q('.menu-actions');
    if (actions && !byId('jrn-menu-btn')) {
      const b = document.createElement('button');
      b.id = 'jrn-menu-btn'; b.type = 'button';
      b.className = 'secondary-button jrn-menu-btn';
      b.innerHTML = 'FIELD JOURNAL <span>◈</span>';
      b.onclick = () => openJournal();
      actions.appendChild(b);
    }
    const guide = q('.control-list');
    if (guide && !byId('jrn-guide-row')) {
      const row = document.createElement('div');
      row.id = 'jrn-guide-row'; row.className = 'control-row';
      row.innerHTML = '<span class="keycap">J</span><span class="control-name">Marine Discovery Journal</span>' +
        '<span class="keycap wide">HOLD Q</span><span class="control-name">Study a calm subject</span>';
      guide.appendChild(row);
    }
  })();

  /* ── Evolution Lab integration (additive wrappers, editor.js untouched) ─ */
  function applyLabLocks() {
    const lab = byId('lab'); if (!lab) return;
    qa('[data-id]', lab).forEach(b => {
      const id = b.dataset.id;
      if (!id || id === 'cut') return;
      const reason = lockReason(id);
      let note = q('small.jf-lock', b);
      if (reason) {
        b.disabled = true;
        b.classList.add('jf-locked'); b.classList.remove('jf-open');
        b.title = reason;
        if (!note) { note = document.createElement('small'); note.className = 'jf-lock'; b.appendChild(note); }
        note.textContent = reason;
      } else {
        b.classList.remove('jf-locked');
        const src = partSource(id);
        if (src) {
          b.classList.add('jf-open');
          if (!note) { note = document.createElement('small'); note.className = 'jf-lock'; b.appendChild(note); }
          note.textContent = 'Research unlocked · ' + model(src.kind).name;
        } else if (note) { note.remove(); }
      }
    });
  }
  (function wrapLab() {
    const oRefresh = window.refresh;
    if (typeof oRefresh === 'function') {
      window.refresh = function () {
        const r = oRefresh.apply(this, arguments);
        try { applyLabLocks(); } catch (e) {}
        return r;
      };
    }
    const oPlace = window.selectOrPlace;
    if (typeof oPlace === 'function') {
      window.selectOrPlace = function (e) {
        const id = gTool();
        const reason = id && id !== 'cut' ? lockReason(id) : null;
        if (reason) { gSay(reason); sfx('warn'); return; }
        return oPlace.apply(this, arguments);
      };
    }
  })();

  /* ── alert ring in the world ───────────────────────────────────────── */
  let ring = null;
  function ensureRing() {
    if (ring || !TH || !SCN) return;
    try {
      ring = new TH.Mesh(
        new TH.TorusGeometry(1, .014, 5, 72).rotateX(Math.PI / 2),
        new TH.MeshBasicMaterial({ color: 0x62f0dc, transparent: true, opacity: .5, depthWrite: false, fog: false })
      );
      ring.visible = false; ring.frustumCulled = false; ring.renderOrder = 3;
      SCN.add(ring);
    } catch (e) { ring = null; }
  }

  /* ── specimen viewer ───────────────────────────────────────────────── */
  const Viewer = {
    ok: false, tries: 0, dead: false, pr: null, scene: null, cam: null, holder: null, env: null,
    meshes: {}, cur: null, sil: null, host: null, canvas: null, ro: null,
    th: .85, ph: 1.14, dist: 8, tth: .85, tph: 1.14, tdist: 8,
    spin: true, drag: false, px: 0, py: 0, idle: 0, radius: 2,
    build() {
      if (this.ok) return true;                 /* already initialised */
      if (this.dead || !TH || !MAKE) return false;
      this.tries++;
      if (this.tries > 3) { this.dead = true; return false; }
      let pr;
      try { pr = new TH.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
      catch (e) { return false; }
      pr.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      pr.setClearColor(0x03151f, 0);
      if ('outputColorSpace' in pr && TH.SRGBColorSpace) pr.outputColorSpace = TH.SRGBColorSpace;
      this.pr = pr; this.canvas = pr.domElement;
      this.scene = new TH.Scene();
      this.scene.fog = new TH.FogExp2(0x062434, .012);
      this.cam = new TH.PerspectiveCamera(38, 1, .05, 400);
      this.holder = new TH.Group(); this.scene.add(this.holder);
      this.scene.add(new TH.HemisphereLight(0xa9e9f2, 0x07202c, 1.05));
      const key = new TH.DirectionalLight(0xd8f7ff, 1.45); key.position.set(-5, 7, 6); this.scene.add(key);
      const rim = new TH.DirectionalLight(0xffb13d, 1.1); rim.position.set(6, 2.5, -5); this.scene.add(rim);
      const fill = new TH.DirectionalLight(0x8a6bff, .72); fill.position.set(0, -4, 4); this.scene.add(fill);
      this.key = key;
      this.env = new TH.Group(); this.scene.add(this.env);
      const disc = new TH.Mesh(new TH.CircleGeometry(9, 48).rotateX(-Math.PI / 2),
        new TH.MeshBasicMaterial({ color: 0x0a3446, transparent: true, opacity: .5 }));
      disc.position.y = -2.6; this.env.add(disc);
      const grid = new TH.GridHelper(18, 18, 0x1d6d80, 0x0e3b4c);
      grid.position.y = -2.58; grid.material.transparent = true; grid.material.opacity = .45; this.env.add(grid);
      this.ring = new TH.Mesh(new TH.TorusGeometry(4.2, .035, 6, 64).rotateX(Math.PI / 2),
        new TH.MeshBasicMaterial({ color: 0x62f0dc, transparent: true, opacity: .5 }));
      this.ring.position.y = -2.5; this.env.add(this.ring);
      const N = 150, pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() * 2 - 1) * 9;
        pos[i * 3 + 1] = (Math.random() * 2 - 1) * 6;
        pos[i * 3 + 2] = (Math.random() * 2 - 1) * 9;
      }
      const g = new TH.BufferGeometry();
      g.setAttribute('position', new TH.BufferAttribute(pos, 3));
      this.motes = new TH.Points(g, new TH.PointsMaterial({ color: 0xb6f8f5, size: .075, transparent: true, opacity: .5, depthWrite: false }));
      this.env.add(this.motes);
      this.sil = new TH.MeshStandardMaterial({ color: 0x0e2b38, roughness: .95, metalness: 0, emissive: 0x061a24, emissiveIntensity: .6 });
      this.ok = true; this.bind(); return true;
    },
    bind() {
      const c = this.canvas;
      c.addEventListener('pointerdown', e => {
        this.drag = true; this.px = e.clientX; this.py = e.clientY; this.idle = 0;
        if (this.host) this.host.classList.add('drag');
        if (c.setPointerCapture) { try { c.setPointerCapture(e.pointerId); } catch (x) {} }
      });
      c.addEventListener('pointermove', e => {
        if (!this.drag) return;
        const dx = e.clientX - this.px, dy = e.clientY - this.py;
        this.px = e.clientX; this.py = e.clientY;
        this.tth -= dx * .008; this.tph = clamp(this.tph - dy * .006, .3, 1.5); this.idle = 0;
      });
      const up = () => { this.drag = false; if (this.host) this.host.classList.remove('drag'); };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', e => {
        e.preventDefault();
        this.tdist = clamp(this.tdist * (1 + Math.sign(e.deltaY) * .12), this.radius * 1.2, this.radius * 8);
        this.idle = 0;
      }, { passive: false });
    },
    mount(host) {
      if (!this.build()) return false;
      this.host = host;
      host.insertBefore(this.canvas, host.firstChild);
      if (this.ro) { this.ro.disconnect(); this.ro = null; }
      if (window.ResizeObserver) { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); }
      this.resize(); return true;
    },
    resize() {
      if (!this.ok || !this.host) return;
      const w = Math.max(2, this.host.clientWidth), h = Math.max(2, this.host.clientHeight);
      this.pr.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    },
    entry(kind) {
      if (this.meshes[kind]) return this.meshes[kind];
      const k = KIND[kind];
      let m;
      try { m = MAKE(k.color, k.parts); } catch (e) { return null; }
      m.scale.setScalar(k.size);
      const orig = [];
      m.traverse(o => { if (o.isMesh) orig.push([o, o.material]); });
      const sph = new TH.Box3().setFromObject(m).getBoundingSphere(new TH.Sphere());
      const e = { m, orig, radius: Math.max(.45, sph.radius), centre: sph.center.clone() };
      this.meshes[kind] = e; return e;
    },
    show(kind, silhouette) {
      if (!this.ok) return;
      const e = this.entry(kind); if (!e) return;
      if (this.cur && this.cur !== e) this.holder.remove(this.cur.m);
      this.cur = e;
      if (e.m.parent !== this.holder) this.holder.add(e.m);
      this.holder.position.set(-e.centre.x, -e.centre.y, -e.centre.z);
      for (const pair of e.orig) pair[0].material = silhouette ? this.sil : pair[1];
      this.radius = e.radius;
      const fit = clamp(e.radius / Math.tan(38 * Math.PI / 360) * 1.45, e.radius * 1.7, e.radius * 7);
      this.tdist = fit; this.dist = fit * 1.22;
      const es = clamp(e.radius / 2.2, .1, 3.2);
      this.env.scale.setScalar(es);
      this.motes.material.size = .075 * es;
      this.resize();
    },
    reset() {
      this.tth = .85; this.tph = 1.14;
      this.tdist = clamp(this.radius / Math.tan(38 * Math.PI / 360) * 1.45, this.radius * 1.7, this.radius * 7);
      this.idle = 0;
    },
    step(dt, t) {
      if (!this.ok || !this.cur || !this.host) return;
      this.idle += dt;
      if (this.spin && !this.drag && this.idle > 1.2) this.tth += dt * .22;
      this.th = damp(this.th, this.tth, 7, dt);
      this.ph = damp(this.ph, this.tph, 7, dt);
      this.dist = damp(this.dist, this.tdist, 6, dt);
      const sp = Math.sin(this.ph), cp = Math.cos(this.ph);
      this.cam.position.set(Math.sin(this.th) * sp * this.dist, cp * this.dist + this.radius * .22, Math.cos(this.th) * sp * this.dist);
      this.cam.lookAt(0, 0, 0);
      this.cur.m.rotation.y = Math.sin(t * .35) * .12;
      this.cur.m.position.y = Math.sin(t * .9) * this.radius * .06;
      WIG(this.cur.m, t * 3.2);
      this.ring.rotation.z = t * .3;
      this.ring.material.opacity = .34 + Math.sin(t * 1.6) * .16;
      this.motes.rotation.y = t * .04;
      this.key.intensity = 1.4 + Math.sin(t * .8) * .16;
      this.pr.render(this.scene, this.cam);
    }
  };
  addEventListener('resize', () => { if (root.classList.contains('on')) Viewer.resize(); });

  /* ── catalogue ─────────────────────────────────────────────────────── */
  let filter = db.settings.filter || 'all';
  let sortMode = db.settings.sort || 'index';
  let query = '', protoView = false;
  let selected = db.settings.selected && KIND && KIND[db.settings.selected] ? db.settings.selected : null;
  let zoneRefs = [];

  function visibleRoster() {
    let list = roster.slice();
    if (filter === 'known') list = list.filter(k => tierOf(k) >= 1);
    else if (filter === 'analysed') list = list.filter(k => tierOf(k) >= 2);
    else if (filter === 'unknown') list = list.filter(k => tierOf(k) === 0);
    else if (filter === 'starred') list = list.filter(k => rec(k) && rec(k).star);
    if (query) {
      const s = query.toLowerCase();
      list = list.filter(kind => {
        const m = model(kind);
        const hay = tierOf(kind) >= 1
          ? [m.name, m.latin, m.trophic, m.threat.label, m.dietNote, m.temperNote].concat(m.zones.map(z => z.name)).join(' ')
          : [m.no, 'unidentified'].concat(m.zones.filter(z => z.seen).map(z => z.name)).join(' ');
        return hay.toLowerCase().indexOf(s) >= 0;
      });
    }
    if (sortMode === 'threat') list.sort((a, b) => KIND[b].dmg - KIND[a].dmg);
    else if (sortMode === 'size') list.sort((a, b) => KIND[b].size - KIND[a].size);
    else if (sortMode === 'name') list.sort((a, b) => (tierOf(a) ? model(a).name : 'zzz').localeCompare(tierOf(b) ? model(b).name : 'zzz'));
    else if (sortMode === 'recent') list.sort((a, b) => ((rec(b) && rec(b).last) || 0) - ((rec(a) && rec(a).last) || 0));
    return list;
  }

  function renderProgress() {
    const c1 = countTier(1), c2 = countTier(2);
    const pct = TOTAL ? Math.round(c1 / TOTAL * 100) : 0;
    q('#jrn-count', root).textContent = c1 + ' / ' + TOTAL + ' CATALOGUED';
    q('#jrn-analysed', root).textContent = c2 + ' ANALYSED · ' + openPartCount() + ' PARTS OPEN';
    q('#jrn-pct', root).textContent = pct + '%';
    q('#jrn-ring1', root).setAttribute('stroke-dashoffset', String(138.2 * (1 - (TOTAL ? c1 / TOTAL : 0))));
    q('#jrn-ring2', root).setAttribute('stroke-dashoffset', String(100.5 * (1 - (TOTAL ? c2 / TOTAL : 0))));
    const next = roster.find(k => tierOf(k) === 0);
    let lead = 'SURVEY COMPLETE · ALL SPECIES LOGGED';
    if (next) {
      const z = zonesFor(next).filter(zz => zz.seen)[0];
      lead = z ? 'NEXT LEAD · ' + z.name.toUpperCase() : 'NEXT LEAD · UNCHARTED WATER';
    }
    q('#jrn-next', root).textContent = lead;
    badgeEl.textContent = c1 + '/' + TOTAL;
    badgeEl.style.color = c1 === TOTAL && TOTAL ? '#b8ff5c' : '#62f0dc';
  }

  function renderList() {
    const list = visibleRoster();
    listEl.innerHTML = '';
    if (!list.length) {
      const e = document.createElement('div');
      e.className = 'jrn-empty'; e.textContent = 'No specimens match this filter.';
      listEl.appendChild(e); return;
    }
    for (const kind of list) {
      const m = model(kind), t = tierOf(kind), r = rec(kind);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'jrn-card' + (t ? '' : ' locked') + (!protoView && selected === kind ? ' on' : '');
      b.style.setProperty('--jc', t ? m.colour : '#5b7688');
      b.style.setProperty('--jc-soft', t ? m.soft : 'rgba(91,118,136,.16)');
      b.dataset.kind = kind;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(!protoView && selected === kind));
      b.innerHTML = '<span class="jc-glyph">' + glyph(kind, t >= 1, 46, 31) + '</span>' +
        '<span class="jc-txt"><span class="jc-no">' + m.no + '</span>' +
        '<span class="jc-name">' + esc(t ? m.name : 'UNIDENTIFIED') + '</span>' +
        '<span class="jc-tags"><span class="jc-tag" style="color:' + TIER[t].colour + '">' + TIER[t].label + '</span>' +
        (t ? '<span class="jc-tag" style="color:' + m.threat.colour + '">' + m.threat.label + '</span>' : '') +
        '</span></span>' +
        (r && r.star ? '<span class="jc-star">★</span>' : (t && !db.seen[kind] ? '<span class="jc-new">NEW</span>' : ''));
      b.onclick = () => select(kind);
      listEl.appendChild(b);
    }
  }

  const SECTIONS = [['id', 'IDENTIFICATION'], ['habitat', 'HABITAT & RANGE'], ['diet', 'DIET & FEEDING'],
    ['behaviour', 'BEHAVIOUR'], ['anatomy', 'ANATOMY'], ['yield', 'RESEARCH YIELD'], ['log', 'FIELD LOG']];

  function fmtDate(ms) {
    if (!ms) return '—';
    try {
      const d = new Date(ms);
      return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) +
        ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return '—'; }
  }
  const logRow = (c, l, v) => '<div class="jrn-logrow" style="--jl:' + c + '"><span class="jl-dot"><i></i></span>' +
    '<span class="jl-b"><span class="jl-t">' + l + '</span><span class="jl-v">' + v + '</span></span></div>';

  function lockBlock(colour, icon, head, body, have, need, unit) {
    const pct = need ? clamp(have / need * 100, 0, 100) : 0;
    return '<div class="jrn-lock" style="--jl:' + colour + '"><span class="jk-ic">' + svg(icon) + '</span>' +
      '<span class="jk-b"><h4>' + esc(head) + '</h4><p>' + body + '</p>' +
      (need ? '<span class="jk-prog"><span class="jk-track"><i style="width:' + pct + '%"></i></span>' +
        '<span class="jk-num">' + have + ' / ' + need + ' ' + esc(unit) + '</span></span>' : '') +
      '</span></div>';
  }

  /* ── protocol ──────────────────────────────────────────────────────── */
  function renderProtocol() {
    protoView = true;
    const c1 = countTier(1), c2 = countTier(2);
    detailEl.innerHTML =
'<div class="jrn-dhead"><div><div class="jd-no">SURVEY METHODOLOGY · REV 3</div>' +
'<div class="jd-name">FIELDWORK PROTOCOL</div><div class="jd-lat">how this journal actually fills itself</div></div>' +
'<div class="jrn-tier" style="color:var(--j-teal)"><i></i>' + c1 + ' CATALOGUED · ' + c2 + ' ANALYSED</div></div>' +
'<div class="jrn-proto">' +
  '<div class="jp-kick">TWO WAYS TO LEARN AN ANIMAL</div>' +
  '<h2>WATCH IT, THEN TAKE IT APART.</h2>' +
  '<p class="jp-lede">Swimming past something tells you nothing. The journal only commits a record when you have <strong>actually studied the animal</strong> — held it in view, from a respectful distance, without spooking it. That gives you the field record and its external anatomy. To learn what is under the hide you have to <strong>take specimens</strong>. Two verbs, two risks, two sets of rewards.</p>' +
  '<div class="jrn-tiers">' +
    '<div class="jrn-tiercard" style="--jtc:#6d939e;--jtc-soft:rgba(109,147,158,.1)"><u>TIER 0</u><h4>UNIDENTIFIED</h4>' +
      '<p>A sonar silhouette and nothing else. No name, no stats, no range, no threat assessment.</p>' +
      '<ul><li>Regions you have surveyed surface as <b>leads</b></li><li>Alert radius is <b>unknown</b> — you are guessing</li></ul></div>' +
    '<div class="jrn-tiercard" style="--jtc:#62f0dc;--jtc-soft:rgba(98,240,220,.1)"><u>TIER 1 · OBSERVE</u><h4>CATALOGUED</h4>' +
      '<p>Complete a clean field study and the record resolves: name, appearance, habitat, threat, temperament.</p>' +
      '<ul><li>Exact <b>alert radius</b> revealed and drawn in the water</li>' +
      '<li><b>External anatomy unlocked</b> in the Evolution Lab</li>' +
      '<li><b>+50% DNA</b> from every specimen of this species, permanently</li></ul></div>' +
    '<div class="jrn-tiercard" style="--jtc:#8a6bff;--jtc-soft:rgba(138,107,255,.1)"><u>TIER 2 · DISSECT</u><h4>ANALYSED</h4>' +
      '<p>Take enough specimens and the dissection completes: full anatomy, feeding mechanism, food web.</p>' +
      '<ul><li>Every <b>internal structure</b> counted from real anatomy data</li>' +
      '<li><b>Advanced organ unlocked</b> in the Evolution Lab</li>' +
      '<li><b>+100% DNA</b> per specimen, plus the researcher\'s annotation</li></ul></div>' +
  '</div>' +
  '<div class="jp-kick">THE STANDOFF · FIVE CONDITIONS, ALL AT ONCE</div>' +
  '<div class="jrn-rules">' +
    '<div class="jrn-rule"><b>01</b><span><strong>HOLD Q</strong>Nothing is recorded passively. You must deliberately focus on the bracketed subject.</span></div>' +
    '<div class="jrn-rule"><b>02</b><span><strong>STAY OUTSIDE ITS ALERT RADIUS</strong>Every species draws the line at a different distance. Cross it and it flees or attacks — either way the study collapses.</span></div>' +
    '<div class="jrn-rule"><b>03</b><span><strong>KEEP IT CENTRED</strong>Hold the animal inside the bracket. Drift off it and progress bleeds away.</span></div>' +
    '<div class="jrn-rule"><b>04</b><span><strong>HOLD NEARLY STILL</strong>Fast movement breaks the study. Stop swimming and hold station.</span></div>' +
    '<div class="jrn-rule"><b>05</b><span><strong>UNBROKEN</strong>The animal must be calm — not fleeing, not concealed in kelp, not hunting you. Any lapse resets the clock to zero.</span></div>' +
  '</div>' +
  '<div class="jrn-cost"><u>WHAT IT COSTS YOU</u>' +
    '<p>While you are studying you go quiet: <b>your bite is suppressed and your dash energy is pinned at zero.</b> You stop being a predator to be a naturalist. Anything that wanders in while you hold station will find you defenceless and stationary.</p>' +
    '<p>That is the trade. Knowledge is worth having precisely because gathering it is dangerous.</p></div>' +
  '<div class="jp-kick">CONTROLS</div>' +
  '<div class="jrn-keys">' +
    '<span class="jrn-keyrow"><kbd>HOLD Q</kbd><span>Study the bracketed subject</span></span>' +
    '<span class="jrn-keyrow"><kbd>J</kbd><span>Open / close the journal</span></span>' +
    '<span class="jrn-keyrow"><kbd>W A S D</kbd><span>Swim and hold station</span></span>' +
    '<span class="jrn-keyrow"><kbd>MOUSE</kbd><span>Aim the bracket</span></span>' +
    '<span class="jrn-keyrow"><kbd>↑ ↓</kbd><span>Move through the catalogue</span></span>' +
    '<span class="jrn-keyrow"><kbd>ENTER</kbd><span>Return to the water</span></span>' +
    '<span class="jrn-keyrow"><kbd>ESC</kbd><span>Close</span></span>' +
  '</div>' +
  '<p class="jp-lede" style="margin-top:20px">Every number here is read from the living simulation — the same alert radii, hunger cycles, territory leashes and anatomy definitions the animals actually run on. Unlocked parts appear in the Evolution Lab under <strong>ANATOMY</strong>, priced as normal.</p>' +
'</div>' +
'<div class="jrn-dfoot"><span class="jdf-note">PROTOCOL PERSISTS WITH YOUR SURVEY · NOTHING IS LOST ON RELOAD</span>' +
'<button class="jrn-act primary" type="button" id="jrn-dive">' + svg(ICON.compass) + '<span>RETURN TO THE WATER</span></button></div>';
    q('#jrn-dive', detailEl).onclick = () => closeJournal(true);
    renderList();
  }

  /* ── detail ────────────────────────────────────────────────────────── */
  function renderDetail() {
    zoneRefs = [];
    if (protoView) { renderProtocol(); return; }
    if (!selected || !KIND || !KIND[selected]) { renderProtocol(); return; }
    const kind = selected, m = model(kind), k = m.k, t = tierOf(kind), r = rec(kind) || {};
    const s = st();
    const maxHpRef = Math.max.apply(null, [1].concat(roster.map(x => KIND[x].hp)));
    const maxSpd = Math.max.apply(null, [1].concat(roster.map(x => KIND[x].speed)));
    const taken = r.taken || 0;

    const stat = (label, value, unit, cls, meter, mc) =>
      '<div class="jrn-stat ' + (cls || '') + '"><u>' + label + '</u><b>' + value +
      (unit ? '<small>' + unit + '</small>' : '') + '</b>' +
      (meter !== undefined ? '<div class="jrn-meter" style="--jm:' + (mc || '#62f0dc') + '"><i style="width:' + clamp(meter, 0, 100) + '%"></i></div>' : '') + '</div>';

    const tagList = (arr, empty) => arr.length
      ? '<div class="jrn-tags">' + arr.map(o => {
        const om = model(o);
        return '<span class="jrn-tag" style="color:' + (tierOf(o) ? om.colour : '#6d939e') + '"><i></i>' +
          esc(tierOf(o) ? om.name : om.no + ' · UNIDENTIFIED') + '</span>';
      }).join('') + '</div>'
      : '<div class="jrn-tags"><span class="jrn-tag muted">' + esc(empty) + '</span></div>';

    const zoneRows = t >= 1
      ? m.zones.map(z => '<div class="jrn-zone' + (z.seen ? '' : ' unseen') + '" style="--jz:' + z.colour + ';--jz-soft:' + rgbaCss(z.colour, .12) + '">' +
        '<div><div class="jz-name">' + esc(z.name) + '</div><div class="jz-sub">' +
        (z.seen ? 'X ' + Math.round(z.x) + ' · Z ' + Math.round(z.z) + ' · RADIUS ' + Math.round(z.r) + ' m' : 'REGION NOT YET SURVEYED') +
        '</div></div><div class="jz-right"><div class="jz-dist">' + (z.seen ? '—' : '?') +
        '<small>' + (z.seen ? 'METRES AWAY' : 'UNCHARTED') + '</small></div><div class="jz-arrow">' + svg(ICON.arrow) + '</div></div></div>').join('')
      : m.zones.map(z => '<div class="jrn-zone unseen" style="--jz:' + z.colour + ';--jz-soft:' + rgbaCss(z.colour, .1) + '">' +
        '<div><div class="jz-name">' + esc(z.seen ? z.name : 'UNCHARTED REGION') + '</div><div class="jz-sub">' +
        (z.seen ? 'REPORTED SIGHTINGS · NOT CONFIRMED' : 'REGION NOT YET SURVEYED') +
        '</div></div><div class="jz-right"><div class="jz-dist">?<small>UNCONFIRMED</small></div></div></div>').join('');

    const anat = m.anatomy.map(a => '<div class="jrn-part" style="--jp:' + a.colour + '">' +
      '<span class="jp-ic">' + svg(a.icon) + '</span><span class="jp-b">' +
      '<span class="jp-n">' + esc(a.label) + '<span>×' + a.count + '</span></span>' +
      '<span class="jp-d">' + esc(a.desc) + '</span></span></div>').join('');

    const yieldCard = (id, needTier) => {
      const open = partOpen(id);
      const cls = open ? (FREE_PARTS.indexOf(id) >= 0 ? 'free' : 'done') : '';
      const col = open ? (FREE_PARTS.indexOf(id) >= 0 ? '#b8ff5c' : '#8a6bff') : '#ffb13d';
      const status = open ? (FREE_PARTS.indexOf(id) >= 0 ? 'AVAILABLE FROM SPAWN' : 'UNLOCKED IN THE LAB')
        : (needTier === 1 ? 'CATALOGUE TO UNLOCK' : 'ANALYSE TO UNLOCK');
      return '<div class="jrn-un ' + cls + '" style="--ju:' + col + ';--ju-soft:' + rgbaCss(col, .1) + '">' +
        '<span class="ju-ic">' + svg(open ? ICON.check : ICON.lock) + '</span>' +
        '<span class="ju-b"><span class="ju-n">' + esc(partName(id)) + '</span>' +
        '<span class="ju-s">' + status + '</span>' +
        '<span class="ju-d">' + esc(partEffect(id)) + ' · ' + partCost(id) + ' DNA in the Lab</span></span></div>';
    };
    const yieldList = [].concat(
      (m.teach[1] || []).map(id => yieldCard(id, 1)),
      (m.teach[2] || []).map(id => yieldCard(id, 2))
    ).join('') || '<div class="jrn-box"><u>YIELD</u><p>This species teaches no new anatomy. Its value is the DNA bonus and the field record.</p></div>';

    const sectID = t >= 1
      ? '<p class="jrn-p"><strong>' + esc(m.name) + '</strong> — <em>' + esc(m.latin) + '</em>. Trophic class <span class="hl">' + esc(m.trophic) + '</span>. ' + esc(m.blurb) + '</p>' +
        '<div class="jrn-grid">' +
        '<div class="jrn-box"><u>THREAT ASSESSMENT</u><p><b style="color:' + m.threat.colour + '">' + m.threat.label + '</b></p><p>' + esc(m.threat.text) + '</p>' +
        '<p>A single strike removes <b>' + num(m.strikePct) + '%</b> of your current vitality at this evolution stage.</p></div>' +
        '<div class="jrn-box"><u>ALERT RADIUS</u><p><b style="color:#62f0dc">' + m.alert + ' m</b> — the line you must stay outside to study it.</p>' +
        '<p>' + (m.hunter ? 'Inside that radius it stops being a subject and starts being a problem.' : (m.alert === 0 ? 'Your lure organ suppresses its flight response, so you may study it at close range.' : 'Inside that radius it bolts.')) + '</p></div>' +
        '<div class="jrn-box"><u>RELATIVE MOBILITY</u><p>' + (m.faster ? '<b style="color:#ffb13d">Outpaces you.</b> It can close or disengage at will.' : '<b style="color:#b8ff5c">Slower than you.</b> You control the engagement distance.') + '</p>' +
        '<p>Cruise <b>' + num(k.speed) + ' m/s</b> against your <b>' + num(s.speed || 12) + ' m/s</b>.</p></div>' +
        '<div class="jrn-box"><u>DNA RETURN</u><p>Base yield <b>' + k.dna + '</b>, plus <b style="color:#b8ff5c">+' + Math.round(dnaBonus(t) * 100) + '%</b> from your standing knowledge of this species.</p>' +
        '<p>Body length <b>' + num(m.length) + ' m</b> against your <b>' + num(m.playerLength) + ' m</b>.</p></div></div>'
      : lockBlock('#62f0dc', ICON.eye, 'NO FIELD RECORD',
        'Hold <b>Q</b> on this animal from outside its alert radius, near-stationary, with it centred and calm, for <b>' + num(m.study) + ' seconds</b> unbroken. Its alert radius is unknown until you succeed — back off until it stops reacting.',
        0, 0, '');

    const sectHabitat = '<p class="jrn-p">' + (t >= 1
      ? 'Range is drawn live from the ecosystem habitat table. Individuals hold station inside their home region and return to it when pushed beyond its radius. They cruise <span class="hl">3–12 m above the local seabed</span>, which sits at roughly <span class="hl">' + num(m.seabed) + ' m</span> in the primary region. Bearings update against your live position.'
      : 'Habitat assignment is withheld until the species is catalogued. Regions you have personally surveyed still surface as leads.') + '</p>' +
      '<div class="jrn-zones">' + (zoneRows || '<div class="jrn-box"><u>RANGE</u><p>No habitat assignment on file.</p></div>') + '</div>';

    const sectDiet = t >= 2
      ? '<p class="jrn-p">' + esc(m.dietNote) + '</p><div class="jrn-grid">' +
        '<div class="jrn-box"><u>FEEDING MECHANISM</u><p>' + (m.hunter
          ? 'Selects the smallest animal inside its detection radius, commits to pursuit, and strikes on contact.'
          : 'Seeks drifting plankton within <b>12 m</b> and consumes it on contact, then re-acquires.') + '</p>' +
        '<p>' + (m.hunter ? 'Satiation interval after a kill: <b>14 s</b>. A fed predator is a readable predator.' : 'Feeds continuously; no satiation interval recorded.') + '</p></div>' +
        '<div class="jrn-box"><u>PREY SPECTRUM</u><p>Accepts targets below <b>' + num(k.size * .75) + '</b> body scale.</p>' + tagList(m.prey, m.hunter ? 'No smaller species recorded' : 'Non-predatory — plankton only') + '</div>' +
        '<div class="jrn-box"><u>PREDATION PRESSURE</u><p>Hunted by animals above <b>' + num(k.size * 1.3) + '</b> body scale.</p>' + tagList(m.predators, 'No recorded predators') + '</div></div>'
      : t >= 1
        ? lockBlock('#8a6bff', ICON.blade, 'DISSECTION INCOMPLETE',
          'You have watched it feed, but you have not opened one up. Take <b>' + m.need + ' specimen' + (m.need === 1 ? '' : 's') + '</b> of this species to resolve its feeding mechanism and full food web.',
          taken, m.need, 'TAKEN')
        : lockBlock('#6d939e', ICON.lock, 'SEALED', 'Catalogue this species first, then take specimens to dissect it.', 0, 0, '');

    const sectBehaviour = t >= 1
      ? '<p class="jrn-p">' + esc(m.temperNote) + '</p><div class="jrn-grid">' +
        '<div class="jrn-box"><u>DETECTION</u><p>' + (m.hunter ? 'Engages targets inside <b>' + m.engage + ' m</b>.' : 'Flees anything inside <b>' + m.alert + ' m</b> unless a lure organ draws it in.') + '</p>' +
        '<p>Beyond that radius it drifts at <b>' + Math.round(m.idle * 100) + '%</b> of cruise speed.</p></div>' +
        '<div class="jrn-box"><u>SOCIAL STRUCTURE</u><p>' + (m.schools ? 'Shoals with its own kind, averaging neighbour positions inside <b>9 m</b>.' : 'Solitary. No cohesion behaviour recorded.') + '</p>' +
        '<p>Territory leash: returns home beyond <b>' + (m.zones[0] ? Math.round(m.zones[0].r) : '—') + ' m</b>.</p></div>' +
        '<div class="jrn-box"><u>DEFENSIVE RESPONSE</u><p>' + (m.hides ? 'Breaks for the nearest kelp stand within <b>18 m</b> and holds nearly still inside <b>3 m</b> of a frond. A concealed subject cannot be studied.'
          : (k.parts && k.parts.spikes ? 'Spines return damage on contact — biting it hurts you.' : 'Relies on flight and open water.')) + '</p>' +
        '<p>' + (k.parts && k.parts.armour ? 'Dorsal plating absorbs a share of incoming bite damage.' : 'No structural damage mitigation.') + '</p></div></div>' +
        (t >= 2
          ? '<div class="jrn-annot"><u>RESEARCHER\'S ANNOTATION</u><p>' + esc(m.researcher) + '</p></div>'
          : '<div class="jrn-annot" style="border-color:rgba(155,189,198,.25);background:rgba(155,189,198,.04)"><u style="color:var(--j-cool-d)">ANNOTATION SEALED · ' + Math.max(0, m.need - taken) + ' MORE SPECIMEN' + (m.need - taken === 1 ? '' : 'S') + '</u><p>Dissection releases the researcher\'s note.</p></div>')
      : lockBlock('#6d939e', ICON.lock, 'SEALED', 'Temperament is only recorded after a clean field study. Approach carefully — an unidentified animal is not necessarily a harmless one.', 0, 0, '');

    const sectAnatomy = t >= 2
      ? '<p class="jrn-p">Structure counts are read directly from the specimen anatomy definition — the same data that assembles the animal you see swimming. Total: <span class="vio">' + m.anatomy.reduce((a, b) => a + b.count, 0) + ' structures</span>.</p><div class="jrn-anat">' + anat + '</div>'
      : t >= 1
        ? lockBlock('#8a6bff', ICON.blade, 'ANATOMY REQUIRES DISSECTION',
          'Observation cannot count what is under the hide. Take <b>' + m.need + ' specimen' + (m.need === 1 ? '' : 's') + '</b> to complete the anatomical record.',
          taken, m.need, 'TAKEN')
        : lockBlock('#6d939e', ICON.lock, 'SEALED', 'Anatomy withheld pending identification and dissection.', 0, 0, '');

    const sectYield = '<p class="jrn-p">Anatomy you can grow in the Evolution Lab because you studied this animal. Unlocked parts appear under <span class="hl">ANATOMY</span> at their normal DNA price — research opens the option, it does not pay for it.</p>' +
      '<div class="jrn-yield">' + yieldList + '</div>';

    const sectLog = t >= 1
      ? '<div class="jrn-log">' +
        logRow('#b8ff5c', 'FIRST CATALOGUED', fmtDate(r.first) + ' <span>· ' + esc(r.zone || 'The Shallows') + '</span>') +
        logRow('#62f0dc', 'FIELD STUDIES', (r.obs || 1) + ' <span>clean observation passes</span>') +
        logRow('#8a6bff', 'SPECIMENS TAKEN', taken + ' / ' + m.need + ' <span>' + (t >= 2 ? 'dissection complete' : 'until analysed') + '</span>') +
        logRow('#5570d8', 'LAST CONTACT', fmtDate(r.last)) +
        logRow('#ffb13d', 'STRIKES SURVIVED', (r.hits || 0) + ' <span>recorded against your vitality</span>') +
        logRow('#ff426f', 'TIMES DEVOURED BY IT', (r.deaths || 0)) +
        logRow('#d8c58a', 'MARKED FOR STUDY', r.star ? 'Yes <span>· pinned to the marked filter</span>' : 'No') +
        '</div>'
      : lockBlock('#6d939e', ICON.lock, 'LOG EMPTY', 'The log opens the moment this species is catalogued.', 0, 0, '');

    detailEl.innerHTML =
'<div class="jrn-dhead"><div><div class="jd-no">SPECIMEN ' + m.no + ' · ' + TIER[t].label + '</div>' +
'<div class="jd-name">' + esc(t ? m.name : 'UNIDENTIFIED SPECIMEN') + '</div>' +
'<div class="jd-lat">' + esc(t ? m.latin : 'classification pending') + '</div></div>' +
'<div class="jrn-tier" style="color:' + (t ? m.threat.colour : '#6d939e') + '"><i></i>' + (t ? m.threat.label : 'THREAT UNKNOWN') + '</div></div>' +
'<div class="jrn-scroll" id="jrn-scroll">' +
  '<div class="jrn-hero">' +
    '<div class="jrn-viewer' + (t ? '' : ' locked') + '" id="jrn-viewer">' +
      '<span class="jv-corner tl"></span><span class="jv-corner tr"></span><span class="jv-corner bl"></span><span class="jv-corner br"></span>' +
      '<span class="jv-scan"></span>' +
      '<span class="jv-lab">' + (t >= 2 ? 'DISSECTED SPECIMEN RENDER' : t ? 'LIVE SPECIMEN RENDER' : 'SONAR SILHOUETTE') + '</span>' +
      '<span class="jv-scale">' + (t ? 'BODY LENGTH ≈ ' + num(m.length) + ' m' : 'DIMENSIONS UNRESOLVED') + '</span>' +
      '<span class="jv-hint">DRAG TO ORBIT · SCROLL TO ZOOM</span>' +
      '<div class="jv-veil"><b>?</b><span>HOLD Q ON THIS ANIMAL IN THE WATER<br>TO RESOLVE ITS RECORD</span></div>' +
      '<div class="jv-tools jrn-vtools">' +
        '<button type="button" id="jrn-spin" class="' + (Viewer.spin ? 'on' : '') + '" title="Toggle auto-orbit" aria-label="Toggle auto-orbit">' + svg(ICON.spin) + '</button>' +
        '<button type="button" id="jrn-vreset" title="Reset view" aria-label="Reset view">' + svg(ICON.home) + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="jrn-facts">' +
      '<p class="jrn-summary">' + esc(t ? m.blurb : 'Sonar has returned a body plan but no confirmed identification. Find it, hold station outside its alert radius, and hold Q. The record resolves itself.') + '</p>' +
      '<div class="jrn-stats">' +
        stat('BODY LENGTH', t ? num(m.length) : '—', t ? 'm' : '', '', t ? clamp(m.length / 8 * 100, 4, 100) : 0, m.colour) +
        stat('VITALITY', t ? k.hp : '—', t ? 'hp' : '', '', t ? k.hp / maxHpRef * 100 : 0, '#b8ff5c') +
        stat('CRUISE SPEED', t ? num(k.speed) : '—', t ? 'm/s' : '', t && m.faster ? 'warn' : '', t ? k.speed / maxSpd * 100 : 0, '#62f0dc') +
        stat('ALERT RADIUS', t ? m.alert : '?', t ? 'm' : '', '', t ? clamp(m.alert / 35 * 100, 4, 100) : 0, '#ffb13d') +
        stat('DNA BONUS', t ? '+' + Math.round(dnaBonus(t) * 100) : '—', t ? '%' : '', t >= 2 ? 'vio' : t ? 'hi' : '') +
        stat('SPECIMENS', t ? taken + '/' + m.need : '—', '', t >= 2 ? 'vio' : '') +
      '</div>' +
    '</div>' +
  '</div>' +
  '<nav class="jrn-subnav" id="jrn-subnav">' +
    SECTIONS.map((x, i) => {
      const locked = (x[0] === 'anatomy' || x[0] === 'diet') ? t < 2 : (x[0] !== 'habitat' && x[0] !== 'yield' && t < 1);
      return '<button type="button" data-s="' + x[0] + '" class="' + (i === 0 ? 'on' : '') + (locked ? ' lock' : '') + '">' + x[1] + '</button>';
    }).join('') +
  '</nav>' +
  '<section class="jrn-sect" id="jsec-id"><h3>Identification<em>' + m.no + '</em></h3>' + sectID + '</section>' +
  '<section class="jrn-sect" id="jsec-habitat"><h3>Habitat &amp; range<em>' + m.zones.length + ' REGION' + (m.zones.length === 1 ? '' : 'S') + '</em></h3>' + sectHabitat + '</section>' +
  '<section class="jrn-sect" id="jsec-diet"><h3>Diet &amp; feeding<em>' + (t >= 2 ? esc(m.trophic) : 'SEALED') + '</em></h3>' + sectDiet + '</section>' +
  '<section class="jrn-sect" id="jsec-behaviour"><h3>Behaviour &amp; temperament<em>' + (t ? (m.hunter ? 'PREDATORY' : 'EVASIVE') : 'SEALED') + '</em></h3>' + sectBehaviour + '</section>' +
  '<section class="jrn-sect" id="jsec-anatomy"><h3>Known anatomical features<em>' + (t >= 2 ? m.anatomy.reduce((a, b) => a + b.count, 0) + ' STRUCTURES' : 'SEALED') + '</em></h3>' + sectAnatomy + '</section>' +
  '<section class="jrn-sect" id="jsec-yield"><h3>Research yield<em>' +
    ((m.teach[1] || []).concat(m.teach[2] || []).filter(partOpen).length) + ' / ' +
    ((m.teach[1] || []).concat(m.teach[2] || []).length) + ' UNLOCKED</em></h3>' + sectYield + '</section>' +
  '<section class="jrn-sect" id="jsec-log"><h3>Field log<em>' + (t ? 'ACTIVE' : 'EMPTY') + '</em></h3>' + sectLog + '</section>' +
'</div>' +
'<div class="jrn-dfoot"><span class="jdf-note">' +
  (t >= 2 ? 'RECORD COMPLETE · PERSISTED LOCALLY · ' + esc(m.no)
    : t ? 'TAKE ' + Math.max(0, m.need - taken) + ' MORE SPECIMEN' + (m.need - taken === 1 ? '' : 'S') + ' TO ANALYSE'
      : 'HOLD Q IN THE WATER TO CATALOGUE') + '</span>' +
  '<button class="jrn-act' + (r.star ? ' on' : '') + '" type="button" id="jrn-star"' + (t ? '' : ' disabled') + '>' + svg(ICON.star) + '<span>' + (r.star ? 'MARKED' : 'MARK SPECIES') + '</span></button>' +
  '<button class="jrn-act primary" type="button" id="jrn-dive">' + svg(ICON.compass) + '<span>' + (t ? 'RETURN TO THE WATER' : 'GO AND STUDY IT') + '</span></button>' +
'</div>';

    const host = q('#jrn-viewer', detailEl);
    if (Viewer.mount(host)) Viewer.show(kind, t === 0);
    else {
      const fb = document.createElement('div');
      fb.className = 'jv-fallback';
      fb.innerHTML = glyph(kind, t >= 1, 260, 170);
      host.insertBefore(fb, host.firstChild);
      const hint = q('.jv-hint', host);
      if (hint) hint.textContent = 'STATIC PLATE · 3D UNAVAILABLE';
    }

    const spinBtn = q('#jrn-spin', detailEl);
    if (spinBtn) spinBtn.onclick = () => { Viewer.spin = !Viewer.spin; spinBtn.classList.toggle('on', Viewer.spin); sfx('ui'); };
    const vreset = q('#jrn-vreset', detailEl);
    if (vreset) vreset.onclick = () => { Viewer.reset(); sfx('ui'); };
    const starBtn = q('#jrn-star', detailEl);
    if (starBtn) starBtn.onclick = () => {
      const e = db.entries[kind]; if (!e) return;
      e.star = !e.star; save(); sfx('ui'); renderList(); renderDetail();
    };
    q('#jrn-dive', detailEl).onclick = () => closeJournal(true);

    if (t >= 1) {
      const rows = qa('.jrn-zone', detailEl);
      m.zones.forEach((z, i) => { if (rows[i]) zoneRefs.push({ z, d: q('.jz-dist', rows[i]), a: q('.jz-arrow', rows[i]) }); });
    }

    const scroll = q('#jrn-scroll', detailEl), nav = q('#jrn-subnav', detailEl);
    nav.addEventListener('click', e => {
      const b = e.target.closest('button[data-s]'); if (!b) return;
      const sec = q('#jsec-' + b.dataset.s, detailEl);
      if (sec) scroll.scrollTo({ top: Math.max(0, sec.offsetTop - nav.offsetHeight - 6), behavior: 'smooth' });
      sfx('ui');
    });
    scroll.addEventListener('scroll', () => {
      const y = scroll.scrollTop + nav.offsetHeight + 24;
      let active = SECTIONS[0][0];
      for (const s2 of SECTIONS) {
        const sec = q('#jsec-' + s2[0], detailEl);
        if (sec && sec.offsetTop <= y) active = s2[0];
      }
      qa('button', nav).forEach(b => b.classList.toggle('on', b.dataset.s === active));
    }, { passive: true });
    updateBearings();
  }

  function updateBearings() {
    if (!zoneRefs.length) return;
    const b = gBody(); if (!b) return;
    const yaw = (ME && ME.yaw) || 0;
    for (const r of zoneRefs) {
      if (!r.z.seen || !r.d) continue;
      const dx = r.z.x - b.position.x, dz = r.z.z - b.position.z;
      r.d.innerHTML = Math.round(Math.hypot(dx, dz)) + '<small>METRES AWAY</small>';
      if (r.a) r.a.style.transform = 'rotate(' + ((Math.atan2(dx, dz) - yaw) * 180 / Math.PI).toFixed(1) + 'deg)';
    }
  }

  function select(kind) {
    protoView = false; selected = kind;
    db.settings.selected = kind;
    if (db.entries[kind]) db.seen[kind] = true;
    save(); sfx('select'); renderList(); renderDetail();
  }
  const renderAll = () => { renderProgress(); renderList(); renderDetail(); };

  /* ── grants ────────────────────────────────────────────────────────── */
  function zoneAt(pos) {
    if (!ZON) return null;
    let best = null, bd = Infinity;
    for (const key in ZON) {
      const z = ZON[key], d = Math.hypot(pos.x - z.x, pos.z - z.z);
      if (d < z.r && d < bd) { bd = d; best = z; }
    }
    return best;
  }
  function pushToast(kind, kick, meta, colour) {
    const m = model(kind);
    const el = document.createElement('div');
    el.className = 'jrn-toast'; el.style.setProperty('--jt', colour);
    el.innerHTML = '<span class="jt-glyph">' + glyph(kind, true, 42, 30) + '</span>' +
      '<span class="jt-body"><span class="jt-kick">' + esc(kick) + '</span>' +
      '<span class="jt-name">' + esc(m.name) + '</span>' +
      '<span class="jt-meta">' + esc(meta) + '</span></span><span class="jt-key">J</span>';
    toasts.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 5100);
  }
  function unlockNames(kind, tier) {
    return ((TEACH[kind] || {})[tier] || []).map(partName);
  }
  function catalogue(kind, pos) {
    if (!KIND || !KIND[kind] || tierOf(kind) >= 1) return;
    const z = pos ? zoneAt(pos) : null, now = Date.now();
    db.entries[kind] = { found: true, tier: 1, first: now, last: now, obs: 1, taken: 0, hits: 0, deaths: 0, star: false, zone: z ? z.name : 'The Shallows' };
    db.seen[kind] = false;
    save(true);
    const m = model(kind);
    const names = unlockNames(kind, 1);
    pushToast(kind, 'SPECIES CATALOGUED · ' + m.no,
      m.threat.label + (names.length ? ' · LAB UNLOCK: ' + names.join(', ').toUpperCase() : ''), '#62f0dc');
    sfx('catalogue');
    if (names.length) setTimeout(() => sfx('unlock'), 420);
    gGain(Math.round(m.k.dna * 2.5));
    gSay('Catalogued ' + m.name + '.' + (names.length ? ' ' + names.join(' and ') + ' now available in the Lab.' : '') + ' Press J.');
    launch.classList.remove('jl-fresh'); void launch.offsetWidth; launch.classList.add('jl-fresh');
    if (root.classList.contains('on')) renderAll(); else { renderProgress(); renderList(); }
    try { applyLabLocks(); } catch (e) {}
  }
  function analyse(kind) {
    const e = db.entries[kind];
    if (!e || e.tier >= 2) return;
    e.tier = 2; e.last = Date.now();
    save(true);
    const m = model(kind), names = unlockNames(kind, 2);
    pushToast(kind, 'DISSECTION COMPLETE · ' + m.no,
      'ANALYSED' + (names.length ? ' · LAB UNLOCK: ' + names.join(', ').toUpperCase() : ''), '#8a6bff');
    sfx('analyse');
    if (names.length) setTimeout(() => sfx('unlock'), 460);
    gGain(Math.round(m.k.dna * 4));
    gSay('Analysed ' + m.name + '.' + (names.length ? ' ' + names.join(' and ') + ' now available in the Lab.' : ''));
    if (root.classList.contains('on')) renderAll(); else { renderProgress(); renderList(); }
    try { applyLabLocks(); } catch (e2) {}
  }

  /* ── study engine ──────────────────────────────────────────────────── */
  const OBS_MAX = 70, CONE = .90, STILL = 3.2, GRACE = .4;
  let focusKind = null, progress = 0, grace = 0, lastState = '', tickAcc = 0;
  let prevHp = null, prevBite = 0, prevZap = 0, prevPos = null, studying = false;
  const prevDead = new WeakMap();
  const fwdV = TH ? new TH.Vector3() : null, dirV = TH ? new TH.Vector3() : null;
  const projV = TH ? new TH.Vector3() : null;
  let holding = false;

  function isCalm(c, d) {
    if (c.dead || c.hidden) return false;
    const k = c.k;
    if (k.dmg > 0) { if (d < engageRadius(c.kind)) return false; }
    else { const s = gStats(); if (d < 10 && !(s && s.lure)) return false; }
    for (let i = 0; i < NPC.length; i++) {
      const o = NPC[i];
      if (!o || o === c || o.dead || !o.k || o.k.dmg <= 0) continue;
      if (o.k.size > k.size * 1.3 && o.mesh.position.distanceTo(c.mesh.position) < 14) return false;
    }
    return true;
  }

  function setStudy(state, colour, cls) {
    study.classList.remove('warn', 'bad');
    if (cls) study.classList.add(cls);
    study.style.setProperty('--js', colour);
    if (state !== lastState) { S.state.textContent = state; lastState = state; }
  }

  function observe(dt) {
    const b = gBody();
    const jOpen = root.classList.contains('on');
    const edOpen = shown('editor'), mOpen = gMap() || shown('map');
    document.body.classList.toggle('jrn-hide-launch', edOpen || mOpen || jOpen || shown('start') || shown('howto-panel'));
    const active = b && fwdV && !gPaused() && !jOpen && !edOpen && !mOpen && !shown('howto-panel');

    if (!active) {
      studying = false;
      progress = Math.max(0, progress - dt * 1.8);
      if (progress <= 0) { study.classList.remove('on'); ret.classList.remove('on'); focusKind = null; }
      else S.fill.style.width = (progress * 100).toFixed(1) + '%';
      if (ring) ring.visible = false;
      prevHp = ME ? ME.hp : null;
      prevBite = ME ? ME.bite : 0; prevZap = ME ? ME.zapCd : 0;
      prevPos = b ? b.position.clone() : null;
      for (const c of NPC) if (c) prevDead.set(c, !!c.dead);
      return;
    }

    const p = b.position, s = st();
    const scale = b.scale ? b.scale.x : 1;
    fwdV.set(0, 0, 1).applyEuler(b.rotation);
    const speed = prevPos ? p.distanceTo(prevPos) / Math.max(dt, .0001) : 0;

    const biteFired = ME ? ME.bite > prevBite + .2 : false;
    const zapFired = ME ? ME.zapCd > prevZap + 1 : false;
    const zapR = s.zap ? 8 + s.zap * 3 : 0;
    const respawned = prevPos ? p.distanceTo(prevPos) > 60 : false;

    /* pick subject */
    let best = null, bestScore = 0, bestD = 0, bestF = 0;
    for (let i = 0; i < NPC.length; i++) {
      const c = NPC[i];
      if (!c || !c.mesh || !c.k) continue;
      const was = prevDead.get(c), now = !!c.dead, cp = c.mesh.position;
      const d = cp.distanceTo(p);
      const reach = (scale + c.k.size) * 1.1 + (s.reach || 0) * scale;

      if (was === false && now === true) {
        const byMe = (d < reach + 1.6 && biteFired) || (zapR && d < zapR && zapFired);
        if (byMe) {
          catalogue(c.kind, cp);
          const e = db.entries[c.kind];
          if (e) {
            e.taken = (e.taken || 0) + 1; e.last = Date.now();
            const bonus = Math.round(c.k.dna * dnaBonus(e.tier || 1));
            if (bonus > 0) gGain(bonus);
            if ((e.tier || 1) < 2 && e.taken >= specimensNeeded(c.kind)) analyse(c.kind);
            save();
            if (root.classList.contains('on')) renderAll(); else renderProgress();
          }
        }
      }
      prevDead.set(c, now);
      if (now || c.hidden) continue;
      if (d > OBS_MAX) continue;
      dirV.subVectors(cp, p).normalize();
      const f = dirV.dot(fwdV);
      if (f < CONE) continue;
      const score = f * 2 - d / OBS_MAX;
      if (score > bestScore) { bestScore = score; best = c; bestD = d; bestF = f; }
    }

    /* damage + death attribution */
    if (ME && prevHp !== null) {
      if (ME.hp < prevHp - 1.2 && !respawned) {
        for (const c of NPC) {
          if (!c || c.dead || !c.mesh || !c.k || c.k.dmg <= 0) continue;
          if (c.mesh.position.distanceTo(p) < (scale + c.k.size) * 1.15 + 1.2) {
            catalogue(c.kind, c.mesh.position);
            const e = db.entries[c.kind];
            if (e) { e.hits = (e.hits || 0) + 1; e.last = Date.now(); save(); }
            break;
          }
        }
      }
      if (respawned && prevHp < (s.hp || 60) * .35 && prevPos) {
        let near = null, nd = 12;
        for (const c of NPC) {
          if (!c || !c.mesh || !c.k || c.k.dmg <= 0) continue;
          const d = c.mesh.position.distanceTo(prevPos);
          if (d < nd) { nd = d; near = c; }
        }
        if (near) {
          catalogue(near.kind, prevPos);
          const e = db.entries[near.kind];
          if (e) { e.deaths = (e.deaths || 0) + 1; save(); }
        }
      }
    }
    prevHp = ME ? ME.hp : null;
    prevBite = ME ? ME.bite : 0; prevZap = ME ? ME.zapCd : 0;
    prevPos = p.clone();

    /* no subject */
    if (!best) {
      studying = false;
      progress = Math.max(0, progress - dt * 1.4);
      S.fill.style.width = (progress * 100).toFixed(1) + '%';
      if (progress <= 0) { focusKind = null; study.classList.remove('on'); ret.classList.remove('on'); if (ring) ring.visible = false; }
      else { setStudy('SUBJECT LOST — REACQUIRE', '#ff426f', 'bad'); }
      return;
    }

    const kind = best.kind, m = model(kind), t = tierOf(kind);
    if (focusKind !== kind) { focusKind = kind; progress = 0; grace = 0; lastState = ''; }
    const alert = m.alert;
    const calm = isCalm(best, bestD);
    const tooClose = bestD <= alert + 1.5;
    const moving = speed > STILL;

    study.classList.add('on');
    S.mode.textContent = t >= 1 ? 'FIELD STUDY · ' + TIER[t].label : 'FIELD STUDY · UNIDENTIFIED';
    S.name.textContent = t >= 1 ? m.name : 'UNIDENTIFIED CONTACT';
    S.dist.innerHTML = 'RANGE <b>' + bestD.toFixed(1) + ' m</b>';
    S.alert.innerHTML = t >= 1 ? 'ALERT <b>' + alert + ' m</b>' : 'ALERT <b>UNKNOWN</b>';
    S.fill.style.width = (progress * 100).toFixed(1) + '%';

    /* reticle */
    const cam = gCam();
    if (cam && projV) {
      projV.copy(best.mesh.position).project(cam);
      if (projV.z < 1) {
        ret.classList.add('on');
        ret.style.left = ((projV.x * .5 + .5) * innerWidth).toFixed(1) + 'px';
        ret.style.top = ((-projV.y * .5 + .5) * innerHeight).toFixed(1) + 'px';
        const rc = tooClose || !calm ? '#ff426f' : (holding ? '#62f0dc' : '#9bbdc6');
        ret.style.setProperty('--jr', rc);
        retT.textContent = bestD.toFixed(0) + ' m' + (t >= 1 ? ' · ' + alert + ' m ALERT' : '');
      } else ret.classList.remove('on');
    }

    /* alert ring — knowledge earns the overlay */
    ensureRing();
    if (ring) {
      if (t >= 1 && alert > 0) {
        ring.visible = true;
        ring.position.copy(best.mesh.position);
        ring.scale.setScalar(alert);
        ring.material.color.setHex(tooClose ? 0xff426f : 0x62f0dc);
        ring.material.opacity = tooClose ? .7 : .42;
      } else ring.visible = false;
    }

    /* conditions */
    let ok = true, state = '', colour = '#62f0dc', cls = '';
    if (!holding) { ok = false; state = 'HOLD Q TO STUDY THIS SUBJECT'; colour = '#9bbdc6'; }
    else if (moving) { ok = false; state = 'HOLD STILL — TOO MUCH MOVEMENT'; colour = '#ffb13d'; cls = 'warn'; }
    else if (best.hidden) { ok = false; state = 'SUBJECT CONCEALED IN COVER'; colour = '#ff426f'; cls = 'bad'; }
    else if (tooClose) { ok = false; state = 'TOO CLOSE — SUBJECT ALERT'; colour = '#ff426f'; cls = 'bad'; }
    else if (!calm) { ok = false; state = 'SUBJECT AGITATED — BACK OFF'; colour = '#ff426f'; cls = 'bad'; }
    else { state = t >= 1 ? 'STUDYING — HOLD STEADY' : 'RESOLVING RECORD — HOLD STEADY'; }

    S.cost.textContent = ok && holding ? 'BITE SUPPRESSED · DASH OFFLINE' : '';
    setStudy(state, colour, cls);

    studying = ok && holding;
    if (studying) {
      if (ME) { ME.bite = Math.max(ME.bite, .6); ME.energy = 0; }
      grace = 0;
      progress = Math.min(1, progress + dt / m.study);
      tickAcc += dt;
      if (tickAcc > .28) { tickAcc = 0; sfx('tick'); }
      if (progress >= 1) {
        progress = 0;
        if (t < 1) catalogue(kind, best.mesh.position);
        else {
          const e = db.entries[kind];
          e.obs = (e.obs || 1) + 1; e.last = Date.now();
          const z = zoneAt(best.mesh.position);
          if (z && !e.zone) e.zone = z.name;
          save(); sfx('lock');
          gGain(Math.round(m.k.dna * .5));
          if (root.classList.contains('on')) renderAll(); else renderProgress();
        }
      }
    } else {
      if (holding && !ok) {
        grace += dt;
        if (grace > GRACE) {
          if (progress > .04) sfx('break');
          progress = 0; grace = 0;
        }
      } else progress = Math.max(0, progress - dt * .9);
      S.fill.style.width = (progress * 100).toFixed(1) + '%';
    }
  }

  /* ── open / close ──────────────────────────────────────────────────── */
  let wasMenuOpen = false;
  function openJournal() {
    if (root.classList.contains('on') || !TOTAL) return;
    if (shown('editor')) { gSay('Close the Evolution Lab before opening the journal.'); return; }
    if (gMap() || shown('map')) return;
    audioInit();
    if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
    wasMenuOpen = shown('start');
    sPaused(true); clearKeys();
    holding = false; studying = false;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    const start = byId('start'); if (start) start.hidden = true;
    const howto = byId('howto-panel'); if (howto) howto.hidden = true;
    root.classList.add('on');
    document.body.classList.add('jrn-hide-launch');
    study.classList.remove('on'); ret.classList.remove('on');
    if (ring) ring.visible = false;
    bedTo(.16); sfx('open');
    if (!selected) selected = roster.find(k => tierOf(k) >= 1) || roster[0] || null;
    if (selected) { db.settings.selected = selected; if (db.entries[selected]) db.seen[selected] = true; }
    save();
    renderAll();
    const cb = q('#jrn-close', root); if (cb) cb.focus();
  }
  function closeJournal(toWater) {
    if (!root.classList.contains('on')) return;
    root.classList.remove('on');
    document.body.classList.remove('jrn-hide-launch');
    bedTo(0); sfx('close'); clearKeys(); save(true);
    holding = false; studying = false;
    if (wasMenuOpen && !toWater) {
      const start = byId('start'); if (start) start.hidden = false;
      sPaused(true); return;
    }
    if (!callDive()) {
      const start = byId('start'); if (start) start.hidden = true;
      sPaused(false);
      try { renderer.domElement.requestPointerLock(); } catch (e) {}
    }
  }

  launch.onclick = () => openJournal();
  audioBtn.onclick = () => { audioInit(); setSound(!db.settings.sound); sfx('ui'); };
  q('#jrn-close', root).onclick = () => closeJournal(false);
  q('#jrn-sound', root).onclick = () => { audioInit(); setSound(!db.settings.sound); sfx('ui'); };
  q('#jrn-proto-btn', root).onclick = () => {
    protoView = !protoView;
    q('#jrn-proto-btn', root).classList.toggle('on', protoView);
    sfx('ui'); renderList(); renderDetail();
  };
  q('#jrn-q', root).addEventListener('input', e => { query = e.target.value.trim(); renderList(); });
  const sortSel = q('#jrn-sort', root);
  sortSel.value = sortMode;
  sortSel.onchange = e => { sortMode = e.target.value; db.settings.sort = sortMode; save(); sfx('ui'); renderList(); };
  q('#jrn-filters', root).addEventListener('click', e => {
    const b = e.target.closest('.jrn-chip'); if (!b) return;
    filter = b.dataset.f; db.settings.filter = filter; save();
    qa('.jrn-chip', q('#jrn-filters', root)).forEach(c => c.classList.toggle('on', c === b));
    sfx('ui'); renderList();
  });
  qa('.jrn-chip', q('#jrn-filters', root)).forEach(c => c.classList.toggle('on', c.dataset.f === filter));

  q('#jrn-export', root).onclick = () => {
    const payload = {
      project: 'BIOMORPH', region: 'The Shallows', exported: new Date().toISOString(),
      progress: { catalogued: countTier(1), analysed: countTier(2), total: TOTAL, labPartsOpen: openPartCount() },
      species: roster.map(kind => {
        const m = model(kind), r = rec(kind), t = tierOf(kind);
        return {
          specimen: m.no, id: kind, tier: t, status: TIER[t].label,
          name: t ? m.name : null, binomial: t ? m.latin : null,
          appearance: { colour: m.colour, bodyLengthMetres: +num(m.length), girthMetres: +num(m.girth) },
          stats: { vitality: m.k.hp, cruiseSpeed: m.k.speed, biteDamage: m.k.dmg, dnaYield: m.k.dna, population: m.k.n },
          threat: m.threat.label, alertRadius: m.alert, studySeconds: +num(m.study),
          habitat: m.zones.map(z => ({ name: z.name, x: z.x, z: z.z, radius: z.r, surveyed: !!z.seen, seabedMetres: +num(FLOOR(z.x, z.z)) })),
          diet: { trophicClass: m.trophic, note: m.dietNote, prey: m.prey, predators: m.predators },
          behaviour: { note: m.temperNote, engageRadius: m.engage, idleSpeedFactor: m.idle, shoals: m.schools, concealsInKelp: m.hides },
          anatomy: m.anatomy.map(a => ({ feature: a.label, count: a.count })),
          researchYield: { tier1: m.teach[1] || [], tier2: m.teach[2] || [], unlocked: [].concat(m.teach[1] || [], m.teach[2] || []).filter(partOpen) },
          dnaBonusPercent: Math.round(dnaBonus(t) * 100),
          log: r ? {
            firstCatalogued: r.first ? new Date(r.first).toISOString() : null, region: r.zone || null,
            fieldStudies: r.obs || 0, specimensTaken: r.taken || 0, specimensRequired: m.need,
            strikesSurvived: r.hits || 0, timesDevoured: r.deaths || 0, marked: !!r.star
          } : null
        };
      })
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'biomorph-field-log.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      sfx('ui');
    } catch (e) { gSay('Export unavailable in this browser.'); }
  };

  let undoSnap = null, undoT = null, armed = false;
  const resetBtn = q('#jrn-reset', root), undoBar = q('#jrn-undo', root);
  resetBtn.onclick = () => {
    if (!armed) {
      armed = true; resetBtn.classList.add('armed');
      q('span', resetBtn).textContent = 'CONFIRM?'; sfx('warn');
      setTimeout(() => { if (armed) { armed = false; resetBtn.classList.remove('armed'); q('span', resetBtn).textContent = 'RESET'; } }, 4000);
      return;
    }
    armed = false; resetBtn.classList.remove('armed'); q('span', resetBtn).textContent = 'RESET';
    undoSnap = JSON.stringify(db);
    const keep = db.settings.sound;
    db = blank(); db.settings.sound = keep;
    selected = roster[0] || null; db.settings.selected = selected;
    save(true); renderAll(); sfx('warn');
    try { applyLabLocks(); } catch (e) {}
    q('#jrn-undo-txt', root).textContent = 'All discovery records and lab unlocks cleared.';
    undoBar.classList.add('on');
    clearTimeout(undoT);
    undoT = setTimeout(() => { undoBar.classList.remove('on'); undoSnap = null; }, 9000);
  };
  q('#jrn-undo-btn', root).onclick = () => {
    if (!undoSnap) return;
    try { db = JSON.parse(undoSnap); } catch (e) {}
    undoSnap = null; clearTimeout(undoT); undoBar.classList.remove('on');
    selected = db.settings.selected && KIND[db.settings.selected] ? db.settings.selected : roster[0];
    filter = db.settings.filter || 'all'; sortMode = db.settings.sort || 'index';
    sortSel.value = sortMode;
    qa('.jrn-chip', q('#jrn-filters', root)).forEach(c => c.classList.toggle('on', c.dataset.f === filter));
    save(true); renderAll(); sfx('catalogue');
    try { applyLabLocks(); } catch (e) {}
  };

  /* ── input ─────────────────────────────────────────────────────────── */
  addEventListener('keydown', e => {
    const open = root.classList.contains('on');
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (!open) {
      if (e.code === 'KeyQ' && !typing && !shown('editor') && !gMap()) holding = true;
      if (e.code === 'KeyJ' && !e.repeat && !typing && !shown('editor') && !gMap() && !shown('map')) {
        e.preventDefault(); e.stopPropagation(); openJournal();
      }
      return;
    }
    if (e.code === 'Escape' || (e.code === 'KeyJ' && !typing && !e.repeat)) {
      e.preventDefault(); e.stopPropagation(); closeJournal(false); return;
    }
    if (typing) { e.stopPropagation(); return; }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      const list = visibleRoster(); if (!list.length) return;
      let i = list.indexOf(selected);
      const dir = e.code === 'ArrowDown' ? 1 : -1;
      i = i < 0 ? 0 : (i + dir + list.length) % list.length;
      select(list[i]);
      const card = listEl.querySelector('[data-kind="' + list[i] + '"]');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    if (e.code === 'Enter' && selected) { e.preventDefault(); e.stopPropagation(); closeJournal(true); return; }
    if (['KeyM', 'KeyE', 'KeyF', 'KeyQ', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].indexOf(e.code) >= 0) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);
  addEventListener('keyup', e => { if (e.code === 'KeyQ') holding = false; }, true);
  addEventListener('blur', () => { holding = false; if (root.classList.contains('on')) bedTo(0); });
  addEventListener('focus', () => { if (root.classList.contains('on')) bedTo(.16); });

  document.addEventListener('pointerlockchange', () => {
    if (!root.classList.contains('on')) return;
    const start = byId('start'); if (start) start.hidden = true;
    sPaused(true);
  });
  addEventListener('beforeunload', () => save(true));

  /* ── one journal loop ──────────────────────────────────────────────── */
  let last = performance.now(), tSec = 0, bearT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > .05) dt = .05;
    tSec += dt;
    try {
      observe(dt);
      if (root.classList.contains('on')) {
        Viewer.step(dt, tSec);
        bearT += dt;
        if (bearT > .2) { bearT = 0; updateBearings(); }
      }
    } catch (e) { /* the journal must never break the dive */ }
  }

  /* ── boot ──────────────────────────────────────────────────────────── */
  setSound(db.settings.sound);
  renderProgress(); renderList(); renderProtocol();
  protoView = false;
  try { applyLabLocks(); } catch (e) {}
  requestAnimationFrame(loop);
})();
