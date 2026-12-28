// World regions, wildlife behaviour and the map. Loaded before game.js.
const zone = (name, x, z, r, colour) => ({ name, x, z, r, colour, seen: false });
const ZONES = {
  reef: zone('The Reef', -27, 17, 60, '#ff7c91'), kelp: zone('Kelp Forest', -95, 0, 55, '#49c78b'),
  trench: zone('The Trench', 67, 20, 40, '#5570d8'), lair: zone("Terror's Lair", 90, -90, 40, '#ff3b66'),
  ruins: zone('Sunken Ruins', -190, -190, 60, '#d8c58a'), vents: zone('Vent Field', 200, -190, 55, '#ff8a3d'),
  east: zone('Eastern Gardens', 170, 180, 60, '#c58cff'), giant: zone('Giant Kelp', -220, 140, 70, '#9ddc4a')
};
ZONES.reef.seen = true;
const HOMES = { nibbler: ['reef', 'east', 'kelp'], snapper: ['reef', 'east', 'ruins'], grazer: ['kelp', 'giant'], lurker: ['kelp', 'giant', 'ruins'], deep: ['trench', 'vents'], boss: ['lair'] };
const NEW_KINDS = {
  grazer: { color: 0x8be36b, size: .55, hp: 18, speed: 6, dmg: 0, dna: 12, n: 40 },
  lurker: { color: 0x3f7a4a, size: 1.5, hp: 70, speed: 12, dmg: 13, dna: 45, n: 8, parts: { jaws: 3, spikes: 1 } },
  deep: { color: 0x3152a8, size: 2.1, hp: 130, speed: 8.5, dmg: 16, dna: 70, n: 8, parts: { jaws: 2, armour: 2, tail: 2 } }
};
const grid = new Map(), cell = (x, z) => Math.floor(x / 20) + ',' + Math.floor(z / 20);
function addObstacle(pos, r) {
  const o = { p: pos.clone(), r };
  const keys = new Set();
  for (const dx of [-r - 3, 0, r + 3]) for (const dz of [-r - 3, 0, r + 3]) keys.add(cell(pos.x + dx, pos.z + dz));
  for (const k of keys) (grid.get(k) || grid.set(k, []).get(k)).push(o);
}
const away = new THREE.Vector3();
function bump(pos, size) {
  for (const o of grid.get(cell(pos.x, pos.z)) || []) {
    const gap = o.r + size, d = pos.distanceTo(o.p);
    if (d < gap) pos.add(away.subVectors(pos, o.p).setLength(gap - d));
  }
}
function buildRegions() {
  addInstancedRocks(380, 1, 5);
  addInstancedRocks(60, 4, 9, { x: -60, z: 220, radius: 60 });
  addCoralGarden(170, 180, 45, 24);
  for (let i = 0; i < 70; i++) addKelpPlant(-220 + rand(-60, 60), 140 + rand(-60, 60), rand(1.4, 2.4));
  const put = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, floorY(x, z) + y, z); scene.add(o); return o; };
  const stone = mat(0x9aa58f), pillar = new THREE.CylinderGeometry(2, 2.4, 1, 8), slab = new THREE.BoxGeometry(14, 2, 5);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, h = rand(6, 20), x = -190 + Math.cos(a) * 30, z = -190 + Math.sin(a) * 30;
    put(pillar, stone, x, h / 2, z).scale.y = h;
    addObstacle(new THREE.Vector3(x, floorY(x, z) + 4, z), 3);
    if (i % 4 === 0) put(slab, stone, x, h + 1, z).rotation.y = -a;
  }
  const cone = new THREE.ConeGeometry(4, 11, 7), ember = new THREE.MeshBasicMaterial({ color: 0xff7a2f }), ball = new THREE.SphereGeometry(1.1, 8, 6);
  for (let i = 0; i < 14; i++) {
    const x = 200 + rand(-45, 45), z = -190 + rand(-45, 45);
    put(cone, darkRockMat, x, 5, z); put(ball, ember, x, 11, z);
    addObstacle(new THREE.Vector3(x, floorY(x, z) + 4, z), 4);
  }
  addObstacle(new THREE.Vector3(78, floorY(78, -82) + 3, -82), 8);
}
function homePlace(c) {
  const list = HOMES[c.kind], h = ZONES[list[Math.floor(Math.random() * list.length)]];
  c.home = h;
  for (let i = 0; i < 10; i++) {
    const x = h.x + rand(-h.r, h.r) * .8, z = h.z + rand(-h.r, h.r) * .8;
    c.mesh.position.set(x, floorY(x, z) + rand(3, 12), z);
    if (c.mesh.position.distanceTo(body.position) > 45) break;
  }
  c.hunger = rand(0, 10); c.think = rand(0, 1); c.snack = null;
}
let breedClock = 0;
function breed(dt) {
  if ((breedClock += dt) < 6) return;
  breedClock = 0;
  for (const kind in HOMES) {
    if (kind === 'boss') continue;
    const all = npcs.filter(c => c.kind === kind), dead = all.filter(c => c.dead);
    dead.slice(0, dead.length > all.length / 2 ? 4 : 1).forEach(spawn);
  }
}
const heading = new THREE.Vector3(), mid = new THREE.Vector3();
function ecoStep(dt, t, p, s) {
  breed(dt);
  bump(p, s);
  for (const z of Object.values(ZONES)) if (!z.seen && Math.hypot(p.x - z.x, p.z - z.z) < z.r) { z.seen = true; say(`Discovered ${z.name}. Press M for the map.`); }
  for (const c of npcs) {
    if (c.dead) continue;
    const m = c.mesh, k = c.k, pos = m.position, d = pos.distanceTo(p), hunter = k.dmg > 0;
    c.hunger -= dt; c.cd -= dt; c.think -= dt;
    let goal = null, flee = false, threat = null, prey = null, nearT = 14, nearP = 24, kin = 0;
    mid.set(0, 0, 0);
    for (const o of npcs) {
      if (o === c || o.dead) continue;
      const q = pos.distanceTo(o.mesh.position);
      if (q > 24) continue;
      if (o.k.dmg && o.k.size > k.size * 1.3 && q < nearT) { threat = o; nearT = q; }
      if (hunter && c.hunger <= 0 && o.k.size < k.size * .75 && !o.hidden && q < nearP) { prey = o; nearP = q; }
      if (c.kind === 'nibbler' && o.kind === c.kind && q < 9) { mid.add(o.mesh.position); kin++; }
    }
    c.hidden = false;
    if (threat) { goal = threat.mesh.position; flee = true; }
    else if (hunter && d < (c === boss ? 35 : c.kind === 'lurker' ? 14 : 22)) goal = p;
    else if (prey) {
      goal = prey.mesh.position;
      if (nearP < (k.size + prey.k.size) * 1.1) { kill(prey); c.hunger = 14; }
    } else if (!hunter && d < 10 && !stats.lure) { goal = p; flee = true; }
    else if (!hunter && d < stats.lure * 14) goal = p;
    else if (!hunter) {
      if (c.think <= 0) { c.think = 1; c.snack = food.find(f => f.position.distanceTo(pos) < 12) || null; }
      if (c.snack) {
        goal = c.snack.position;
        if (pos.distanceTo(goal) < k.size + .6) { place(c.snack); c.snack.userData.baseY = c.snack.position.y; c.snack = null; goal = null; }
      }
    }
    if (flee && c.kind === 'grazer') {
      const weed = kelpPlants.find(w => Math.hypot(w.position.x - pos.x, w.position.z - pos.z) < 18);
      if (weed) {
        c.hidden = Math.hypot(weed.position.x - pos.x, weed.position.z - pos.z) < 3;
        goal = heading.copy(weed.position).setY(weed.position.y + 4).clone(); flee = false;
      }
    }
    if (!goal && Math.hypot(pos.x - c.home.x, pos.z - c.home.z) > c.home.r) goal = mid.clone().set(c.home.x, pos.y, c.home.z);
    else if (!goal && kin) goal = mid.divideScalar(kin);
    if (goal) c.dir.lerp(heading.subVectors(goal, pos).normalize().multiplyScalar(flee ? -1 : 1), Math.min(1, 3 * dt)).normalize();
    else { c.dir.x += rand(-1, 1) * dt; c.dir.z += rand(-1, 1) * dt; c.dir.y *= .98; c.dir.normalize(); }
    const idle = c.kind === 'lurker' ? .05 : .35;
    pos.addScaledVector(c.dir, k.speed * (c.hidden ? .1 : goal ? 1 : idle) * dt);
    bump(pos, k.size);
    if (Math.abs(pos.x) > R) c.dir.x = -Math.sign(pos.x);
    if (Math.abs(pos.z) > R) c.dir.z = -Math.sign(pos.z);
    const low = floorY(pos.x, pos.z) + k.size + .5;
    if (pos.y < low) { pos.y = low; c.dir.y = Math.abs(c.dir.y); }
    if (pos.y > 40) c.dir.y = -Math.abs(c.dir.y);
    m.lookAt(heading.copy(pos).add(c.dir));
    wiggle(m, t * 8 + k.size);
    m.visible = d < 115;
    if (c.toxT > 0) { c.toxT -= dt; hurt(c, c.tox * dt); }
    if (!c.dead && d < (s + k.size) * 1.1 + stats.reach * s) {
      if (me.bite <= 0) { me.bite = .5; if (stats.tox) { c.tox = stats.tox; c.toxT = 4; } hurt(c, stats.bite); }
      if (hunter && c.cd <= 0 && !c.dead && d < (s + k.size) * 1.1) {
        c.cd = 1.2;
        me.hp -= k.dmg * (1 - stats.guard);
        if (stats.thorns) hurt(c, stats.thorns);
      }
    }
  }
}
let mapOpen = false, wasPaused = true, mapTimer;
function initMap() {
  const box = document.createElement('div'), view = document.createElement('canvas'), land = document.createElement('canvas');
  box.id = 'map'; box.hidden = true;
  box.innerHTML = '<p>Click a discovered region to fast travel. M or Esc closes.</p>';
  box.append(view);
  document.body.append(box);
  const open = document.createElement('button');
  open.textContent = 'World map (M)'; open.className = 'secondary-button';
  $('start').append(open);
  land.width = land.height = 200;
  const g = land.getContext('2d');
  for (let i = 0; i < 200; i++) for (let j = 0; j < 200; j++) {
    const h = floorY(i * R / 100 - R, j * R / 100 - R);
    g.fillStyle = `hsl(192 55% ${Math.max(8, Math.min(48, (h + 34) * 1.5))}%)`;
    g.fillRect(i, j, 1, 1);
  }
  const px = v => (v + R) / (2 * R) * view.width;
  const draw = () => {
    const c = view.getContext('2d'), dot = (x, z, r, colour) => { c.fillStyle = colour; c.beginPath(); c.arc(px(x), px(z), r, 0, 7); c.fill(); };
    c.drawImage(land, 0, 0, view.width, view.height);
    for (const n of npcs) if (!n.dead && n !== boss) dot(n.mesh.position.x, n.mesh.position.z, n.k.dmg ? 3 : 2, n.k.dmg ? '#ff6a5a' : '#ffe58b');
    c.font = '600 13px system-ui'; c.textAlign = 'center';
    for (const z of Object.values(ZONES)) {
      c.strokeStyle = z.colour; c.lineWidth = 2; c.beginPath(); c.arc(px(z.x), px(z.z), px(z.r - R), 0, 7); c.stroke();
      c.fillStyle = '#fff'; c.fillText(z.seen ? z.name : '???', px(z.x), px(z.z));
    }
    if (!boss.dead) dot(boss.mesh.position.x, boss.mesh.position.z, 7, '#ff1f5a');
    c.save(); c.translate(px(body.position.x), px(body.position.z)); c.rotate(-me.yaw);
    c.fillStyle = '#4df0b5'; c.beginPath(); c.moveTo(0, 11); c.lineTo(7, -7); c.lineTo(-7, -7); c.fill(); c.restore();
  };
  const toggle = () => {
    if (!$('editor').hidden) return;
    mapOpen = !mapOpen; box.hidden = !mapOpen;
    if (mapOpen) {
      wasPaused = paused; paused = true; document.exitPointerLock();
      view.width = view.height = Math.min(innerWidth - 32, innerHeight - 90);
      draw(); mapTimer = setInterval(draw, 200);
    } else {
      clearInterval(mapTimer); paused = wasPaused;
      if (!paused) lock();
    }
  };
  open.onclick = toggle;
  addEventListener('keydown', e => { if (!e.repeat && (e.code === 'KeyM' || (e.code === 'Escape' && mapOpen))) toggle(); });
  view.onclick = e => {
    const r = view.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 * R - R, z = (e.clientY - r.top) / r.height * 2 * R - R;
    const to = Object.values(ZONES).find(q => q.seen && Math.hypot(x - q.x, z - q.z) < q.r);
    if (!to) return;
    body.position.set(to.x, floorY(to.x, to.z) + 14, to.z);
    toggle();
  };
}
