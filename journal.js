/* ═══════════════════════════════════════════════════════════════════════
   BIOMORPH — MARINE DISCOVERY JOURNAL
   ---------------------------------------------------------------------
   Reads the living simulation. Statistics, habitats, anatomy counts and the
   food web are DERIVED from the existing systems (KINDS + NEW_KINDS, HOMES,
   ZONES, SPOTS, radii, floorY and the ecoStep behaviour constants). No species
   definition is duplicated here — NOTES holds prose annotations only.
   Adds nothing to the game's THREE.Scene and patches no game function.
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

  /* ── live handles on the existing game (read-only unless noted) ─────── */
  let KIND = null, ZON = null, HOM = null, SPT = null, NPC = [], ME = null;
  let FLOOR = null, RAD = null, MAKE = null, WIG = null;
  try { KIND = KINDS; } catch (e) {}
  try { ZON = ZONES; } catch (e) {}
  try { HOM = HOMES; } catch (e) {}
  try { SPT = SPOTS; } catch (e) {}
  try { NPC = npcs; } catch (e) {}
  try { ME = me; } catch (e) {}
  try { FLOOR = floorY; } catch (e) {}
  try { RAD = radii; } catch (e) {}
  try { MAKE = makeCreature; } catch (e) {}
  try { WIG = wiggle; } catch (e) {}
  const TH = window.THREE;
  if (!FLOOR) FLOOR = () => -19;
  if (!RAD) RAD = () => [.7, .65, 1.1];
  if (!WIG) WIG = function () {};

  const gBody = () => { try { return body || null; } catch (e) { return null; } };
  const gStats = () => { try { return stats || null; } catch (e) { return null; } };
  const gPaused = () => { try { return !!paused; } catch (e) { return true; } };
  const sPaused = v => { try { paused = v; } catch (e) {} };
  const gMapOpen = () => { try { return !!mapOpen; } catch (e) { return false; } };
  const clearKeys = () => { try { for (const k in keys) delete keys[k]; } catch (e) {} };
  const callDive = () => { try { dive(); return true; } catch (e) { return false; } };
  const gSay = t => { try { say(t); } catch (e) {} };
  const st = () => gStats() || { hp: 60, speed: 12, guard: 0, reach: 0, lure: 0, zap: 0 };
  const shown = id => { const e = byId(id); return !!e && !e.hidden; };

  /* ── prose annotations (the only authored species content) ─────────── */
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
      blurb: 'An ambusher built for patience. The lurker sits almost motionless in the weed and ruins, drifting at a fraction of normal cruise speed until something edible wanders inside its strike window.',
      diet: 'Sit-and-wait piscivore. It ignores distant prey entirely and commits only when a target is already close.',
      temper: 'Cold, and short-tempered at close range. Its detection bubble is small, which makes it far more dangerous than its speed suggests.',
      note: 'Measured drift is roughly one seventh of normal cruise. If the weed appears empty, assume it is not.'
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
    eye: { label: 'Optic cluster', colour: '#eaffff', desc: 'Paired lateral eyes. Provides the detection cone the animal actually uses to notice you.', icon: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.6"/>' },
    fin: { label: 'Pectoral fins', colour: '#62f0dc', desc: 'Lateral steering surfaces. Sets turn response during pursuit and escape.', icon: '<path d="M4 12c5-6 11-6 16 0-5 6-11 6-16 0z"/>' },
    tail: { label: 'Caudal drive', colour: '#62f0dc', desc: 'Primary thrust. Extra tail mass raises sustained cruise speed.', icon: '<path d="M4 12h9M13 6l7 6-7 6z"/>' },
    jaw: { label: 'Jaw rows', colour: '#ff426f', desc: 'Biting apparatus. Each row adds reach and bite force in contact.', icon: '<path d="M4 8l8 4 8-4M4 16l8-4 8 4"/>' },
    armour: { label: 'Dorsal plating', colour: '#8a6bff', desc: 'Fused dorsal plates. Absorbs incoming bite damage before the body does.', icon: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>' },
    spike: { label: 'Defensive spines', colour: '#ffb13d', desc: 'Rigid spines. Returns damage to anything that bites the animal.', icon: '<path d="M12 3l2.4 6.2L21 12l-6.6 2.8L12 21l-2.4-6.2L3 12l6.6-2.8z"/>' }
  };

  const THREAT = [
    { min: 22, label: 'APEX THREAT', colour: '#ff426f', cls: 'bad', text: 'Lethal. Do not engage without heavy plating and an escape route.' },
    { min: 16, label: 'HIGH THREAT', colour: '#ff8a3d', cls: 'bad', text: 'Severe. A short exchange will end a small creature.' },
    { min: 10, label: 'MODERATE THREAT', colour: '#ffb13d', cls: 'warn', text: 'Dangerous in numbers or in confined water.' },
    { min: 1, label: 'LOW THREAT', colour: '#62f0dc', cls: '', text: 'Will bite, but rarely decides a fight on its own.' },
    { min: 0, label: 'HARMLESS', colour: '#b8ff5c', cls: 'hi', text: 'No offensive capability. Safe to approach and observe.' }
  ];
  const threatOf = d => THREAT.find(t => d >= t.min) || THREAT[THREAT.length - 1];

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
  const detectRadius = (kind, k) => (k.dmg <= 0 ? 10 : kind === 'boss' ? 35 : kind === 'lurker' ? 14 : 22);
  const idleFactor = kind => (kind === 'lurker' ? .05 : .35);

  /* Mirrors makeCreature()'s assembly so the counts are the real counts. */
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
      out.push({ id: id, count: count, label: meta.label, colour: meta.colour, desc: meta.desc, icon: meta.icon });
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
      kind: kind, k: k,
      no: 'BM-' + String(roster.indexOf(kind) + 1).padStart(3, '0'),
      name: n.name || titleCase(kind),
      latin: n.latin || 'Species incognita',
      blurb: n.blurb || 'A recorded species of The Shallows. Field prose pending further observation.',
      dietNote: n.diet || (hunter ? 'Predatory. Selects smaller animals within range.' : 'Plankton feeder.'),
      temperNote: n.temper || 'Temperament under study.',
      researcher: n.note || 'No researcher annotation on file yet.',
      colour: hex(k.color), soft: rgba(k.color, .17),
      threat: th, zones: zs, hunter: hunter,
      seabed: z0 ? FLOOR(z0.x, z0.z) : -19,
      trophic: hunter ? (kind === 'boss' ? 'Apex predator' : kind === 'lurker' ? 'Ambush piscivore' : 'Pursuit piscivore')
        : (kind === 'grazer' ? 'Kelp planktivore' : 'Shoaling planktivore'),
      detect: detectRadius(kind, k), idle: idleFactor(kind),
      length: 2 * r[2] * k.size, girth: 2 * r[0] * k.size,
      playerLength: 2 * r[2] * (b && b.scale ? b.scale.x : 1),
      strikePct: s.hp ? clamp(k.dmg * (1 - (s.guard || 0)) / s.hp * 100, 0, 100) : 0,
      faster: k.speed > (s.speed || 12),
      anatomy: anatomyFor(k), prey: preyOf(kind), predators: predatorsOf(kind),
      schools: kind === 'nibbler', hides: kind === 'grazer'
    };
  }

  /* ── persistence ───────────────────────────────────────────────────── */
  const KEY = 'biomorph.journal.v1';
  const blank = () => ({ v: 1, entries: {}, seen: {}, settings: { sound: true, filter: 'all', sort: 'index', selected: null } });
  let db = blank();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object') {
        db = blank();
        db.entries = p.entries && typeof p.entries === 'object' ? p.entries : {};
        db.seen = p.seen && typeof p.seen === 'object' ? p.seen : {};
        db.settings = Object.assign(db.settings, p.settings || {});
      }
    }
  } catch (e) { db = blank(); }
  let saveT = 0;
  function save(now) {
    if (now) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} return; }
    clearTimeout(saveT);
    saveT = setTimeout(() => save(true), 320);
  }
  const rec = kind => db.entries[kind];
  const known = kind => !!(db.entries[kind] && db.entries[kind].found);
  const foundCount = () => roster.filter(known).length;
  const rumoured = kind => zonesFor(kind).some(z => z.seen);

  /* ── audio: hydrophone bed + event pings, scoped to the journal ─────── */
  const AU = { ctx: null, master: null, bed: null, ready: false, last: {} };
  function audioInit() {
    if (AU.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { AU.ctx = new AC(); } catch (e) { return; }
    const c = AU.ctx;
    AU.master = c.createGain();
    AU.master.gain.value = db.settings.sound ? .5 : 0;
    AU.master.connect(c.destination);
    const n = Math.floor(c.sampleRate * 2), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * .6;
    AU.noise = buf;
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
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || .12, t + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + .05);
  }
  function sfx(k) {
    if (!AU.ready || !db.settings.sound) return;
    const now = performance.now();
    if (AU.last[k] && now - AU.last[k] < 55) return;
    AU.last[k] = now;
    if (k === 'discover') { ping(523, .5, 'sine', .16, 1046); setTimeout(() => ping(784, .55, 'triangle', .11, 1568), 110); setTimeout(() => ping(1046, .7, 'sine', .08), 240); }
    else if (k === 'study') ping(880, .16, 'sine', .07, 1180);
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
  }

  /* ── data-driven specimen glyph ────────────────────────────────────── */
  function glyph(kind, discovered, W, H) {
    const k = KIND[kind], p = k.parts || {};
    W = W || 48; H = H || 32;
    const scale = clamp(.42 + k.size * .17, .42, 1);
    const cx = W * .46, cy = H * .5, rx = W * .27 * scale, ry = H * .27 * scale;
    const col = discovered ? hex(k.color) : '#3d5c67';
    const stroke = discovered ? 'rgba(234,255,255,.55)' : 'rgba(155,189,198,.4)';
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">';
    s += '<g fill="' + col + '" stroke="' + stroke + '" stroke-width="1"' + (discovered ? '' : ' stroke-dasharray="3 2"') + '>';
    s += '<path d="M' + (cx - rx * .95) + ' ' + cy + ' L' + (cx - rx * 2.05) + ' ' + (cy - ry * .95) + ' L' + (cx - rx * 1.75) + ' ' + cy + ' L' + (cx - rx * 2.05) + ' ' + (cy + ry * .95) + ' Z"/>';
    if ((p.tail || 0) > 1) s += '<path d="M' + (cx - rx * 1.5) + ' ' + cy + ' L' + (cx - rx * 2.5) + ' ' + (cy - ry * .5) + ' L' + (cx - rx * 2.5) + ' ' + (cy + ry * .5) + ' Z" opacity=".7"/>';
    s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"/>';
    s += '<path d="M' + (cx - rx * .1) + ' ' + (cy - ry * .9) + ' L' + (cx + rx * .25) + ' ' + (cy - ry * 2.05) + ' L' + (cx + rx * .55) + ' ' + (cy - ry * .8) + ' Z" opacity=".85"/>';
    s += '<path d="M' + (cx + rx * .1) + ' ' + (cy + ry * .55) + ' L' + (cx - rx * .35) + ' ' + (cy + ry * 1.7) + ' L' + (cx + rx * .5) + ' ' + (cy + ry * .8) + ' Z" opacity=".7"/>';
    for (let i = 0; i < (p.armour || 0); i++) {
      const ax = cx - rx * .45 + i * rx * .55;
      s += '<path d="M' + (ax - rx * .2) + ' ' + (cy - ry * .75) + ' Q' + ax + ' ' + (cy - ry * 1.5) + ' ' + (ax + rx * .2) + ' ' + (cy - ry * .75) + '" fill="none" stroke="#8a6bff" stroke-width="1.6"/>';
    }
    for (let i = 0; i < (p.spikes || 0); i++) {
      const ax = cx - rx * .3 + i * rx * .5;
      s += '<path d="M' + ax + ' ' + (cy - ry * .8) + ' L' + (ax + rx * .1) + ' ' + (cy - ry * 1.85) + ' L' + (ax + rx * .22) + ' ' + (cy - ry * .78) + ' Z" fill="#ffb13d" stroke="none" opacity=".9"/>';
    }
    for (let i = 0; i < (p.jaws || 0); i++) {
      const ay = cy + ry * (.1 + i * .3);
      s += '<path d="M' + (cx + rx * .55) + ' ' + ay + ' L' + (cx + rx * 1.02) + ' ' + (ay + ry * .12) + '" fill="none" stroke="#ff426f" stroke-width="1.5"/>';
    }
    s += '</g>';
    if (discovered) s += '<circle cx="' + (cx + rx * .58) + '" cy="' + (cy - ry * .3) + '" r="' + Math.max(1.4, ry * .17) + '" fill="#04202e" stroke="#eaffff" stroke-width=".8"/>';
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
    drop: '<path d="M12 3c4.5 3 7 6 7 9.5A7 7 0 0 1 5 12.5C5 9 7.5 6 12 3z"/><path d="M12 8.5v8M9 12h6"/>'
  };
  const svg = p => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';

  const launch = document.createElement('button');
  launch.id = 'jrn-launch';
  launch.type = 'button';
  launch.setAttribute('aria-label', 'Open Marine Discovery Journal (J)');
  launch.innerHTML = svg(ICON.book) +
    '<span class="jl-txt"><span class="jl-main">FIELD JOURNAL</span><span class="jl-sub">PRESS J</span></span>' +
    '<span class="jl-badge" id="jrn-badge">0/0</span>';
  document.body.appendChild(launch);

  const obs = document.createElement('div');
  obs.id = 'jrn-obs';
  obs.setAttribute('aria-live', 'polite');
  obs.innerHTML = '<div class="jo-top"><span class="jo-lab">OBSERVING</span><span class="jo-name" id="jo-name">—</span></div>' +
    '<div class="jo-track"><i class="jo-fill" id="jo-fill"></i></div>' +
    '<div class="jo-hint" id="jo-hint">Hold the specimen in view to catalogue it.</div>';
  document.body.appendChild(obs);
  const obsName = q('#jo-name', obs), obsFill = q('#jo-fill', obs), obsHint = q('#jo-hint', obs);

  const toasts = document.createElement('div');
  toasts.id = 'jrn-toasts';
  toasts.setAttribute('aria-live', 'polite');
  document.body.appendChild(toasts);

  const root = document.createElement('div');
  root.id = 'journal';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Marine Discovery Journal');
  root.innerHTML =
