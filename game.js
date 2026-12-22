const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const R = 140;

// The seabed is deliberately uneven.
const floorY = (x, z) => {
  const hills = Math.sin(x * .027) * 3.8 + Math.cos(z * .031) * 3.2;
  const ripples = Math.sin((x + z) * .061) * 1.35 + Math.cos((x - z) * .043) * 1.1;
  const reefRise = 6.5 * Math.exp(-((x + 28) ** 2 + (z - 18) ** 2) / 1700);
  const kelpRise = 3.5 * Math.exp(-((x + 93) ** 2 + (z - 5) ** 2) / 1100);
  const trench = -7 * Math.exp(-((x - 67) ** 2) / 430) * (.55 + .45 * Math.cos(z * .022));
  return -19 + hills + ripples + reefRise + kelpRise + trench;
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a4358);
scene.fog = new THREE.FogExp2(0x0a4358, .009);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .1, 420);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const sun = new THREE.DirectionalLight(0xc9f6ff, 1.05);
sun.position.set(-35, 75, 25);
const flash = new THREE.PointLight(0x5cf6ff, 0, 34);
const reefFill = new THREE.PointLight(0x26c6b1, .65, 95);
reefFill.position.set(-28, -2, 18);
scene.add(
  new THREE.HemisphereLight(0xa9e9f2, 0x183c4a, 1.35),
  sun,
  flash,
  reefFill
);

// ---------- World: THE SHALLOWS ----------

function buildSeabed() {
  const size = R * 2.25;
  const geo = new THREE.PlaneGeometry(size, size, 144, 144).rotateX(-Math.PI / 2);
  const positions = geo.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const deepColor = new THREE.Color(0x294c59);
  const sandColor = new THREE.Color(0x849b91);
  const reefColor = new THREE.Color(0x477b73);
  const rockColor = new THREE.Color(0x3b5364);
  const color = new THREE.Color();

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = floorY(x, z);
    positions.setY(i, y);

    const depthBlend = clamp((y + 29) / 23, 0, 1);
    color.copy(deepColor).lerp(sandColor, depthBlend * .72);

    const reefDistance = Math.hypot(x + 28, z - 18);
    const reefBlend = clamp(1 - reefDistance / 86, 0, 1) * .48;
    color.lerp(reefColor, reefBlend);

    const rockyPatch = Math.max(0, Math.sin(x * .075) * Math.cos(z * .064) - .48) * .5;
    color.lerp(rockColor, rockyPatch);

    const shimmer = (Math.sin(x * .19 + z * .13) * Math.cos(z * .21) + 1) * .018;
    color.offsetHSL(0, 0, shimmer - .012);
    color.toArray(colors, i * 3);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0
  });

  const floor = new THREE.Mesh(geo, material);
  floor.position.y = 0;
  floor.receiveShadow = false;
  scene.add(floor);
}

buildSeabed();

// Reusable underwater materials.
const rockMat = mat(0x526c7b);
const darkRockMat = mat(0x263f50);
const coralMats = [
  mat(0xff7c91, .08),
  mat(0xffb36b, .06),
  mat(0x8d83ef, .08),
  mat(0x55d9c4, .08),
  mat(0xe6a4d6, .06)
];

const kelpMat = new THREE.MeshStandardMaterial({
  color: 0x287e67,
  roughness: .9,
  side: THREE.DoubleSide
});

const kelpLightMat = new THREE.MeshStandardMaterial({
  color: 0x49a77b,
  roughness: .85,
  side: THREE.DoubleSide
});

function addInstancedRocks(count, minScale, maxScale, region = null) {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mesh = new THREE.InstancedMesh(geo, rockMat, count);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    let x, z;

    if (region) {
      x = rand(region.x - region.radius, region.x + region.radius);
      z = rand(region.z - region.radius, region.z + region.radius);
    } else {
      x = rand(-R, R);
      z = rand(-R, R);
    }

    const sx = rand(minScale, maxScale);
    const sy = rand(minScale * .55, maxScale * .8);
    const sz = rand(minScale, maxScale);

    dummy.position.set(x, floorY(x, z) + sy * .34, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(rand(-.3, .3), rand(0, Math.PI * 2), rand(-.3, .3));
    dummy.updateMatrix();

    mesh.setMatrixAt(i, dummy.matrix);
  }

  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

// Rounded outcrops create a more varied silhouette than isolated spikes.
addInstancedRocks(155, 1.2, 4.8);
addInstancedRocks(105, 3.5, 8.5, { x: 62, z: 35, radius: 48 });
addInstancedRocks(55, 2.5, 6.5, { x: -91, z: -48, radius: 35 });
addInstancedRocks(310, .22, .9);

function addBranch(group, start, end, thickness, material) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(.65, 1, 1, 5);
  const branch = new THREE.Mesh(geometry, material);

  branch.position.copy(start).add(end).multiplyScalar(.5);
  branch.scale.set(thickness, length, thickness);
  branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());

  group.add(branch);
  return branch;
}

