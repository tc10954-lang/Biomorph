// Creatures are a body shape plus parts stuck anywhere on the skin.
const matCache = new Map();
const mat = (color, glow = 0) => {
  const id = color + ':' + glow;
  if (!matCache.has(id)) matCache.set(id, new THREE.MeshStandardMaterial({ color, roughness: .6, flatShading: true, emissive: color, emissiveIntensity: glow }));
  return matCache.get(id);
};
const GEO = { ball: new THREE.IcosahedronGeometry(1, 1), cone: new THREE.ConeGeometry(1, 1, 6).translate(0, .5, 0) };
const radii = d => [.7 * d.girth, .65 * d.girth, 1.1 * d.len];
const UP = new THREE.Vector3(0, 1, 0);

// a(geometry, colour, height off the skin, x, y, z, glow)
const SHAPES = {
  eye: a => { a('ball', 0xfff3d6, .05, .2); a('ball', 0x061018, .2, .1); },
  jaw: a => a('cone', 0xfff3d6, 0, .1, .6),
  fin: (a, skin) => a('cone', skin, 0, .06, .9, .4),
  tail: (a, skin) => { a('cone', skin, 0, .3, 1, .3); a('ball', skin, 1.15, .06, .35, .6); },
  spike: a => a('cone', 0xfff3d6, 0, .09, .7),
  armour: a => a('ball', 0x8a6bff, 0, .38, .14, .38),
  tentacle: (a, skin) => { for (let i = 0; i < 5; i++) a('ball', skin, .15 + i * .27, .18 - i * .025); },
  lure: (a, skin) => { a('cone', skin, 0, .05, .9); a('ball', 0xfff27a, .95, .17, .17, .17, 1); },
  toxin: a => a('ball', 0x9dff3d, .08, .25, .2, .25, .5),
  zap: a => a('ball', 0x5cf6ff, .05, .2, .2, .2, 1)
};

function buildCreature(d) {
  const g = new THREE.Group(), r = radii(d);
  const body = new THREE.Mesh(GEO.ball, mat(d.colour));
  body.scale.set(...r);
  g.add(body);
  g.userData = { body, wag: [] };
  d.parts.forEach((part, index) => {
    for (const side of part.u[0] ? [1, -1] : [1]) {
      const u = new THREE.Vector3(part.u[0] * side, part.u[1], part.u[2]);
      const holder = new THREE.Group(), inner = new THREE.Group();
      holder.position.set(u.x * r[0], u.y * r[1], u.z * r[2]);
      holder.quaternion.setFromUnitVectors(UP, u.set(u.x / r[0], u.y / r[1], u.z / r[2]).normalize());
      holder.add(inner);
      g.add(holder);
      SHAPES[part.id]((geo, colour, height, x, y = x, z = x, glow = 0) => {
        const m = new THREE.Mesh(GEO[geo], mat(colour, glow));
        m.position.y = height;
        m.scale.set(x, y, z);
        m.userData.index = index;
        inner.add(m);
      }, d.colour);
      if (part.id === 'tail' || part.id === 'tentacle') g.userData.wag.push(inner);
    }
  });
  return g;
}
const wiggle = (c, phase) => c.userData.wag.forEach((w, i) => w.rotation.z = Math.sin(phase + i) * .35);

// Wildlife just says how many of each part it has.
const SPOTS = {
  eye: [[.5, .45, .74]], fin: [[1, -.1, 0]], tail: [[0, 0, -1], [.5, 0, -.87]],
  jaw: [[.25, -.3, .92], [.45, -.3, .84], [.15, -.6, .78]],
  armour: [[0, .9, .4], [0, 1, -.2], [0, .8, -.6]], spike: [[0, 1, 0], [.7, .7, 0], [.7, .6, -.4]]
};
function makeCreature(colour, c = {}) {
  const want = { eye: 1, fin: 1, tail: 1 + (c.tail > 1), jaw: c.jaws || 0, armour: c.armour || 0, spike: c.spikes || 0 };
  const parts = Object.entries(want).flatMap(([id, n]) => SPOTS[id].slice(0, n).map(u => ({ id, u: new THREE.Vector3(...u).normalize().toArray() })));
  return buildCreature({ len: 1, girth: 1, colour, parts });
}