'<div class="jrn-scrim"></div>' +
'<div class="jrn-shell">' +
  '<header class="jrn-head">' +
    '<div class="jrn-mark">' + svg(ICON.drop) +
      '<div><b>MARINE DISCOVERY JOURNAL</b><span>BIOMORPH · THE SHALLOWS · SURVEY 01</span></div>' +
    '</div>' +
    '<div class="jrn-prog">' +
      '<div class="jrn-ring">' +
        '<svg viewBox="0 0 52 52">' +
          '<defs><linearGradient id="jrnGrad" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0" stop-color="#62f0dc"/><stop offset="1" stop-color="#b8ff5c"/>' +
          '</linearGradient></defs>' +
          '<circle class="jr-bg" cx="26" cy="26" r="22"/>' +
          '<circle class="jr-fg" id="jrn-ring" cx="26" cy="26" r="22" stroke-dasharray="138.2" stroke-dashoffset="138.2"/>' +
        '</svg><b id="jrn-pct">0%</b>' +
      '</div>' +
      '<div class="jp-txt"><strong id="jrn-count">0 / 0 CATALOGUED</strong>' +
        '<span id="jrn-next">SURVEY IN PROGRESS</span>' +
        '<div class="jp-bar"><i id="jrn-bar"></i></div></div>' +
    '</div>' +
    '<div class="jrn-tools">' +
      '<label class="jrn-search">' + svg(ICON.search) +
        '<input id="jrn-q" type="search" placeholder="Search species, habitat, diet…" aria-label="Search the catalogue"></label>' +
      '<select class="jrn-sel" id="jrn-sort" aria-label="Sort catalogue">' +
        '<option value="index">SORT · SPECIMEN No.</option>' +
        '<option value="threat">SORT · THREAT</option>' +
        '<option value="size">SORT · SIZE</option>' +
        '<option value="name">SORT · NAME</option>' +
        '<option value="recent">SORT · RECENT</option>' +
      '</select>' +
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
        '<button class="jrn-chip good" data-f="known" type="button">CATALOGUED</button>' +
        '<button class="jrn-chip warn" data-f="unknown" type="button">UNIDENTIFIED</button>' +
        '<button class="jrn-chip star" data-f="starred" type="button">★ MARKED</button>' +
      '</div>' +
      '<div class="jrn-list" id="jrn-list" role="listbox" aria-label="Species catalogue"></div>' +
      '<div class="jrn-rail-foot">' +
        '<div class="jrn-legend"><i class="known"></i>CATALOGUED — FULL RECORD AVAILABLE</div>' +
        '<div class="jrn-legend"><i class="unknown"></i>UNIDENTIFIED — SILHOUETTE ONLY</div>' +
      '</div>' +
    '</aside>' +
    '<section class="jrn-detail" id="jrn-detail"></section>' +
  '</div>' +
  '<div id="jrn-undo"><span id="jrn-undo-txt">Journal cleared.</span><button id="jrn-undo-btn" type="button">UNDO</button></div>' +