function addBranchingCoral(x, z, scale, material) {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.IcosahedronGeometry(.55 * scale, 0), material);
  base.position.y = .25 * scale;
  base.scale.set(1.2, .55, 1.1);
  group.add(base);

  const branches = Math.floor(rand(5, 8));

  for (let i = 0; i < branches; i++) {
    const angle = i / branches * Math.PI * 2 + rand(-.25, .25);
    const height = rand(1.5, 3.8) * scale;
    const lean = rand(.25, .85) * scale;

    const start = new THREE.Vector3(0, .35 * scale, 0);
    const end = new THREE.Vector3(
      Math.cos(angle) * lean,
      height,
      Math.sin(angle) * lean
    );

    addBranch(group, start, end, .22 * scale, material);

    if (i % 2 === 0) {
      const branchStart = end.clone().multiplyScalar(.67);
      const branchEnd = end.clone().add(new THREE.Vector3(
        Math.cos(angle + .85) * .75 * scale,
        .55 * scale,
        Math.sin(angle + .85) * .75 * scale
      ));

      addBranch(group, branchStart, branchEnd, .13 * scale, material);
    }
  }

  group.position.set(x, floorY(x, z), z);
  group.rotation.y = rand(0, Math.PI * 2);
  scene.add(group);
}

function addFanCoral(x, z, scale, material) {
  const group = new THREE.Group();
  const root = new THREE.Vector3(0, .1, 0);

  for (let i = -4; i <= 4; i++) {
    const end = new THREE.Vector3(
      i * .36 * scale,
      (3.2 - Math.abs(i) * .24) * scale,
      .12 * Math.sin(i)
    );

    addBranch(group, root, end, .105 * scale, material);

    if (Math.abs(i) < 4) {
      const fork = end.clone().add(new THREE.Vector3(
        i < 0 ? -.55 : .55,
        .65 * scale,
        0
      ));

      addBranch(group, end.clone().multiplyScalar(.68), fork, .075 * scale, material);
    }
  }

  group.position.set(x, floorY(x, z), z);
  group.rotation.y = rand(0, Math.PI * 2);
  scene.add(group);
}

function addSponge(x, z, scale, material) {
  const group = new THREE.Group();
  const count = Math.floor(rand(3, 6));

  for (let i = 0; i < count; i++) {
    const h = rand(1.4, 3.4) * scale;

    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(.27 * scale, .42 * scale, h, 7, 1, true),
      material
    );

    tube.position.set(
      rand(-.8, .8) * scale,
      h * .5,
      rand(-.8, .8) * scale
    );

    group.add(tube);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(.25 * scale, .08 * scale, 5, 9),
      material
    );

    rim.position.copy(tube.position);
    rim.position.y += h * .5;
    rim.rotation.x = Math.PI / 2;
    group.add(rim);
  }

  group.position.set(x, floorY(x, z), z);
  scene.add(group);
}

function addAnemone(x, z, scale, material) {
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.SphereGeometry(.65 * scale, 7, 5),
    material
  );

  base.position.y = .25 * scale;
  base.scale.y = .45;
  group.add(base);

  const tentacleGeo = new THREE.ConeGeometry(.12 * scale, 1.6 * scale, 5);

  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2;
    const tentacle = new THREE.Mesh(tentacleGeo, material);

    tentacle.position.set(
      Math.cos(a) * .5 * scale,
      1.05 * scale,
      Math.sin(a) * .5 * scale
    );

    tentacle.rotation.z = Math.cos(a) * .28;
    tentacle.rotation.x = Math.sin(a) * .28;
    group.add(tentacle);
  }

  group.position.set(x, floorY(x, z), z);
  scene.add(group);
}

function addCoralGarden(cx, cz, radius, count) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const r = Math.sqrt(Math.random()) * radius;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const scale = rand(.65, 1.35);
    const material = coralMats[Math.floor(rand(0, coralMats.length))];
    const type = Math.random();

    if (type < .43) addBranchingCoral(x, z, scale, material);
    else if (type < .68) addFanCoral(x, z, scale, material);
    else if (type < .86) addSponge(x, z, scale, material);
    else addAnemone(x, z, scale, material);
  }
}

