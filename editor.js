// The creature lab. id: [name, DNA cost, stage needed, effect]
const CATALOG = {
  eye: ['Eye', 5, 0, 'see further'], jaw: ['Jaw', 10, 0, 'bite harder'],
  fin: ['Fin', 8, 0, 'turn sharper'], tail: ['Tail', 12, 0, 'swim faster'],
  spike: ['Spike', 15, 1, 'hurt attackers'], armour: ['Armour', 18, 1, 'take less damage'],
  tentacle: ['Tentacle', 18, 1, 'longer reach'], lure: ['Glow lure', 25, 1, 'prey come to you'],
  toxin: ['Toxin sac', 30, 1, 'poison bite'], zap: ['Electric organ', 40, 1, 'F to zap']
};
const SWATCHES = [0x4df0b5, 0xff6f91, 0xffb13d, 0x8d83ef, 0x4aa8ff, 0xd9f24a];
const design = { len: 1, girth: 1, colour: SWATCHES[0], parts: [
  { id: 'eye', u: [.5, .45, .74] }, { id: 'fin', u: [.995, -.1, 0] }, { id: 'tail', u: [0, 0, -1] }] };

function statsOf(d, stage) {
  const n = id => d.parts.filter(p => p.id === id).length;
  return {
    speed: Math.max(4, 8 + n('tail') * 2.5 + (d.len - 1) * 4 - (d.girth - 1) * 4 - n('armour') * .3),
    turn: Math.max(.5, 1 + n('fin') * .15 - (d.len - 1) * .5),
    hp: Math.round(60 + stage * 40 + n('armour') * 18 + (d.girth - 1) * 60 + (d.len - 1) * 30),
    guard: Math.min(.5, n('armour') * .07),
    bite: 6 + stage * 5 + n('jaw') * 7,
    fog: Math.max(.006, .012 - n('eye') * .0015),
    thorns: n('spike') * 4, reach: n('tentacle') * .35, lure: n('lure'), tox: n('toxin') * 5, zap: n('zap')
  };
}

const lab = new THREE.Scene();
lab.background = new THREE.Color(0x06222e);
const labLight = new THREE.DirectionalLight(0xffffff, .9);
labLight.position.set(3, 5, 4);
lab.add(labLight, new THREE.HemisphereLight(0xbdf6ff, 0x2a1c44, 1));
const orbit = { yaw: .9, pitch: .3 };
const slots = () => [6, 12, 20][me.stage];
let preview, tool = 'eye', drag, hpShare = 1;

function refresh() {
  if (preview) lab.remove(preview);
  lab.add(preview = buildCreature(design));
  const s = statsOf(design, me.stage);
  $('labinfo').innerHTML = `<p><b>${me.dna} DNA</b>, ${design.parts.length} of ${slots()} part slots<br>Speed ${s.speed.toFixed(1)}, turn ${s.turn.toFixed(2)}, health ${s.hp}<br>Bite ${s.bite}, guard ${Math.round(s.guard * 100)}%, spikes ${s.thorns}, poison ${s.tox}</p>`;
  for (const b of $('lab').querySelectorAll('[data-id]')) {
    b.classList.toggle('on', b.dataset.id === tool);
    b.disabled = me.stage < (CATALOG[b.dataset.id]?.[2] || 0);
  }
}
function openLab() {
  hpShare = me.hp / maxHp();
  document.body.classList.add('editing');
  $('lab').innerHTML = `<div id="labinfo"></div>
    <label>Length<input type="range" data-shape="len" min="0.7" max="1.8" step="0.05" value="${design.len}"></label>
    <label>Girth<input type="range" data-shape="girth" min="0.7" max="1.6" step="0.05" value="${design.girth}"></label>
    <div>${SWATCHES.map(c => `<button class="swatch" aria-label="Colour" data-colour="${c}" style="background:#${c.toString(16).padStart(6, '0')}"></button>`).join('')}</div>
    ${Object.entries(CATALOG).map(([id, [name, cost, stage, effect]]) => `<button data-id="${id}">${name}, ${cost}<small>${stage > me.stage ? 'Needs ' + STAGES[stage][0] : effect}</small></button>`).join('')}
    <button data-id="cut">Remove<small>full refund</small></button>`;
  refresh();
}
function closeLab() {
  if (!document.body.classList.contains('editing')) return;
  document.body.classList.remove('editing');
  camera.clearViewOffset();
  rebuild();
  me.hp = hpShare * maxHp();
}
function labRender(t) {
  const far = 4 + 3 * Math.max(design.len, design.girth), flat = Math.cos(orbit.pitch);
  camera.setViewOffset(innerWidth, innerHeight, 170, 0, innerWidth, innerHeight);
  camera.position.set(Math.sin(orbit.yaw) * flat, Math.sin(orbit.pitch), Math.cos(orbit.yaw) * flat).multiplyScalar(far);
  camera.lookAt(0, 0, 0);
  wiggle(preview, t * 3);
  renderer.render(lab, camera);
}
function place3d(e) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  if (tool === 'cut') {
    const hit = ray.intersectObject(preview, true)[0];
    if (!hit) return;
    if (hit.object.userData.index === undefined) return;
    me.dna += design.parts.splice(hit.object.userData.index, 1)[0].paid || 0;
  } else {
    const hit = ray.intersectObject(preview.userData.body)[0];
    if (!hit) return;
    const [, cost, stage] = CATALOG[tool];
    if (me.stage < stage) return;
    if (me.dna < cost) return say('Not enough DNA. Go and eat something.');
    if (design.parts.length >= slots()) return say('No free slots. Evolve or remove a part.');
    const r = radii(design), u = new THREE.Vector3(hit.point.x / r[0], hit.point.y / r[1], hit.point.z / r[2]).normalize();
    if (Math.abs(u.x) < .15) u.setX(0).normalize();
    design.parts.push({ id: tool, u: u.toArray(), paid: cost });
    me.dna -= cost;
  }
  refresh();
}

const labBox = document.getElementById('lab');
labBox.oninput = e => { design[e.target.dataset.shape] = +e.target.value; refresh(); };
labBox.onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.colour) design.colour = +b.dataset.colour;
  else tool = b.dataset.id;
  refresh();
};
addEventListener('pointerdown', e => {
  if (e.button === 0 && e.target.tagName === 'CANVAS' && document.body.classList.contains('editing')) drag = { moved: 0 };
});
addEventListener('pointermove', e => {
  if (!drag) return;
  drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
  orbit.yaw -= e.movementX * .01;
  orbit.pitch = Math.max(-1.4, Math.min(1.4, orbit.pitch + e.movementY * .01));
});
addEventListener('pointerup', e => { if (drag && drag.moved < 6) place3d(e); drag = null; });