'</div>';
  document.body.appendChild(root);

  const listEl = q('#jrn-list', root);
  const detailEl = q('#jrn-detail', root);
  const badgeEl = q('#jrn-badge');

  /* additive integration with the existing menu and field guide */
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
        '<span class="keycap wide">HOLD VIEW</span><span class="control-name">Catalogue a species by watching it</span>';
      guide.appendChild(row);
    }
  })();

  /* ── specimen viewer (own renderer; never touches the game scene) ───── */
  const Viewer = {
    ok: false, pr: null, scene: null, cam: null, holder: null, env: null,
    meshes: {}, cur: null, sil: null, host: null, canvas: null, ro: null,
    th: .85, ph: 1.14, dist: 8, tth: .85, tph: 1.14, tdist: 8,
    spin: true, drag: false, px: 0, py: 0, idle: 0, radius: 2,
    build() {
      if (this.ok || !TH || !MAKE) return false;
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
      grid.position.y = -2.58; grid.material.transparent = true; grid.material.opacity = .45;
      this.env.add(grid);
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
      this.ok = true;
      this.bind();
      return true;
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
        this.tth -= dx * .008;
        this.tph = clamp(this.tph - dy * .006, .3, 1.5);
        this.idle = 0;
      });
      const up = () => { this.drag = false; if (this.host) this.host.classList.remove('drag'); };
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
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
      this.resize();
      return true;
    },
    resize() {
      if (!this.ok || !this.host) return;
      const w = Math.max(2, this.host.clientWidth), h = Math.max(2, this.host.clientHeight);
      this.pr.setSize(w, h, false);
      this.cam.aspect = w / h;
      this.cam.updateProjectionMatrix();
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
      const e = { m: m, orig: orig, radius: Math.max(.45, sph.radius), centre: sph.center.clone() };
      this.meshes[kind] = e;
      return e;
    },
    show(kind, silhouette) {
      if (!this.ok) return;
      const e = this.entry(kind);
      if (!e) return;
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
  let query = '';
  let selected = db.settings.selected && KIND && KIND[db.settings.selected] ? db.settings.selected : null;
  let zoneRefs = [];

  function visibleRoster() {
    let list = roster.slice();
    if (filter === 'known') list = list.filter(known);
    else if (filter === 'unknown') list = list.filter(k => !known(k));
    else if (filter === 'starred') list = list.filter(k => rec(k) && rec(k).star);
    if (query) {
      const s = query.toLowerCase();
      list = list.filter(kind => {
        const m = model(kind);
        const hay = known(kind)
          ? [m.name, m.latin, m.trophic, m.threat.label, m.dietNote, m.temperNote].concat(m.zones.map(z => z.name)).join(' ')
          : [m.no, 'unidentified'].concat(m.zones.filter(z => z.seen).map(z => z.name)).join(' ');
        return hay.toLowerCase().indexOf(s) >= 0;
      });
    }
    if (sortMode === 'threat') list.sort((a, b) => KIND[b].dmg - KIND[a].dmg);
    else if (sortMode === 'size') list.sort((a, b) => KIND[b].size - KIND[a].size);
    else if (sortMode === 'name') list.sort((a, b) => (known(a) ? model(a).name : 'zzz').localeCompare(known(b) ? model(b).name : 'zzz'));
    else if (sortMode === 'recent') list.sort((a, b) => ((rec(b) && rec(b).last) || 0) - ((rec(a) && rec(a).last) || 0));
    return list;
  }

  function renderProgress() {
    const n = foundCount(), pct = TOTAL ? Math.round(n / TOTAL * 100) : 0;
    q('#jrn-count', root).textContent = n + ' / ' + TOTAL + ' CATALOGUED';
    q('#jrn-pct', root).textContent = pct + '%';
    q('#jrn-bar', root).style.width = pct + '%';
    q('#jrn-ring', root).setAttribute('stroke-dashoffset', String(2 * Math.PI * 22 * (1 - (TOTAL ? n / TOTAL : 0))));
    const next = roster.find(k => !known(k));
    let lead = 'SURVEY COMPLETE · ALL SPECIES LOGGED';
    if (next) {
      const z = zonesFor(next).filter(zz => zz.seen)[0];
      lead = z ? 'NEXT LEAD · ' + z.name.toUpperCase() : 'NEXT LEAD · UNCHARTED WATER';
    }
    q('#jrn-next', root).textContent = lead;
    badgeEl.textContent = n + '/' + TOTAL;
    badgeEl.style.color = n === TOTAL && TOTAL ? '#b8ff5c' : '#62f0dc';
  }

  function renderList() {
    const list = visibleRoster();
    listEl.innerHTML = '';
    if (!list.length) {
      const e = document.createElement('div');
      e.className = 'jrn-empty';
      e.textContent = 'No specimens match this filter.';
      listEl.appendChild(e);
      return;
    }
    for (const kind of list) {
      const m = model(kind), got = known(kind), r = rec(kind);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'jrn-card' + (got ? '' : ' locked') + (selected === kind ? ' on' : '');
      b.style.setProperty('--jc', got ? m.colour : '#5b7688');
      b.style.setProperty('--jc-soft', got ? m.soft : 'rgba(91,118,136,.16)');
      b.dataset.kind = kind;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(selected === kind));
      b.innerHTML = '<span class="jc-glyph">' + glyph(kind, got, 48, 32) + '</span>' +
        '<span class="jc-txt"><span class="jc-no">' + m.no + '</span>' +
        '<span class="jc-name">' + esc(got ? m.name : 'UNIDENTIFIED') + '</span>' +
        '<span class="jc-tag" style="color:' + (got ? m.threat.colour : '#6d939e') + '">' + (got ? m.threat.label : 'NO RECORD') + '</span></span>' +
        (r && r.star ? '<span class="jc-star">★</span>' : (got && !db.seen[kind] ? '<span class="jc-new">NEW</span>' : ''));
      b.onclick = () => select(kind);
      listEl.appendChild(b);
    }
  }

  const SECTIONS = [['id', 'IDENTIFICATION'], ['habitat', 'HABITAT & RANGE'], ['diet', 'DIET & FEEDING'],
    ['behaviour', 'BEHAVIOUR'], ['anatomy', 'ANATOMY'], ['log', 'FIELD LOG']];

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

  function renderBlank() {
    detailEl.innerHTML =
'<div class="jrn-blank"><div class="jb-in">' + svg(ICON.drop) +
'<h3>THE SURVEY BEGINS SMALL</h3>' +
'<p>Every animal in The Shallows starts as a silhouette. Keep one in view long enough and the journal resolves it into a full record — appearance, range, diet, temperament, threat and anatomy.</p>' +
'<div class="jrn-steps">' +
'<div class="jrn-step"><b>01</b><span>Dive in and find a creature. Nibblers shoal close to your spawn point.</span></div>' +
'<div class="jrn-step"><b>02</b><span>Face it and hold it in view. The observation meter fills automatically.</span></div>' +
'<div class="jrn-step"><b>03</b><span>Press <strong>J</strong> to read the record, then follow its range bearings back into the water.</span></div>' +
'</div></div></div>';
  }

  function renderDetail() {
    zoneRefs = [];
    if (!selected || !KIND || !KIND[selected]) { renderBlank(); return; }
    const kind = selected, m = model(kind), k = m.k, got = known(kind), r = rec(kind) || {};
    const s = st();
    const maxHpRef = Math.max.apply(null, [1].concat(roster.map(x => KIND[x].hp)));
    const maxSpd = Math.max.apply(null, [1].concat(roster.map(x => KIND[x].speed)));
    const unlocked = (r.obs || 0) >= 3;

    const stat = (label, value, unit, cls, meter, mc) =>
      '<div class="jrn-stat ' + (cls || '') + '"><u>' + label + '</u><b>' + value +
      (unit ? '<small>' + unit + '</small>' : '') + '</b>' +
      (meter !== undefined ? '<div class="jrn-meter" style="--jm:' + (mc || '#62f0dc') + '"><i style="width:' + clamp(meter, 0, 100) + '%"></i></div>' : '') +
      '</div>';

    const tagList = (arr, empty) => arr.length
      ? '<div class="jrn-tags">' + arr.map(o => {
        const om = model(o);
        return '<span class="jrn-tag" style="color:' + (known(o) ? om.colour : '#6d939e') + '"><i></i>' +
          esc(known(o) ? om.name : om.no + ' · UNIDENTIFIED') + '</span>';
      }).join('') + '</div>'
      : '<div class="jrn-tags"><span class="jrn-tag muted">' + esc(empty) + '</span></div>';

    const zoneRows = got
      ? m.zones.map(z => '<div class="jrn-zone' + (z.seen ? '' : ' unseen') + '" style="--jz:' + z.colour + ';--jz-soft:' + rgbaCss(z.colour, .12) + '">' +
        '<div><div class="jz-name">' + esc(z.name) + '</div>' +
        '<div class="jz-sub">' + (z.seen ? 'X ' + Math.round(z.x) + ' · Z ' + Math.round(z.z) + ' · RADIUS ' + Math.round(z.r) + ' m' : 'REGION NOT YET SURVEYED') + '</div></div>' +
        '<div class="jz-right"><div class="jz-dist">' + (z.seen ? '—' : '?') + '<small>' + (z.seen ? 'METRES AWAY' : 'UNCHARTED') + '</small></div>' +
        '<div class="jz-arrow">' + svg(ICON.arrow) + '</div></div></div>').join('')
      : m.zones.map(z => '<div class="jrn-zone unseen" style="--jz:' + z.colour + ';--jz-soft:' + rgbaCss(z.colour, .1) + '">' +
        '<div><div class="jz-name">' + esc(z.seen ? z.name : 'UNCHARTED REGION') + '</div>' +
        '<div class="jz-sub">' + (z.seen ? 'REPORTED SIGHTINGS · NOT CONFIRMED' : 'REGION NOT YET SURVEYED') + '</div></div>' +
        '<div class="jz-right"><div class="jz-dist">?<small>UNCONFIRMED</small></div></div></div>').join('');

    const anat = m.anatomy.map(a => '<div class="jrn-part" style="--jp:' + a.colour + '">' +
      '<span class="jp-ic">' + svg(a.icon) + '</span>' +
      '<span class="jp-b"><span class="jp-n">' + esc(a.label) + '<span>×' + a.count + '</span></span>' +
      '<span class="jp-d">' + esc(a.desc) + '</span></span></div>').join('');

    detailEl.innerHTML =
'<div class="jrn-dhead"><div>' +
  '<div class="jd-no">SPECIMEN ' + m.no + ' · ' + (got ? 'RECORD COMPLETE' : 'AWAITING OBSERVATION') + '</div>' +
  '<div class="jd-name">' + esc(got ? m.name : 'UNIDENTIFIED SPECIMEN') + '</div>' +
  '<div class="jd-lat">' + esc(got ? m.latin : 'classification pending') + '</div></div>' +
  '<div class="jrn-threat" style="color:' + (got ? m.threat.colour : '#6d939e') + '"><i></i>' + (got ? m.threat.label : 'THREAT UNKNOWN') + '</div>' +
'</div>' +
'<div class="jrn-scroll" id="jrn-scroll">' +
  '<div class="jrn-hero">' +
    '<div class="jrn-viewer' + (got ? '' : ' locked') + '" id="jrn-viewer">' +
      '<span class="jv-corner tl"></span><span class="jv-corner tr"></span><span class="jv-corner bl"></span><span class="jv-corner br"></span>' +
      '<span class="jv-scan"></span>' +
      '<span class="jv-lab">' + (got ? 'LIVE SPECIMEN RENDER' : 'SONAR SILHOUETTE') + '</span>' +
      '<span class="jv-scale">' + (got ? 'BODY LENGTH ≈ ' + num(m.length) + ' m' : 'DIMENSIONS UNRESOLVED') + '</span>' +
      '<span class="jv-hint">DRAG TO ORBIT · SCROLL TO ZOOM</span>' +
      '<div class="jv-veil"><b>?</b><span>OBSERVE THIS SPECIES IN THE WATER<br>TO RESOLVE ITS RECORD</span></div>' +
      '<div class="jv-tools jrn-vtools">' +
        '<button type="button" id="jrn-spin" class="' + (Viewer.spin ? 'on' : '') + '" title="Toggle auto-orbit" aria-label="Toggle auto-orbit">' + svg(ICON.spin) + '</button>' +
        '<button type="button" id="jrn-vreset" title="Reset view" aria-label="Reset view">' + svg(ICON.home) + '</button>' +
      '</div>' +
    '</div>' +
    '<div class="jrn-facts">' +
      '<p class="jrn-summary">' + esc(got ? m.blurb : 'Sonar has returned a body plan but no confirmed identification. Approach and hold this animal in view — the journal will resolve the record automatically.') + '</p>' +
      '<div class="jrn-stats">' +
        stat('BODY LENGTH', got ? num(m.length) : '—', got ? 'm' : '', '', got ? clamp(m.length / 8 * 100, 4, 100) : 0, m.colour) +
        stat('VITALITY', got ? k.hp : '—', got ? 'hp' : '', '', got ? k.hp / maxHpRef * 100 : 0, '#b8ff5c') +
        stat('CRUISE SPEED', got ? num(k.speed) : '—', got ? 'm/s' : '', got && m.faster ? 'warn' : '', got ? k.speed / maxSpd * 100 : 0, '#62f0dc') +
        stat('BITE FORCE', got ? (k.dmg || 0) : '—', got ? 'dmg' : '', got ? m.threat.cls : '', got ? m.strikePct : 0, m.threat.colour) +
        stat('DNA YIELD', got ? k.dna : '—', got ? 'dna' : '', got ? 'hi' : '') +
        stat('POPULATION', got ? k.n : '—', got ? 'logged' : '') +
      '</div>' +
    '</div>' +
  '</div>' +
  '<nav class="jrn-subnav" id="jrn-subnav">' +
    SECTIONS.map((x, i) => '<button type="button" data-s="' + x[0] + '" class="' + (i === 0 ? 'on' : '') + '">' + x[1] + '</button>').join('') +
  '</nav>' +

  '<section class="jrn-sect" id="jsec-id"><h3>Identification<em>' + m.no + '</em></h3>' +
    (got
      ? '<p class="jrn-p"><strong>' + esc(m.name) + '</strong> — <em>' + esc(m.latin) + '</em>. Trophic class <span class="hl">' + esc(m.trophic) + '</span>. ' + esc(m.blurb) + '</p>' +
        '<div class="jrn-grid">' +
        '<div class="jrn-box"><u>THREAT ASSESSMENT</u><p><b style="color:' + m.threat.colour + '">' + m.threat.label + '</b></p><p>' + esc(m.threat.text) + '</p>' +
        '<p>A single strike removes <b>' + num(m.strikePct) + '%</b> of your current vitality at this evolution stage.</p></div>' +
        '<div class="jrn-box"><u>RELATIVE MOBILITY</u><p>' + (m.faster ? '<b style="color:#ffb13d">Outpaces you.</b> It can close or disengage at will.' : '<b style="color:#b8ff5c">Slower than you.</b> You control the engagement distance.') + '</p>' +
        '<p>Cruise <b>' + num(k.speed) + ' m/s</b> against your <b>' + num(s.speed || 12) + ' m/s</b>.</p></div>' +
        '<div class="jrn-box"><u>BODY PLAN</u><p>Length <b>' + num(m.length) + ' m</b> · girth <b>' + num(m.girth) + ' m</b>.</p>' +
        '<p>Your own body currently measures <b>' + num(m.playerLength) + ' m</b>. Rendered from the same anatomy pipeline that builds every living creature in the simulation.</p></div>' +
        '</div>'
      : '<p class="jrn-p">No identification on file. ' + (rumoured(kind)
        ? 'Sonar contacts have been logged in <span class="hl">' + esc((zonesFor(kind).filter(z => z.seen)[0] || {}).name || '') + '</span> — search that region.'
        : 'No regional contacts yet. Explore further water to generate a lead.') + '</p>') +
  '</section>' +

  '<section class="jrn-sect" id="jsec-habitat"><h3>Habitat &amp; range<em>' + m.zones.length + ' REGION' + (m.zones.length === 1 ? '' : 'S') + '</em></h3>' +
    '<p class="jrn-p">' + (got
      ? 'Range is drawn live from the ecosystem habitat table. Individuals hold station inside their home region and return to it when pushed beyond its radius. They cruise <span class="hl">3–12 m above the local seabed</span>, which sits at roughly <span class="hl">' + num(m.seabed) + ' m</span> in the primary region. Bearings below update against your live position.'
      : 'Habitat assignment is withheld until the species is catalogued. Regions you have personally surveyed still surface as leads.') + '</p>' +
    '<div class="jrn-zones">' + (zoneRows || '<div class="jrn-box"><u>RANGE</u><p>No habitat assignment on file.</p></div>') + '</div>' +
  '</section>' +

  '<section class="jrn-sect" id="jsec-diet"><h3>Diet &amp; feeding behaviour<em>' + (got ? esc(m.trophic) : 'UNKNOWN') + '</em></h3>' +
    (got
      ? '<p class="jrn-p">' + esc(m.dietNote) + '</p><div class="jrn-grid">' +
        '<div class="jrn-box"><u>FEEDING MECHANISM</u><p>' + (m.hunter
          ? 'Selects the smallest animal inside its detection radius, commits to pursuit, and strikes on contact.'
          : 'Seeks drifting plankton within <b>12 m</b> and consumes it on contact, then re-acquires.') + '</p>' +
        '<p>' + (m.hunter ? 'Satiation interval after a kill: <b>14 s</b>.' : 'Feeds continuously; no satiation interval recorded.') + '</p></div>' +
        '<div class="jrn-box"><u>PREY SPECTRUM</u><p>Accepts targets below <b>' + num(k.size * .75) + '</b> body scale.</p>' + tagList(m.prey, m.hunter ? 'No smaller species recorded' : 'Non-predatory — plankton only') + '</div>' +
        '<div class="jrn-box"><u>PREDATION PRESSURE</u><p>Hunted by animals above <b>' + num(k.size * 1.3) + '</b> body scale.</p>' + tagList(m.predators, 'No recorded predators') + '</div>' +
        '</div>'
      : '<p class="jrn-p">Feeding behaviour unresolved. Observe the animal taking a meal to complete this section.</p>') +
  '</section>' +

  '<section class="jrn-sect" id="jsec-behaviour"><h3>Behaviour &amp; temperament<em>' + (got ? (m.hunter ? 'PREDATORY' : 'EVASIVE') : 'UNKNOWN') + '</em></h3>' +
    (got
      ? '<p class="jrn-p">' + esc(m.temperNote) + '</p><div class="jrn-grid">' +
        '<div class="jrn-box"><u>DETECTION</u><p>' + (m.hunter ? 'Engages targets inside <b>' + m.detect + ' m</b>.' : 'Flees anything inside <b>' + m.detect + ' m</b> unless a lure organ draws it in.') + '</p>' +
        '<p>Beyond that radius it drifts at <b>' + Math.round(m.idle * 100) + '%</b> of cruise speed.</p></div>' +
        '<div class="jrn-box"><u>SOCIAL STRUCTURE</u><p>' + (m.schools ? 'Shoals with its own kind, averaging neighbour positions inside <b>9 m</b>.' : 'Solitary. No cohesion behaviour recorded.') + '</p>' +
        '<p>Territory leash: returns home beyond <b>' + (m.zones[0] ? Math.round(m.zones[0].r) : '—') + ' m</b>.</p></div>' +
        '<div class="jrn-box"><u>DEFENSIVE RESPONSE</u><p>' + (m.hides ? 'Breaks for the nearest kelp stand within <b>18 m</b> and holds nearly still inside <b>3 m</b> of a frond.'
          : (k.parts && k.parts.spikes ? 'Spines return damage on contact — biting it hurts you.' : 'Relies on flight and open water.')) + '</p>' +
        '<p>' + (k.parts && k.parts.armour ? 'Dorsal plating absorbs a share of incoming bite damage.' : 'No structural damage mitigation.') + '</p></div>' +
        '</div>' +
        '<div class="jrn-annot' + (unlocked ? '' : ' locked') + '"><u>RESEARCHER\'S ANNOTATION' +
        (unlocked ? '' : ' · ' + Math.max(0, 3 - (r.obs || 0)) + ' MORE STUDY CYCLES TO UNLOCK') + '</u>' +
        '<p>' + esc(unlocked ? m.researcher : 'Additional study cycles are required before this annotation is released.') + '</p></div>'
      : '<p class="jrn-p">Temperament unresolved. Approach carefully — an unidentified animal is not necessarily a harmless one.</p>') +
  '</section>' +

  '<section class="jrn-sect" id="jsec-anatomy"><h3>Known anatomical features<em>' +
    (got ? m.anatomy.reduce((a, b) => a + b.count, 0) + ' STRUCTURES' : 'UNRESOLVED') + '</em></h3>' +
    (got ? '<p class="jrn-p">Structure counts are read directly from the specimen anatomy definition — the same data that assembles the animal you see swimming.</p><div class="jrn-anat">' + anat + '</div>'
      : '<p class="jrn-p">Anatomy withheld pending identification. The silhouette above is reconstructed from sonar return only.</p>') +
  '</section>' +

  '<section class="jrn-sect" id="jsec-log"><h3>Field log<em>' + (got ? 'ACTIVE' : 'EMPTY') + '</em></h3>' +
    (got ? '<div class="jrn-log">' +
      logRow('#b8ff5c', 'FIRST CATALOGUED', fmtDate(r.first) + ' <span>· ' + esc(r.zone || 'The Shallows') + '</span>') +
      logRow('#62f0dc', 'STUDY CYCLES', (r.obs || 1) + ' <span>completed observation passes</span>') +
      logRow('#8a6bff', 'LAST CONTACT', fmtDate(r.last)) +
      logRow('#ffb13d', 'SPECIMENS TAKEN', (r.eaten || 0) + ' <span>consumed by you</span>') +
      logRow('#ff426f', 'STRIKES SURVIVED', (r.hits || 0) + ' <span>recorded against your vitality</span>') +
      logRow('#d8c58a', 'MARKED FOR STUDY', r.star ? 'Yes <span>· pinned to the marked filter</span>' : 'No') +
      '</div>' : '<p class="jrn-p">No entries. The log opens the moment this species is catalogued.</p>') +
  '</section>' +
'</div>' +
'<div class="jrn-dfoot">' +
  '<span class="jdf-note">' + (got ? 'RECORD PERSISTED LOCALLY · ' + esc(m.no) : 'OBSERVE IN THE WATER TO COMPLETE THIS RECORD') + '</span>' +
  '<button class="jrn-act' + (r.star ? ' on' : '') + '" type="button" id="jrn-star"' + (got ? '' : ' disabled') + '>' + svg(ICON.star) + '<span>' + (r.star ? 'MARKED' : 'MARK SPECIES') + '</span></button>' +
  '<button class="jrn-act primary" type="button" id="jrn-dive">' + svg(ICON.compass) + '<span>' + (got ? 'RETURN TO THE WATER' : 'GO AND FIND IT') + '</span></button>' +
'</div>';

    const host = q('#jrn-viewer', detailEl);
    if (Viewer.mount(host)) Viewer.show(kind, !got);
    else host.insertAdjacentHTML('beforeend', '<div class="jv-veil" style="display:block"><span>RENDER UNAVAILABLE ON THIS DEVICE</span></div>');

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

    if (got) {
      const rows = qa('.jrn-zone', detailEl);
      m.zones.forEach((z, i) => {
        if (!rows[i]) return;
        zoneRefs.push({ z: z, d: q('.jz-dist', rows[i]), a: q('.jz-arrow', rows[i]) });
      });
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
    selected = kind;
    db.settings.selected = kind;
    if (db.entries[kind]) db.seen[kind] = true;
    save();
    sfx('select');
    renderList();
    renderDetail();
  }
  const renderAll = () => { renderProgress(); renderList(); renderDetail(); };

  /* ── discovery ─────────────────────────────────────────────────────── */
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
    const t = document.createElement('div');
    t.className = 'jrn-toast';
    t.style.setProperty('--jt', colour);
    t.innerHTML = '<span class="jt-glyph">' + glyph(kind, true, 42, 30) + '</span>' +
      '<span class="jt-body"><span class="jt-kick">' + esc(kick) + '</span>' +
      '<span class="jt-name">' + esc(m.name) + '</span>' +
      '<span class="jt-meta">' + esc(meta) + '</span></span><span class="jt-key">J</span>';
    toasts.appendChild(t);
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 5300);
  }
  function discover(kind, pos) {
    if (!KIND || !KIND[kind] || known(kind)) return;
    const z = pos ? zoneAt(pos) : null, now = Date.now();
    db.entries[kind] = { found: true, first: now, last: now, obs: 1, eaten: 0, hits: 0, star: false, zone: z ? z.name : 'The Shallows' };
    db.seen[kind] = false;
    save(true);
    const m = model(kind);
    pushToast(kind, 'SPECIES CATALOGUED · ' + m.no, m.threat.label + ' · ' + m.trophic, m.threat.colour);
    sfx('discover');
    launch.classList.remove('jl-fresh'); void launch.offsetWidth; launch.classList.add('jl-fresh');
    gSay('Journal updated: ' + m.name + '. Press J to read the record.');
    if (root.classList.contains('on')) renderAll();
    else { renderProgress(); renderList(); }
  }

  /* ── observation ───────────────────────────────────────────────────── */
  let focusKind = null, focusProgress = 0, studyClock = 0, lastHp = null;
  const studyCool = {}, prevDead = new WeakMap();
  const fwdV = TH ? new TH.Vector3() : null, dirV = TH ? new TH.Vector3() : null;

  function observe(dt) {
    const b = gBody();
    const jOpen = root.classList.contains('on');
    const edOpen = shown('editor'), mOpen = gMapOpen() || shown('map');
    document.body.classList.toggle('jrn-hide-launch', edOpen || mOpen || jOpen || shown('start') || shown('howto-panel'));
    const active = b && fwdV && !gPaused() && !jOpen && !edOpen && !mOpen && !shown('howto-panel');

    if (!active) {
      focusProgress = Math.max(0, focusProgress - dt * 1.6);
      if (focusProgress <= 0) { obs.classList.remove('on'); focusKind = null; }
      else obsFill.style.width = (focusProgress * 100).toFixed(1) + '%';
      lastHp = ME ? ME.hp : null;
      for (const c of NPC) if (c) prevDead.set(c, !!c.dead);
      return;
    }

    const p = b.position, s = st();
    const scale = b.scale ? b.scale.x : 1;
    fwdV.set(0, 0, 1).applyEuler(b.rotation);
    let best = null, bestScore = 0, contact = null;

    for (let i = 0; i < NPC.length; i++) {
      const c = NPC[i];
      if (!c || !c.mesh || !c.k) continue;
      const was = prevDead.get(c), now = !!c.dead, cp = c.mesh.position;
      const d = cp.distanceTo(p);
      const reach = (scale + c.k.size) * 1.1 + (s.reach || 0) * scale;
      const zapR = s.zap ? 8 + s.zap * 3 : 0;

      if (d < reach + 1.5 && !now) contact = c.kind;

      if (was === false && now === true) {
        /* witnessed a death nearby — a genuine encounter */
        dirV.subVectors(cp, p).normalize();
        if (d < 24 && dirV.dot(fwdV) > .1) {
          discover(c.kind, cp);
          const e = db.entries[c.kind];
          const byMe = (d < reach + 1.5 && ME && ME.bite > .2) || (zapR && d < zapR && ME && ME.zapCd > 3.4);
          if (e && byMe) { e.eaten = (e.eaten || 0) + 1; e.last = Date.now(); save(); }
        }
      }
      prevDead.set(c, now);
      if (now || c.hidden) continue;

      const range = 32 + c.k.size * 9;
      if (d > range) continue;
      dirV.subVectors(cp, p).normalize();
      const facing = dirV.dot(fwdV);
      if (facing < .3) continue;
      const score = (1 - d / range) * facing;
      if (score > bestScore) { bestScore = score; best = c; }
    }

    /* damage attribution */
    if (ME && lastHp !== null && ME.hp < lastHp - 1.2) {
      for (const c of NPC) {
        if (!c || c.dead || !c.mesh || !c.k || c.k.dmg <= 0) continue;
        if (c.mesh.position.distanceTo(p) < (scale + c.k.size) * 1.15 + 1) {
          discover(c.kind, c.mesh.position);
          const e = db.entries[c.kind];
          if (e) { e.hits = (e.hits || 0) + 1; e.last = Date.now(); save(); }
          break;
        }
      }
    }
    lastHp = ME ? ME.hp : null;

    if (contact && !known(contact)) discover(contact, p);

    if (!best) {
      focusProgress = Math.max(0, focusProgress - dt * 1.1);
      if (focusProgress <= 0) { focusKind = null; obs.classList.remove('on'); }
      else obsFill.style.width = (focusProgress * 100).toFixed(1) + '%';
      return;
    }

    if (focusKind !== best.kind) { focusKind = best.kind; focusProgress = 0; studyClock = 0; }
    const got = known(best.kind);
    focusProgress = Math.min(1, focusProgress + (got ? .42 + bestScore * .5 : .62 + bestScore * 1.25) * dt);
    obs.classList.add('on');
    obsFill.style.width = (focusProgress * 100).toFixed(1) + '%';
    obsName.textContent = got ? model(best.kind).name : 'UNIDENTIFIED CONTACT';
    obsHint.textContent = got ? 'Studying — hold view to add a study cycle.' : 'Hold the specimen in view to catalogue it.';
    obs.style.borderColor = got ? model(best.kind).colour : 'rgba(98,240,220,.22)';

    if (focusProgress >= 1) {
      if (!got) { discover(best.kind, best.mesh.position); focusProgress = 0; studyClock = 0; }
      else {
        studyClock += dt;
        if (studyClock > 2.4 && Date.now() > (studyCool[best.kind] || 0)) {
          const e = db.entries[best.kind];
          e.obs = (e.obs || 1) + 1; e.last = Date.now();
          const z = zoneAt(best.mesh.position);
          if (z && !e.zone) e.zone = z.name;
          studyCool[best.kind] = Date.now() + 9000;
          studyClock = 0; focusProgress = 0;
          save(); sfx('study');
          if (e.obs === 3) pushToast(best.kind, 'ANNOTATION UNLOCKED', 'RESEARCHER\'S NOTE ADDED TO THE RECORD', '#d8c58a');
          if (root.classList.contains('on')) renderAll();
        }
      }
    }
  }

  /* ── open / close ──────────────────────────────────────────────────── */
  let wasMenuOpen = false;
  function openJournal() {
    if (root.classList.contains('on') || !TOTAL) return;
    if (shown('editor')) { gSay('Close the Evolution Lab before opening the journal.'); return; }
    if (gMapOpen() || shown('map')) return;
    audioInit();
    if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
    wasMenuOpen = shown('start');
    sPaused(true);
    clearKeys();
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    const start = byId('start'); if (start) start.hidden = true;
    const howto = byId('howto-panel'); if (howto) howto.hidden = true;
    root.classList.add('on');
    document.body.classList.add('jrn-hide-launch');
    obs.classList.remove('on');
    bedTo(.16); sfx('open');
    if (!selected) selected = roster.find(known) || roster[0] || null;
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
    if (wasMenuOpen && !toWater) {
      const start = byId('start'); if (start) start.hidden = false;
      sPaused(true);
      return;
    }
    if (!callDive()) {
      const start = byId('start'); if (start) start.hidden = true;
      sPaused(false);
      try { renderer.domElement.requestPointerLock(); } catch (e) {}
    }
  }

  launch.onclick = () => openJournal();
  q('#jrn-close', root).onclick = () => closeJournal(false);
  q('#jrn-sound', root).onclick = () => { audioInit(); setSound(!db.settings.sound); sfx('ui'); };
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
      progress: { catalogued: foundCount(), total: TOTAL },
      species: roster.map(kind => {
        const m = model(kind), r = rec(kind), got = known(kind);
        return {
          specimen: m.no, id: kind, status: got ? 'catalogued' : 'unidentified',
          name: got ? m.name : null, binomial: got ? m.latin : null,
          appearance: { colour: m.colour, bodyLengthMetres: +num(m.length), girthMetres: +num(m.girth) },
          stats: { vitality: m.k.hp, cruiseSpeed: m.k.speed, biteDamage: m.k.dmg, dnaYield: m.k.dna, population: m.k.n },
          threat: m.threat.label,
          habitat: m.zones.map(z => ({ name: z.name, x: z.x, z: z.z, radius: z.r, surveyed: !!z.seen, seabedMetres: +num(FLOOR(z.x, z.z)) })),
          diet: { trophicClass: m.trophic, note: m.dietNote, prey: m.prey, predators: m.predators },
          behaviour: { note: m.temperNote, detectionRadius: m.detect, idleSpeedFactor: m.idle, shoals: m.schools, concealsInKelp: m.hides },
          anatomy: m.anatomy.map(a => ({ feature: a.label, count: a.count })),
          log: r ? {
            firstCatalogued: r.first ? new Date(r.first).toISOString() : null, region: r.zone || null,
            studyCycles: r.obs || 0, specimensTaken: r.eaten || 0, strikesSurvived: r.hits || 0, marked: !!r.star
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
    q('#jrn-undo-txt', root).textContent = 'All discovery records cleared.';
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
    save(true); renderAll(); sfx('discover');
  };

  /* capture phase so the game and map do not also consume these keys */
  addEventListener('keydown', e => {
    const open = root.classList.contains('on');
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (!open) {
      if (e.code === 'KeyJ' && !e.repeat && !typing && !shown('editor') && !gMapOpen() && !shown('map')) {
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
    if (['KeyM', 'KeyE', 'KeyF', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].indexOf(e.code) >= 0) {
      e.preventDefault(); e.stopPropagation();
    }
  }, true);

  /* registered after game.js's handler: keeps the menu from covering us */
  document.addEventListener('pointerlockchange', () => {
    if (!root.classList.contains('on')) return;
    const start = byId('start'); if (start) start.hidden = true;
    sPaused(true);
  });
  addEventListener('blur', () => { if (root.classList.contains('on')) bedTo(0); });
  addEventListener('focus', () => { if (root.classList.contains('on')) bedTo(.16); });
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
  renderProgress();
  renderList();
  renderBlank();
  requestAnimationFrame(loop);
})();