// Two reef clusters, with open swimming lanes between them.
addCoralGarden(-27, 17, 48, 28);
addCoralGarden(34, 72, 26, 12);
addCoralGarden(5, -72, 20, 7);

// Kelp forest: many narrow, swaying fronds rather than flat static blades.
const kelpGeometry = new THREE.PlaneGeometry(.8, 8, 1, 7).translate(0, 4, 0);
const kelpStemGeometry = new THREE.CylinderGeometry(.11, .19, 1, 5);
const kelpPlants = [];

function addKelpPlant(x, z, scale = 1) {
  const plant = new THREE.Group();

  const stem = new THREE.Mesh(kelpStemGeometry, kelpMat);
  stem.scale.set(1, 8.5 * scale, 1);
  stem.position.y = 4.2 * scale;
  plant.add(stem);

  const fronds = 3 + Math.floor(Math.random() * 3);

  for (let i = 0; i < fronds; i++) {
    const leaf = new THREE.Mesh(
      kelpGeometry,
      i % 2 ? kelpLightMat : kelpMat
    );

    leaf.scale.setScalar(scale * rand(.75, 1.2));
    leaf.position.set(
      rand(-.35, .35) * scale,
      rand(1.5, 5) * scale,
      rand(-.25, .25) * scale
    );

    leaf.rotation.y = i / fronds * Math.PI * 2;
    leaf.rotation.z = rand(-.32, .32);
    plant.add(leaf);
  }

  plant.position.set(x, floorY(x, z), z);
  plant.rotation.y = rand(0, Math.PI * 2);
  plant.userData.phase = rand(0, Math.PI * 2);
  scene.add(plant);
  kelpPlants.push(plant);
}

for (let i = 0; i < 42; i++) {
  const x = rand(-137, -54);
  const z = rand(-105, 105);
  addKelpPlant(x, z, rand(.7, 1.35));
}

// A cave entrance built into a rocky outcrop.
function addCave(x, z, scale = 1) {
  const group = new THREE.Group();

  const mouth = new THREE.Mesh(
    new THREE.CircleGeometry(6.2 * scale, 28),
    new THREE.MeshBasicMaterial({
      color: 0x061c2a,
      side: THREE.DoubleSide
    })
  );

  mouth.position.set(0, 7 * scale, 0);
  group.add(mouth);

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(6.5 * scale, 1.7 * scale, 7, 28),
    darkRockMat
  );

  arch.position.set(0, 7 * scale, -.15 * scale);
  group.add(arch);

  for (let i = 0; i < 11; i++) {
    const a = rand(0, Math.PI * 2);
    const radius = rand(6, 11) * scale;

    const rock = new THREE.Mesh(
      new THREE.IcosahedronGeometry(rand(1.7, 3.2) * scale, 0),
      i % 3 ? rockMat : darkRockMat
    );

    rock.position.set(
      Math.cos(a) * radius,
      rand(1, 6) * scale,
      Math.sin(a) * 2.2 * scale - .5
    );

    rock.scale.set(
      rand(.8, 1.4),
      rand(.8, 1.7),
      rand(.8, 1.4)
    );

    group.add(rock);
  }

  group.position.set(x, floorY(x, z), z);
  group.rotation.y = -.15;
  scene.add(group);
}

addCave(-104, -62, 1.1);
addCave(105, 72, .8);

// A small wreck gives the reef a clear point of interest to navigate towards.
function addShipwreck(x, z) {
  const wreck = new THREE.Group();
  const wood = mat(0x654c3c);
  const weatheredWood = mat(0x8b7054);
  const darkWood = mat(0x392f31);

  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(22, 3.4, 7),
    darkWood
  );

  hull.position.y = 2.2;
  hull.rotation.z = -.1;
  wreck.add(hull);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(19, .55, 6.4),
    wood
  );

  deck.position.set(0, 4.05, 0);
  deck.rotation.z = -.1;
  wreck.add(deck);

  for (let i = 0; i < 8; i++) {
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(rand(3, 7), .35, .5),
      weatheredWood
    );

    plank.position.set(
      rand(-9, 9),
      rand(4.1, 5.1),
      rand(-2.8, 2.8)
    );

    plank.rotation.set(
      rand(-.25, .25),
      rand(-.2, .2),
      rand(-.5, .5)
    );

    wreck.add(plank);
  }

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(.24, .38, 13, 6),
    weatheredWood
  );

  mast.position.set(2.5, 9, 0);
  mast.rotation.z = .34;
  wreck.add(mast);

  const brokenCrossbar = new THREE.Mesh(
    new THREE.BoxGeometry(8, .35, .4),
    wood
  );

  brokenCrossbar.position.set(1.8, 10.5, 0);
  brokenCrossbar.rotation.z = -.22;
  wreck.add(brokenCrossbar);

  for (let i = 0; i < 7; i++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(.45, 3.6, .45),
      weatheredWood
    );

    rib.position.set(-8 + i * 2.5, 3.3, i % 2 ? 3.4 : -3.4);
    rib.rotation.z = rand(-.25, .25);
    wreck.add(rib);
  }

  wreck.position.set(x, floorY(x, z), z);
  wreck.rotation.y = -.32;
  scene.add(wreck);
}

