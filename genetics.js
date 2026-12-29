// Heredity: two alleles per trait, the higher dominance shows. Loads after game.js.
(() => {
// allele: [name, value, dominance, rarity 0 common to 3 exceptional]
const LOCI = {
  colour: [['native',0,2,0],['coral',0xff6f91,3,0],['sand',0xffd166,1,0],['violet',0x8d83ef,1,1],['albino',0xf4f1ea,0,2],['royal gold',0xffd700,0,3]],
  pattern: [['plain','none',2,0],['spots','spots',3,0],['stripes','stripes',1,0],['bands','bands',3,1],['rings','rings',0,2],['aurora','gradient',0,3]],
  finish: [['smooth','smooth',2,0],['scales','scales',3,0],['speckled','speckles',1,1],['pearl','pearlescent',0,2],['glass','translucent',0,3]],
  length: [['average',1,2,0],['short',.85,1,0],['long',1.25,3,1],['serpent',1.7,0,3]],
  girth: [['average',1,2,0],['slim',.85,1,0],['stout',1.2,3,1],['colossal',1.55,0,3]],
  crest: [['no crest',null,3,0],['dorsal','dorsal',2,0],['whiskers','whisker',1,1],['horn','horn',4,1],['frill','frill',0,2],['lure','lure',0,3]],
  tail: [['paddle tail','tail',2,0],['fan tail','fan',3,1],['eel tail','eelTail',0,2]],
  eyes: [['two eyes',0,2,0],['four eyes',1,0,2]]
};
const TIERS = ['common','uncommon','rare','exceptional'], KEY = 'biomorph.genetics.v1';
const pick = a => a[Math.floor(Math.random() * a.length)];
const allele = (l, name) => LOCI[l].find(a => a[0] === name) || LOCI[l][0];
const show = (g, l) => g[l].map(n => allele(l, n)).sort((a, b) => b[2] - a[2])[0];
const look = g => Object.keys(LOCI).map(l => show(g, l)[0]).join(', ');

function founder(deep) {
  const g = {};
  for (const l in LOCI) g[l] = [0, 1].map(() => {
    const roll = Math.random(), tier = roll < (deep ? .02 : .002) ? 2 : roll < (deep ? .1 : .03) ? 1 : 0;
    const pool = LOCI[l].filter(a => a[3] === tier);
    return tier && pool.length ? pick(pool)[0] : Math.random() < .15 ? pick(LOCI[l].filter(a => !a[3]))[0] : LOCI[l][0][0];
  });
  return g;
}
function mutate(g, l) {
  const roll = Math.random(), tier = roll < .72 ? 1 : roll < .97 ? 2 : 3;
  const pool = LOCI[l].filter(a => a[3] === tier && !g[l].includes(a[0]));
  if (!pool.length) return null;
  const a = pick(pool);
  g[l][Math.floor(Math.random() * 2)] = a[0];
  return `${a[0]} (${TIERS[tier]})`;
}
const trim = (r, d) => ({ name: r.name, gen: r.gen, look: look(r.genes || r.g), g: r.genes || r.g, parents: d > 0 ? (r.parents || []).map(p => trim(p, d - 1)) : [] });
let store = { next: 1, bank: [], wild: [] };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.bank && s.wild) store = s; } catch (e) {}
const record = (kind, genes, gen = 1, parents = [], mutations = []) => ({ id: store.next, name: `${kind} #${store.next++}`, kind, gen, genes, parents, mutations });
function cross(a, b, kind) {
  const genes = {}, mutations = [];
  for (const l in LOCI) {
    genes[l] = [pick(a.genes[l]), pick(b.genes[l])];
    if (Math.random() < .025) { const m = mutate(genes, l); if (m) mutations.push(m); }
  }
  return record(kind, genes, Math.max(a.gen, b.gen) + 1, [trim(a, 2), trim(b, 2)], mutations);
}
// Clutch members must look different from both parents.
function child(a, b) {
  let c;
  for (let i = 0; i < 12; i++) {
    c = cross(a, b, 'hatchling');
    if (look(c.genes) !== look(a.genes) && look(c.genes) !== look(b.genes)) return c;
  }
  const m = mutate(c.genes, 'crest') || mutate(c.genes, 'pattern');
  if (m) c.mutations.push(m);
  return c;
}

