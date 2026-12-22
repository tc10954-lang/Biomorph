// Builds any creature from its parts. Creatures face +Z.
const mat = (color, glow = 0) => new THREE.MeshStandardMaterial({ color, roughness: .6, flatShading: true, emissive: color, emissiveIntensity: glow });
const GEO = {
  ball: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 6),
  ring: new THREE.TorusGeometry(1, .16, 5, 10)
};

function makeCreature(color, parts = {}) {
  const p = { tail: 0, jaws: 0, armour: 0, spikes: 0, zap: 0, ...parts };
  const g = new THREE.Group(), tail = new THREE.Group();
  const skin = mat(color), bone = mat(0xfff3d6), dark = mat(0x061018);
  const add = (geo, m, pos, scale, rot = [0, 0, 0], to = g) => {
    const mesh = new THREE.Mesh(GEO[geo], m);
    mesh.position.set(...pos); mesh.scale.set(...scale); mesh.rotation.set(...rot);
    to.add(mesh);
  };
  add('ball', skin, [0, 0, 0], [.7, .65, 1.1]);
  for (const x of [-.35, .35]) {
    add('ball', bone, [x, .3, .8], [.22, .22, .22]);
    add('ball', dark, [x, .32, 1], [.11, .11, .11]);
  }
  for (const x of [-1, 1]) add('cone', skin, [x * .8, -.1, 0], [.06, .8, .35], [0, 0, -x * Math.PI / 2]);

  const len = 1 + p.tail * .5;
  tail.position.z = -.9;
  add('cone', skin, [0, 0, -len / 2], [.35, len, .35], [-Math.PI / 2, 0, 0], tail);
  add('cone', skin, [0, 0, -len - .2], [.08, .7, .55 + p.tail * .2], [Math.PI / 2, 0, 0], tail);
  g.add(tail);
  g.userData.tail = tail;

  for (let i = 0; i < p.jaws; i++) for (const x of [-1, 1])
    add('cone', bone, [x * (.12 + i * .14), -.25, 1.15 - i * .08], [.07, .45 + p.jaws * .06, .07], [Math.PI / 2, 0, 0]);
  const plate = mat(0x8a6bff);
  for (let i = 0; i < p.armour; i++) add('ring', plate, [0, 0, .35 - i * .45], [.72, .67, .8]);
  for (let i = 0; i < p.spikes * 3; i++) {
    const side = [0, -1, 1][Math.floor(i / 3)];
    add('cone', bone, [side * .5, side ? .55 : .8, .4 - (i % 3) * .45], [.1, .6, .1], [0, 0, -side * .7]);
  }
  if (p.zap) { const r = .1 + p.zap * .07; add('ball', mat(0x5cf6ff, 1), [0, .68, .25], [r, r, r]); }
  return g;
}