addShipwreck(78, -82);

// A handful of surface light shafts make the water feel deep and layered.
const lightRays = [];

const rayMaterial = new THREE.MeshBasicMaterial({
  color: 0x9cf5ed,
  transparent: true,
  opacity: .035,
  depthWrite: false,
  side: THREE.DoubleSide
});

for (let i = 0; i < 7; i++) {
  const ray = new THREE.Mesh(
    new THREE.PlaneGeometry(rand(8, 17), 92),
    rayMaterial
  );

  ray.position.set(rand(-120, 120), 15, rand(-120, 120));
  ray.rotation.set(
    rand(-.08, .08),
    rand(0, Math.PI),
    rand(-.13, .13)
  );

  ray.userData.phase = rand(0, Math.PI * 2);
  scene.add(ray);
  lightRays.push(ray);
}

// A faint water surface is visible when looking upwards.
const waterSurface = new THREE.Mesh(
  new THREE.PlaneGeometry(R * 2.3, R * 2.3).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0x58cbd8,
    transparent: true,
    opacity: .075,
    side: THREE.DoubleSide,
    depthWrite: false
  })
);

waterSurface.position.y = 62;
scene.add(waterSurface);

// Suspended particles and bubbles move even while the main menu is open.
const bubbleCount = 420;
const bubblePositions = new Float32Array(bubbleCount * 3);
const bubbleSpeeds = new Float32Array(bubbleCount);
const bubblePhases = new Float32Array(bubbleCount);

for (let i = 0; i < bubbleCount; i++) {
  const x = rand(-R, R);
  const z = rand(-R, R);

  bubblePositions[i * 3] = x;
  bubblePositions[i * 3 + 1] = rand(-22, 58);
  bubblePositions[i * 3 + 2] = z;

  bubbleSpeeds[i] = rand(.35, 1.5);
  bubblePhases[i] = rand(0, Math.PI * 2);
}

const bubbleGeometry = new THREE.BufferGeometry();
bubbleGeometry.setAttribute(
  'position',
  new THREE.BufferAttribute(bubblePositions, 3)
);

const bubbles = new THREE.Points(
  bubbleGeometry,
  new THREE.PointsMaterial({
    color: 0xb6f8f5,
    size: .52,
    transparent: true,
    opacity: .38,
    depthWrite: false,
    sizeAttenuation: true
  })
);

scene.add(bubbles);

function updateAmbient(dt, t) {
  for (let i = 0; i < bubbleCount; i++) {
    const j = i * 3;

    bubblePositions[j + 1] += bubbleSpeeds[i] * dt;
    bubblePositions[j] += Math.sin(t * .65 + bubblePhases[i]) * .12 * dt;

    if (bubblePositions[j + 1] > 61) {
      const x = bubblePositions[j];
      const z = bubblePositions[j + 2];
      bubblePositions[j + 1] = floorY(x, z) + rand(1, 9);
    }
  }

  bubbleGeometry.attributes.position.needsUpdate = true;

  for (const plant of kelpPlants) {
    plant.rotation.z = Math.sin(t * .62 + plant.userData.phase) * .085;
    plant.rotation.x = Math.cos(t * .43 + plant.userData.phase) * .035;
  }

  for (const ray of lightRays) {
    ray.rotation.z = Math.sin(t * .18 + ray.userData.phase) * .025;
    ray.material.opacity = .025 + (Math.sin(t * .4 + ray.userData.phase) + 1) * .009;
  }
}

// Decorative schools provide movement and scale in the distance.
const schools = [];