function express(c) {
  if (c.kind === 'boss') return;
  const base = KINDS[c.kind], g = c.dna.genes, v = l => show(g, l)[1], parts = [];
  const add = (id, ...u) => parts.push({ id, u: new THREE.Vector3(...u).normalize().toArray() });
  add('eye', .5, .45, .74); add('fin', 1, -.1, 0); add(v('tail'), 0, 0, -1);
  if (v('eyes')) add('eye', .3, .75, .55);
  if (v('crest')) add(v('crest'), 0, 1, .1);
  const n = base.parts || {};
  for (const [id, count] of [['jaw', n.jaws], ['armour', n.armour], ['spike', n.spikes]])
    SPOTS[id].slice(0, count || 0).forEach(u => add(id, ...u));
  const old = c.mesh;
  c.mesh = buildCreature({ len: v('length'), girth: v('girth'), colour: v('colour') || base.color, accent: 0xfff3d6, pattern: v('pattern'), finish: v('finish'), parts });
  c.mesh.position.copy(old.position); c.mesh.quaternion.copy(old.quaternion);
  c.mesh.scale.setScalar(base.size); c.mesh.visible = old.visible;
  old.traverse(o => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  scene.remove(old); scene.add(c.mesh);
  c.k = { ...base, speed: base.speed * (1 + (v('length') - 1) * .2 - (v('girth') - 1) * .25), hp: Math.round(base.hp * v('girth')) };
}
function save() {
  store.wild = npcs.map(c => c.dna);
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
}
// Every creature already in the sea gets a genome (saved ones come back).
npcs.forEach((c, i) => {
  const saved = store.wild[i];
  c.dna = saved && saved.kind === c.kind ? saved : record(c.kind, founder(['trench', 'vents', 'ruins', 'giant'].includes(c.home.name && Object.keys(ZONES).find(k => ZONES[k] === c.home))));
  express(c);
  if (!c.dead) c.hp = c.k.hp;
});
save();

// Replaces plain respawning: the dead are replaced by children of two survivors.
let clock = 0;
breed = dt => {
  if ((clock += dt) < 6) return;
  clock = 0;
  let born = false;
  for (const kind in HOMES) {
    if (kind === 'boss') continue;
    const all = npcs.filter(c => c.kind === kind), alive = all.filter(c => !c.dead);
    all.filter(c => c.dead).slice(0, alive.length < all.length / 2 ? 4 : 1).forEach(c => {
      if (alive.length > 1) {
        const a = pick(alive), b = pick(alive.filter(o => o !== a));
        c.dna = cross(a.dna, b.dna, kind);
      } else c.dna = record(kind, founder(false));
      express(c); spawn(c); born = true;
    });
  }
  if (born) save();
};

// ---------- Player breeding ----------
const you = () => {
  if (!store.you) {
    const near = (l, val) => LOCI[l].reduce((best, a) => Math.abs(a[1] - val) < Math.abs(best[1] - val) ? a : best)[0];
    const genes = {};
    for (const l in LOCI) genes[l] = [LOCI[l][0][0], LOCI[l][0][0]];
    genes.length = [near('length', design.len), near('length', design.len)];
    genes.girth = [near('girth', design.girth), near('girth', design.girth)];
    for (const l of ['pattern', 'finish']) { const a = LOCI[l].find(x => x[1] === design[l]); if (a) genes[l] = [a[0], a[0]]; }
    store.you = { id: 0, name: 'You', gen: 1, genes, parents: [], mutations: [] };
  }
  return store.you;
};
function adopt(r) {
  const v = l => show(r.genes, l)[1], free = id => !window.BIOMORPH_UNLOCKS || window.BIOMORPH_UNLOCKS(id) !== false;
  Object.assign(design, { len: v('length'), girth: v('girth'), pattern: v('pattern'), finish: v('finish') });
  if (v('colour')) design.colour = v('colour');
  design.parts = design.parts.filter(p => !p.gene);
  if (free(v('tail'))) design.parts.forEach(p => { if (['tail', 'fan', 'eelTail'].includes(p.id)) p.id = v('tail'); });
  const inherit = (id, u) => { if (id && free(id) && design.parts.length < slots()) design.parts.push({ id, u, gene: true, paid: 0 }); };
  inherit(v('crest'), [0, .995, .1]);
  if (v('eyes')) inherit('eye', [.3, .76, .58]);
  store.you = { ...r, name: 'You' };
  rebuild(); save(); say(`You now carry generation ${r.gen} genes.`);
}

const box = document.createElement('div');
box.id = 'gen'; box.hidden = true;
document.body.append(box);
const css = document.createElement('style');
css.textContent = `#gen{position:fixed;inset:0;z-index:30;overflow:auto;padding:20px max(20px,calc(50% - 560px));background:radial-gradient(circle at 50% 0,#0d4356,#03131c 70%);color:#eafff8}
#gen[hidden]{display:none}#gen header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}#gen h2,#gen h3{margin:6px 0}
#gen button{font:inherit;font-size:13px;padding:6px 12px;margin:3px 3px 0 0;border:1px solid #5ce8d066;border-radius:20px;background:#ffffff0d;color:inherit;cursor:pointer}
#gen button.go{background:#b8ff5c;border-color:#b8ff5c;color:#06222c;font-weight:700}#gen button.on{background:#5ce8d0;color:#06222c}#gen button:disabled{opacity:.4;cursor:default}
#gen .dna{padding:6px 14px;border-radius:20px;background:#b8ff5c22;color:#b8ff5c;font-weight:700}
#gen .pair{display:grid;grid-template-columns:1fr minmax(220px,1.1fr) 1fr;gap:12px;margin:12px 0}#gen .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
#gen article,#gen .odds{background:#ffffff0a;border:1px solid #5ce8d033;border-radius:16px;padding:10px}#gen article.r2{border-color:#c58cff;box-shadow:0 0 18px #c58cff44}#gen article.r3{border-color:#ffd24a;box-shadow:0 0 22px #ffd24a66}
#gen img{display:block;width:100%;aspect-ratio:8/5;object-fit:contain;border-radius:10px;background:radial-gradient(circle,#15607a,#06202c)}
#gen .chip{display:inline-block;font-size:12px;padding:2px 8px;margin:2px;border-radius:10px;background:#ffffff14}#gen .t1{background:#3fbf7f55}#gen .t2{background:#8d5cff77}#gen .t3{background:#ffd24a;color:#231a00;font-weight:700}
#gen small{opacity:.65;display:block}#gen ul{list-style:none;border-left:2px solid #5ce8d055;padding-left:14px;margin:4px 0}
@media(max-width:700px){#gen .pair{grid-template-columns:1fr}}`;
document.head.append(css);

// Portraits are drawn once per genome on a small renderer of their own.
let studio, stage, eye;
const shots = new Map();
function portrait(r) {
  const base = (KINDS[r.kind] && KINDS[r.kind].color) || design.colour, id = base + JSON.stringify(r.genes);
  if (shots.has(id)) return shots.get(id);
  if (!studio) {
    studio = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    studio.setSize(320, 200);
    stage = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, .9);
    sun.position.set(3, 5, 4);
    stage.add(sun, new THREE.HemisphereLight(0xcffaff, 0x2a1c44, 1));
    eye = new THREE.PerspectiveCamera(35, 1.6, .1, 100);
  }
  const v = l => show(r.genes, l)[1], parts = [];
  const add = (pid, ...u) => parts.push({ id: pid, u: new THREE.Vector3(...u).normalize().toArray() });
  add('eye', .5, .45, .74); add('fin', 1, -.1, 0); add(v('tail'), 0, 0, -1);
  if (v('eyes')) add('eye', .3, .75, .55);
  if (v('crest')) add(v('crest'), 0, 1, .1);
  const m = buildCreature({ len: v('length'), girth: v('girth'), colour: v('colour') || base, accent: 0xfff3d6, pattern: v('pattern'), finish: v('finish'), parts });
  stage.add(m);
  const ball = new THREE.Box3().setFromObject(m).getBoundingSphere(new THREE.Sphere());
  eye.position.set(.85, .4, .35).normalize().multiplyScalar(ball.radius * 2.6).add(ball.center);
  eye.lookAt(ball.center);
  studio.render(stage, eye);
  const url = studio.domElement.toDataURL();
  stage.remove(m);
  m.traverse(o => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  shots.set(id, url);
  return url;
}

let clutch = [], was = true, pair = [0, 0], family = null, note = '';
const all = () => [you(), ...store.bank];
const rarest = r => Math.max(...Object.keys(LOCI).map(l => show(r.genes, l)[3]));
const chips = r => Object.keys(LOCI).map(l => { const a = show(r.genes, l); return `<span class="chip t${a[3]}" title="${TIERS[a[3]]} ${l}">${a[0] === 'average' ? 'average ' + l : a[0]}</span>`; }).join('');
const carries = r => Object.keys(LOCI).map(l => r.genes[l].find(n => n !== show(r.genes, l)[0])).filter(Boolean);
const card = (r, buttons = '') => `<article class="r${rarest(r)}"><img alt="${r.name}" src="${portrait(r)}"><b>${r.name}</b> · generation ${r.gen}<div>${chips(r)}</div>${carries(r).length ? `<small>Hidden genes: ${carries(r).join(', ')}</small>` : ''}${r.mutations.length ? `<small>✦ Mutation: ${r.mutations.join(', ')}</small>` : ''}${buttons}</article>`;
// Exact Mendelian chances for each trait, before mutations.
function odds(a, b) {
  return Object.keys(LOCI).map(l => {
    const tally = {};
    for (const x of a.genes[l]) for (const y of b.genes[l]) { const n = show({ [l]: [x, y] }, l)[0]; tally[n] = (tally[n] || 0) + 25; }
    return `<div><small>${l}</small>${Object.entries(tally).map(([n, p]) => `<span class="chip t${allele(l, n)[3]}">${n} ${p}%</span>`).join('')}</div>`;
  }).join('');
}
const tree = r => `<li><b>${r.name}</b> · gen ${r.gen}<small>${r.look || look(r.genes)}</small>${(r.parents || []).length ? `<ul>${r.parents.map(tree).join('')}</ul>` : ''}</li>`;
function draw() {
  const list = all(), [a, b] = pair.map(n => list[n]), ready = a !== b && me.dna >= 25;
  const scroll = box.scrollTop;
  box.innerHTML = `<header><h2>🧬 Genetics Lab</h2><span><span class="dna">${me.dna} DNA</span> <button data-a="close">Close (G)</button></span></header>
    <div class="pair">${card(a, '<small>Parent A</small>')}
      <div class="odds"><h3>Offspring odds</h3>${a === b ? '<p>Pick two different parents from the gene bank. Press V beside a creature to sample more.</p>' : odds(a, b)}
        <button class="go" data-a="breed"${ready ? '' : ' disabled'}>Breed 3 offspring · 25 DNA</button><small>${note || (me.dna < 25 ? 'Not enough DNA yet.' : '')}</small></div>
      ${card(b, '<small>Parent B</small>')}</div>
    ${clutch.length ? `<h3>New clutch</h3><div class="grid">${clutch.map((r, i) => card(r, `<button class="go" data-a="adopt" data-i="${i}">Become this</button><button data-a="keep" data-i="${i}">Keep</button>`)).join('')}</div>` : ''}
    ${family !== null ? `<h3>Family tree <button data-a="hide">Hide</button></h3><ul>${tree(list[family])}</ul>` : ''}
    <h3>Gene bank (${list.length})</h3><div class="grid">${list.map((r, i) => card(r, [0, 1].map(n => `<button data-a="p${n}" data-i="${i}" class="${pair[n] === i ? 'on' : ''}">Parent ${'AB'[n]}</button>`).join('') + `<button data-a="tree" data-i="${i}">Family tree</button>`)).join('')}</div>`;
  box.scrollTop = scroll;
}
function toggle() {
  if (box.hidden && (!$('editor').hidden || mapOpen)) return;
  box.hidden = !box.hidden;
  mapOpen = !box.hidden; // stops the pause menu covering the lab
  if (!box.hidden) {
    was = paused; paused = true; document.exitPointerLock(); note = '';
    if (pair[0] === pair[1] && store.bank.length) pair = [0, store.bank.length];
    draw();
  } else { paused = was; if (!paused) lock(); }
}
box.onclick = e => {
  const hit = e.target.closest('[data-a]');
  if (!hit) return;
  const { a, i } = hit.dataset;
  note = '';
  if (a === 'close') return toggle();
  if (a === 'breed') {
    const [x, y] = pair.map(n => all()[n]);
    if (x === y || me.dna < 25) return;
    me.dna -= 25;
    clutch = [0, 1, 2].map(() => child(x, y)); save();
  } else if (a === 'adopt') { adopt(clutch[i]); note = 'You now carry those genes.'; }
  else if (a === 'keep') { store.bank.push(clutch.splice(i, 1)[0]); save(); note = 'Added to your gene bank.'; }
  else if (a === 'p0' || a === 'p1') { pair[+a[1]] = +i; box.scrollTop = 0; }
  else if (a === 'tree') family = +i;
  else if (a === 'hide') family = null;
  draw();
};
addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (e.code === 'KeyG' && !e.repeat) toggle();
  else if (!box.hidden) { if (e.code === 'Escape') toggle(); e.stopImmediatePropagation(); }
  else if (e.code === 'KeyV' && !paused) {
    const near = npcs.filter(c => !c.dead && c !== boss).sort((a, b) => a.mesh.position.distanceTo(body.position) - b.mesh.position.distanceTo(body.position))[0];
    if (!near || near.mesh.position.distanceTo(body.position) > 15) return say('Nothing close enough to sample.');
    if (store.bank.some(r => r.id === near.dna.id)) return say('Already sampled.');
    store.bank.push(near.dna); save(); say(`Sampled ${near.dna.name}. Press G to breed.`);
  }
}, true);
window.BIOMORPH_GENETICS = { cross, child, look, founder, adopt, save, store: () => store };
})();
