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
css.textContent = '#gen{position:fixed;inset:0;z-index:30;overflow:auto;padding:24px;background:#03131cf5;color:#eafff8}#gen[hidden]{display:none}#gen button,#gen select{font:inherit;margin:4px;padding:6px 10px}#gen section{border:1px solid #5ce8d066;border-radius:12px;padding:12px;margin:8px 0}';
document.head.append(css);
let clutch = [], was = true, pair = [0, 0];
const all = () => [you(), ...store.bank];
const tree = (r, d = 0) => `${'   '.repeat(d)}${r.name}, gen ${r.gen}: ${r.look || look(r.genes)}\n` + (r.parents || []).map(p => tree(p, d + 1)).join('');
const card = (r, buttons) => `<section><b>${r.name}</b>, generation ${r.gen}<br>${Object.keys(LOCI).map(l => { const a = show(r.genes, l), hidden = r.genes[l].find(n => n !== a[0]); return `${a[0]}${a[3] ? ` [${TIERS[a[3]]}]` : ''}${hidden ? ` (carries ${hidden})` : ''}`; }).join(' · ')}${r.mutations.length ? `<br><b>Mutation:</b> ${r.mutations.join(', ')}` : ''}<br>${buttons}</section>`;
function draw(ancestry = '') {
  const options = n => all().map((r, i) => `<option value="${i}"${pair[n] === i ? ' selected' : ''}>${r.name}</option>`).join('');
  box.innerHTML = `<h2>Genetics lab (G closes)</h2><p>${me.dna} DNA. Press V beside a creature to sample it, then choose two different parents.</p>
    <select data-p="0">${options(0)}</select><select data-p="1">${options(1)}</select><button data-a="breed">Breed 3 offspring (25 DNA)</button>
    ${clutch.map((r, i) => card(r, `<button data-a="adopt" data-i="${i}">Become this</button><button data-a="keep" data-i="${i}">Keep in gene bank</button>`)).join('')}
    <h3>Gene bank</h3>${all().map((r, i) => card(r, `<button data-a="tree" data-i="${i}">Ancestry</button>`)).join('')}<pre>${ancestry}</pre>`;
}
function toggle() {
  if (box.hidden && (!$('editor').hidden || mapOpen)) return;
  box.hidden = !box.hidden;
  mapOpen = !box.hidden; // stops the pause menu covering the lab
  if (!box.hidden) { was = paused; paused = true; document.exitPointerLock(); draw(); }
  else { paused = was; if (!paused) lock(); }
}
box.onchange = e => { pair[+e.target.dataset.p] = +e.target.value; };
box.onclick = e => {
  const { a, i } = e.target.dataset;
  if (a === 'breed') {
    const [x, y] = pair.map(n => all()[n]);
    if (x === y) return alert('Choose two different parents.');
    if (me.dna < 25) return alert('You need 25 DNA.');
    me.dna -= 25;
    clutch = [0, 1, 2].map(() => child(x, y)); save(); draw();
  } else if (a === 'adopt') { adopt(clutch[i]); draw(); }
  else if (a === 'keep') { store.bank.push(clutch.splice(i, 1)[0]); save(); draw(); }
  else if (a === 'tree') draw(tree(all()[i]));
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