function addFishSchool(x, y, z, count, color, radius, speed) {
  const geometry = new THREE.SphereGeometry(.42, 7, 5);
  geometry.scale(.52, .34, 1.15);

  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: .55,
    metalness: .05
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const tailGeometry = new THREE.ConeGeometry(.22, .55, 5).rotateX(-Math.PI / 2);
  const tailMesh = new THREE.InstancedMesh(tailGeometry, material, count);

  mesh.frustumCulled = false;
  tailMesh.frustumCulled = false;

  scene.add(mesh, tailMesh);

  schools.push({
    x,
    y,
    z,
    count,
    radius,
    speed,
    phase: rand(0, Math.PI * 2),
    mesh,
    tailMesh,
    offsets: Array.from({ length: count }, () => ({
      a: rand(0, Math.PI * 2),
      r: rand(.25, 1) * radius,
      y: rand(-3, 3),
      scale: rand(.55, 1.05)
    }))
  });
}

addFishSchool(24, 3, 28, 22, 0x79d9c9, 10, .22);
addFishSchool(-53, 7, -42, 18, 0xf0bf72, 8, .3);
addFishSchool(66, 9, 62, 24, 0x83c5ed, 12, .18);
addFishSchool(-112, 4, 42, 16, 0xf39b9e, 7, .26);
addFishSchool(92, 5, -42, 20, 0xe3d48b, 9, .2);

const fishDummy = new THREE.Object3D();

function updateSchools(t) {
  for (const school of schools) {
    for (let i = 0; i < school.count; i++) {
      const off = school.offsets[i];
      const angle = t * school.speed + off.a + school.phase;

      const x = school.x + Math.cos(angle) * off.r;
      const z = school.z + Math.sin(angle) * off.r;
      const y = school.y + off.y + Math.sin(angle * 1.8) * .8;
      const direction = angle + Math.PI * .5;

      fishDummy.position.set(x, y, z);
      fishDummy.rotation.set(Math.sin(angle) * .08, direction, 0);
      fishDummy.scale.setScalar(off.scale);
      fishDummy.updateMatrix();

      school.mesh.setMatrixAt(i, fishDummy.matrix);

      fishDummy.translateZ(-.48 * off.scale);
      fishDummy.scale.setScalar(off.scale * .72);
      fishDummy.updateMatrix();

      school.tailMesh.setMatrixAt(i, fishDummy.matrix);
    }

    school.mesh.instanceMatrix.needsUpdate = true;
    school.tailMesh.instanceMatrix.needsUpdate = true;
  }
}

// Bounty landmark: a beacon above the Terror of the Reef's territory.
const beamAt = new THREE.Vector3(90, floorY(90, -90) + 8, -90);

const beaconMaterial = new THREE.MeshBasicMaterial({
  color: 0xff6686,
  transparent: true,
  opacity: .24,
  fog: false,
  side: THREE.DoubleSide,
  depthWrite: false
});

const beacon = new THREE.Mesh(
  new THREE.CylinderGeometry(.65, .65, 76, 10, 1, true),
  beaconMaterial
);

beacon.position.set(beamAt.x, beamAt.y + 34, beamAt.z);
scene.add(beacon);

const beaconBase = new THREE.Mesh(
  new THREE.TorusGeometry(2.2, .22, 6, 18),
  new THREE.MeshBasicMaterial({
    color: 0xff6686,
    transparent: true,
    opacity: .8
  })
);

beaconBase.rotation.x = Math.PI / 2;
beaconBase.position.copy(beamAt);
scene.add(beaconBase);

// ---------- Player ----------

const STAGES = [
  ['Microbe', 0, .45],
  ['Small Organism', 60, .9],
  ['Predator', 220, 1.6]
];

const PARTS = {
  tail: ['Tail: swim faster', 0, 15],
  jaws: ['Jaws: bite harder', 0, 15],
  armour: ['Armour: tougher hide', 1, 25],
  spikes: ['Spikes: hurt attackers', 1, 25],
  zap: ['Electric organ: F to zap', 1, 40]
};

const me = {
  parts: { tail: 0, jaws: 0, armour: 0, spikes: 0, zap: 0 },
  dna: 0,
  total: 0,
  stage: 0,
  hp: 60,
  energy: 1,
  yaw: 2.4,
  pitch: 0,
  bite: 0,
  zapCd: 0
};

const maxHp = () => 60 + me.stage * 40 + me.parts.armour * 35;
let body;

function rebuild() {
  const old = body;
  body = makeCreature(0x4df0b5, me.parts);
  body.rotation.order = 'YXZ';

  if (old) {
    body.position.copy(old.position);
    body.rotation.copy(old.rotation);
    scene.remove(old);
  } else {
    body.position.set(0, floorY(0, 0) + 9, 0);
  }

  body.scale.setScalar(STAGES[me.stage][2]);
  scene.add(body);
}

rebuild();

// ---------- Plankton and wildlife ----------

const ORIGIN = new THREE.Vector3();

function place(o, radius = R, center = ORIGIN) {
  const x = clamp(center.x + rand(-radius, radius), -R, R);
  const z = clamp(center.z + rand(-radius, radius), -R, R);

  o.position.set(x, floorY(x, z) + rand(4, 23), z);
}

const foodGeo = new THREE.OctahedronGeometry(.25);
const foodMat = mat(0xffe58b, .65);

const food = Array.from({ length: 320 }, (_, i) => {
  const f = new THREE.Mesh(foodGeo, foodMat);

  place(f, i < 140 ? 32 : R);
  f.userData.phase = rand(0, Math.PI * 2);
  f.userData.baseY = f.position.y;

  scene.add(f);
  return f;
});

const KINDS = {
  nibbler: {
    color: 0xffd166,
    size: .3,
    hp: 10,
    speed: 5,
    dmg: 0,
    dna: 8,
    n: 50
  },

  snapper: {
    color: 0xe4572e,
    size: 1.1,
    hp: 45,
    speed: 8,
    dmg: 9,
    dna: 30,
    n: 14,
    parts: { jaws: 2, tail: 1 }
  },

  boss: {
    color: 0x5b1a6e,
    size: 3.5,
    hp: 320,
    speed: 9.5,
    dmg: 22,
    dna: 200,
    n: 1,
    parts: {
      jaws: 3,
      armour: 3,
      spikes: 3,
      tail: 2
    }
  }
};

const npcs = [];

function spawn(c) {
  c.hp = c.k.hp;
  c.dead = false;
  c.mesh.visible = true;

  do {
    place(c.mesh);
  } while (c.mesh.position.distanceTo(body.position) < 45);

  if (c.kind === 'boss') {
    c.mesh.position.copy(beamAt);
  }
}

for (const [kind, k] of Object.entries(KINDS)) {
  for (let i = 0; i < k.n; i++) {
    const mesh = makeCreature(k.color, k.parts);
    mesh.scale.setScalar(k.size);
    scene.add(mesh);

    const c = {
      kind,
      k,
      mesh,
      cd: 0,
      dir: new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize()
    };

    npcs.push(c);
    spawn(c);
  }
}

const boss = npcs[npcs.length - 1];

// ---------- Rules ----------

let msgTimer;

function say(text) {
  $('msg').textContent = text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => $('msg').textContent = '', 3500);
}

function gain(n) {
  me.dna += n;
  me.total += n;

  const next = STAGES[me.stage + 1];

  if (next && me.total >= next[1]) {
    me.stage++;
    rebuild();
    me.hp = maxHp();
    say(`You've evolved into a ${next[0]}. Press E.`);
  }
}

function kill(c) {
  c.dead = true;
  c.mesh.visible = false;

  if (c !== boss) {
    setTimeout(() => spawn(c), 8000);
  }
}

function hurt(c, dmg) {
  if (c.dead) return;

  c.hp -= dmg;

  if (c.hp > 0) return;

  kill(c);
  gain(c.k.dna);

  if (c === boss) {
    beacon.visible = false;
    beaconBase.visible = false;
    say('Bounty claimed. The Terror of the Reef is now lunch.');
  }
}

// ---------- Input and menus ----------

const keys = {};
let paused = true;
const lock = () => renderer.domElement.requestPointerLock();

function dive() {
  $('start').hidden = true;
  $('editor').hidden = true;
  $('howto-panel').hidden = true;

  paused = false;
  lock();
}

function drawParts() {
  $('parts').innerHTML = `<p>${me.dna} DNA to spend</p>`;

  for (const [id, [label, stage, cost]] of Object.entries(PARTS)) {
    const lv = me.parts[id];
    const price = cost * (lv + 1);
    const b = document.createElement('button');

    b.textContent = lv >= 3
      ? `${label} (maxed)`
      : me.stage < stage
        ? `${label} (needs ${STAGES[stage][0]})`
        : `${label}. Level ${lv + 1}, ${price} DNA`;

    b.disabled = lv >= 3 || me.stage < stage || me.dna < price;

    b.onclick = () => {
      me.dna -= price;
      me.parts[id]++;

      if (id === 'armour') {
        me.hp += 35;
      }

      rebuild();
      drawParts();
    };

    $('parts').append(b);
  }
}

addEventListener('keydown', e => {
  keys[e.code] = true;

  if (e.code.startsWith('Arrow')) {
    e.preventDefault();
  }

  if (e.code !== 'KeyE' || e.repeat) return;

  if (!$('editor').hidden) {
    dive();
  } else if (!paused) {
    paused = true;
    $('editor').hidden = false;
    document.exitPointerLock();
    drawParts();
  }
});

addEventListener('keyup', e => keys[e.code] = false);

addEventListener('mousemove', e => {
  if (!document.pointerLockElement) return;

  me.yaw -= e.movementX * .0025;
  me.pitch = clamp(me.pitch + e.movementY * .0025, -1.2, 1.2);
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement || !$('editor').hidden) return;

  paused = true;
  $('start').hidden = false;

  const playLabel = $('play').querySelector('span:nth-child(2)');

  if (playLabel) {
    playLabel.textContent = 'RESUME DIVE';
  } else {
    $('play').textContent = 'Resume dive';
  }
});

$('play').onclick = $('close').onclick = dive;

$('howto').onclick = () => {
  $('start').hidden = true;
  $('howto-panel').hidden = false;
};

$('back-menu').onclick = () => {
  $('howto-panel').hidden = true;
  $('start').hidden = false;
};

renderer.domElement.onclick = lock;

// ---------- Simulation ----------

const clock = new THREE.Clock();
const fwd = new THREE.Vector3();
const tmp = new THREE.Vector3();

function update(dt, t) {
  me.yaw += (
    (keys.ArrowLeft ? 1 : 0) -
    (keys.ArrowRight ? 1 : 0)
  ) * 2 * dt;

  me.pitch = clamp(
    me.pitch +
    (
      (keys.ArrowDown ? 1 : 0) -
      (keys.ArrowUp ? 1 : 0)
    ) * 1.5 * dt,
    -1.2,
    1.2
  );

  body.rotation.set(me.pitch, me.yaw, 0);
  fwd.set(0, 0, 1).applyEuler(body.rotation);

  const s = STAGES[me.stage][2];
  const p = body.position;
  const dash = (keys.ShiftLeft || keys.ShiftRight) && me.energy > .05;

  me.energy = clamp(me.energy + (dash ? -.5 : .2) * dt, 0, 1);

  const speed = (
    keys.KeyW || dash
      ? 9 + me.parts.tail * 3
      : keys.KeyS
        ? -3
        : 0
  ) * (dash ? 1.8 : 1);

  p.addScaledVector(fwd, speed * dt);

  p.x = clamp(p.x, -R, R);
  p.z = clamp(p.z, -R, R);
  p.y = clamp(p.y, floorY(p.x, p.z) + 4 + s, 47);

  body.userData.tail.rotation.y = Math.sin(t * (speed ? 12 : 4)) * .4;

  for (const f of food) {
    f.rotation.y += dt * 1.4;
    f.position.y = f.userData.baseY + Math.sin(t * 1.8 + f.userData.phase) * .22;

    if (f.position.distanceTo(p) < s + .5) {
      place(f, 45, p);
      f.userData.baseY = f.position.y;

      me.hp = Math.min(maxHp(), me.hp + 2);
      gain(2);
    }
  }

  for (const c of npcs) {
    if (c.dead) continue;

    const m = c.mesh;
    const k = c.k;
    const d = m.position.distanceTo(p);
    const hunter = k.dmg > 0;

    let goal = null;
    let flee = false;

    if (hunter) {
      if (d < (c === boss ? 35 : 22)) {
        goal = p;
      } else {
        const prey = npcs.find(o =>
          !o.dead &&
          o.kind === 'nibbler' &&
          o.mesh.position.distanceTo(m.position) < 14
        );

        if (prey) {
          goal = prey.mesh.position;

          if (goal.distanceTo(m.position) < k.size * 1.3) {
            kill(prey);
          }
        }
      }

      if (c === boss && m.position.distanceTo(beamAt) > 55) {
        goal = beamAt;
      }
    } else {
      const threat = d < 10
        ? body
        : npcs.find(o =>
            !o.dead &&
            o.k.dmg &&
            o.mesh.position.distanceTo(m.position) < 9
          )?.mesh;

      if (threat) {
        goal = threat.position;
        flee = true;
      }
    }

    if (goal) {
      c.dir.lerp(
        tmp.subVectors(goal, m.position)
          .normalize()
          .multiplyScalar(flee ? -1 : 1),
        Math.min(1, 3 * dt)
      ).normalize();
    } else {
      c.dir.x += rand(-1, 1) * dt;
      c.dir.z += rand(-1, 1) * dt;
      c.dir.y *= .98;
      c.dir.normalize();
    }

    m.position.addScaledVector(
      c.dir,
      k.speed * (goal ? 1 : .35) * dt
    );

    if (Math.abs(m.position.x) > R) {
      c.dir.x = -Math.sign(m.position.x);
    }

    if (Math.abs(m.position.z) > R) {
      c.dir.z = -Math.sign(m.position.z);
    }

    const low = floorY(m.position.x, m.position.z) + k.size + 2;

    if (m.position.y < low) {
      m.position.y = low;
      c.dir.y = Math.abs(c.dir.y);
    }

    if (m.position.y > 47) {
      c.dir.y = -Math.abs(c.dir.y);
    }

    m.lookAt(tmp.copy(m.position).add(c.dir));
    m.userData.tail.rotation.y = Math.sin(t * 8 + k.size) * .4;
    m.visible = d < 125;

    c.cd -= dt;

    if (d < (s + k.size) * 1.1) {
      if (me.bite <= 0) {
        me.bite = .5;
        hurt(c, 8 + me.stage * 5 + me.parts.jaws * 7);
      }

      if (hunter && c.cd <= 0 && !c.dead) {
        c.cd = 1.2;

        me.hp -= k.dmg * (1 - me.parts.armour * .12);

        if (me.parts.spikes) {
          hurt(c, me.parts.spikes * 6);
        }
      }
    }
  }

  if (keys.KeyF && me.parts.zap && me.zapCd <= 0) {
    me.zapCd = 4;
    flash.position.copy(p);
    flash.intensity = 8;

    for (const c of npcs) {
      if (c.mesh.position.distanceTo(p) < 8 + me.parts.zap * 3) {
        hurt(c, me.parts.zap * 18);
      }
    }
  }

  flash.intensity *= .9;
  me.zapCd -= dt;
  me.bite -= dt;

  me.hp = Math.min(maxHp(), me.hp + 1.5 * dt);

  if (me.hp <= 0) {
    me.dna = Math.floor(me.dna / 2);
    me.hp = maxHp();

    body.position.set(0, floorY(0, 0) + 9, 0);

    if (!boss.dead) {
      spawn(boss);
    }

    say("You were eaten. Half your spare DNA didn't make it.");
  }

  const bd = boss.mesh.position.distanceTo(body.position);
  const next = STAGES[me.stage + 1];

  $('stage').textContent = STAGES[me.stage][0];
  $('hp').style.width = `${100 * me.hp / maxHp()}%`;
  $('dna').textContent = `${me.dna} DNA.${next ? ` ${next[1] - me.total} more to grow.` : ''} Dash ${Math.round(me.energy * 100)}%`;
  $('bounty').textContent = boss.dead
    ? 'Bounty claimed'
    : `Bounty: the red beam, ${Math.round(bd)} m`;

  $('boss').hidden = boss.dead || bd > 45;
  $('bosshp').style.width = `${Math.max(0, 100 * boss.hp / boss.k.hp)}%`;
}

function frame() {
  requestAnimationFrame(frame);

  const dt = Math.min(clock.getDelta(), .05);
  const t = clock.elapsedTime;

  // Ambient movement continues behind the menus for a living-world backdrop.
  updateAmbient(dt, t);
  updateSchools(t);

  beaconMaterial.opacity = .19 + (Math.sin(t * 2.1) + 1) * .035;
  beaconBase.scale.setScalar(1 + Math.sin(t * 2) * .06);

  if (!paused) {
    update(dt, t);
  }

  const s = STAGES[me.stage][2];
  const p = body.position;

  if (!$('editor').hidden) {
    camera.position.set(
      Math.sin(t * .6) * 6 * s,
      2 * s,
      Math.cos(t * .6) * 6 * s
    ).add(p);
  } else {
    fwd.set(0, 0, 1).applyEuler(
      body.rotation.set(me.pitch, me.yaw, 0)
    );

    camera.position.copy(p).addScaledVector(fwd, -7 * s - 2);
    camera.position.y += 2 * s + .5;
  }

  camera.position.y = Math.max(
    camera.position.y,
    floorY(camera.position.x, camera.position.z) + .5
  );

  camera.lookAt(p);
  renderer.render(scene, camera);
}

frame();
