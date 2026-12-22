const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const R = 140;

const floorY = (x, z) =>
  Math.sin(x * .05) * 3 +
  Math.cos(z * .07) * 3 +
  Math.sin((x + z) * .13);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a4a63);
scene.fog = new THREE.FogExp2(0x0a4a63, .018);

const camera = new THREE.PerspectiveCamera(
  65, innerWidth / innerHeight, .1, 400
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const sun = new THREE.DirectionalLight(0xfff2cc, .7);
sun.position.set(30, 80, 10);

const flash = new THREE.PointLight(0x5cf6ff, 0, 30);

scene.add(
  new THREE.HemisphereLight(0xbdf6ff, 0x3a2a55, 1.1),
  sun,
  flash
);

// ---------- World: The Shallows ----------

const ground = new THREE.PlaneGeometry(
  R * 2.4, R * 2.4, 100, 100
).rotateX(-Math.PI / 2);

const verts = ground.attributes.position;

for (let i = 0; i < verts.count; i++) {
  verts.setY(i, floorY(verts.getX(i), verts.getZ(i)));
}

ground.computeVertexNormals();

scene.add(new THREE.Mesh(ground, mat(0xc9b27c)));

function scatter(geo, color, n, min, max, glow = 0) {
  const mesh = new THREE.InstancedMesh(geo, mat(color, glow), n);
  const o = new THREE.Object3D();

  for (let i = 0; i < n; i++) {
    const x = rand(-R, R);
    const z = rand(-R, R);

    o.position.set(x, floorY(x, z), z);
    o.scale.setScalar(rand(min, max));
    o.rotation.y = rand(0, 6);
    o.updateMatrix();

    mesh.setMatrixAt(i, o.matrix);
  }

  mesh.frustumCulled = false;
  scene.add(mesh);
}

scatter(
  new THREE.ConeGeometry(.5, 3, 5).translate(0, 1.5, 0),
  0xff6f91, 350, .4, 1.8
);

scatter(
  new THREE.TorusKnotGeometry(1, .3, 40, 5).translate(0, 1, 0),
  0xff9f43, 120, .5, 1.5
);

scatter(
  new THREE.IcosahedronGeometry(2, 0),
  0x5d6d7e, 150, .4, 2.5
);

scatter(
  new THREE.SphereGeometry(.4, 6, 5).translate(0, 1, 0),
  0x5cf6ff, 100, .4, 1, .9
);

const kelpGeo = new THREE.PlaneGeometry(
  1.2, 18, 1, 6
).translate(0, 9, 0);

const kelpMat = mat(0x2f9e57);
kelpMat.side = THREE.DoubleSide;

const kelp = Array.from({ length: 120 }, () => {
  const k = new THREE.Mesh(kelpGeo, kelpMat);
  const x = rand(-R, -35);
  const z = rand(-R, R);

  k.position.set(x, floorY(x, z), z);
  k.rotation.y = rand(0, 6);

  scene.add(k);
  return k;
});

const beamAt = new THREE.Vector3(90, 14, -90);

const beacon = new THREE.Mesh(
  new THREE.CylinderGeometry(1, 1, 90, 8, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0xff5c7a,
    transparent: true,
    opacity: .3,
    fog: false,
    side: THREE.DoubleSide
  })
);

beacon.position.set(beamAt.x, 35, beamAt.z);
scene.add(beacon);

// ---------- Player ----------

const STAGES = [
  ['Microbe', 0, .45],
  ['Small Organism', 60, .9],
  ['Predator', 220, 1.6]
];

// id: [label, stage needed, base DNA cost]

const PARTS = {
  tail: ['Tail: swim faster', 0, 15],
  jaws: ['Jaws: bite harder', 0, 15],
  armour: ['Armour: tougher hide', 1, 25],
  spikes: ['Spikes: hurt attackers', 1, 25],
  zap: ['Electric organ: F to zap', 1, 40]
};

const me = {
  parts: {
    tail: 0,
    jaws: 0,
    armour: 0,
    spikes: 0,
    zap: 0
  },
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

const maxHp = () =>
  60 + me.stage * 40 + me.parts.armour * 35;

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
    body.position.set(0, 10, 0);
  }

  body.scale.setScalar(STAGES[me.stage][2]);
  scene.add(body);
}

rebuild();

// ---------- Plankton and wildlife ----------

const ORIGIN = new THREE.Vector3();

function place(o, r = R, c = ORIGIN) {
  const x = clamp(c.x + rand(-r, r), -R, R);
  const z = clamp(c.z + rand(-r, r), -R, R);

  o.position.set(
    x,
    floorY(x, z) + rand(1, 16),
    z
  );
}

const foodGeo = new THREE.OctahedronGeometry(.25);
const foodMat = mat(0xfff27a, .8);

const food = Array.from({ length: 450 }, (_, i) => {
  const f = new THREE.Mesh(foodGeo, foodMat);
  place(f, i < 180 ? 30 : R);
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
      dir: new THREE.Vector3(
        rand(-1, 1),
        0,
        rand(-1, 1)
      ).normalize()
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

  msgTimer = setTimeout(
    () => $('msg').textContent = '',
    3500
  );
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

    b.textContent =
      lv >= 3
        ? `${label} (maxed)`
        : me.stage < stage
          ? `${label} (needs ${STAGES[stage][0]})`
          : `${label}. Level ${lv + 1}, ${price} DNA`;

    b.disabled =
      lv >= 3 ||
      me.stage < stage ||
      me.dna < price;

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

addEventListener('keyup', e => {
  keys[e.code] = false;
});

addEventListener('mousemove', e => {
  if (!document.pointerLockElement) return;

  me.yaw -= e.movementX * .0025;

  me.pitch = clamp(
    me.pitch + e.movementY * .0025,
    -1.2,
    1.2
  );
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement || !$('editor').hidden) {
    return;
  }

  paused = true;
  $('start').hidden = false;

  $('play')
    .querySelector('span:nth-child(2)')
    .textContent = 'RESUME DIVE';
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

  const dash =
    (keys.ShiftLeft || keys.ShiftRight) &&
    me.energy > .05;

  me.energy = clamp(
    me.energy + (dash ? -.5 : .2) * dt,
    0,
    1
  );

  const speed =
    (
      keys.KeyW || dash
        ? 9 + me.parts.tail * 3
        : keys.KeyS
          ? -3
          : 0
    ) * (dash ? 1.8 : 1);

  p.addScaledVector(fwd, speed * dt);

  p.x = clamp(p.x, -R, R);
  p.z = clamp(p.z, -R, R);
  p.y = clamp(p.y, floorY(p.x, p.z) + s, 35);

  body.userData.tail.rotation.y =
    Math.sin(t * (speed ? 12 : 4)) * .4;

  for (const f of food) {
    if (f.position.distanceTo(p) < s + .5) {
      place(f, 45, p);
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

          if (
            goal.distanceTo(m.position) <
            k.size * 1.3
          ) {
            kill(prey);
          }
        }
      }

      if (
        c === boss &&
        m.position.distanceTo(beamAt) > 55
      ) {
        goal = beamAt;
      }
    } else {
      const threat =
        d < 10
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

    const low = floorY(
      m.position.x,
      m.position.z
    ) + k.size;

    if (m.position.y < low) {
      m.position.y = low;
      c.dir.y = Math.abs(c.dir.y);
    }

    if (m.position.y > 35) {
      c.dir.y = -Math.abs(c.dir.y);
    }

    m.lookAt(tmp.copy(m.position).add(c.dir));

    m.userData.tail.rotation.y =
      Math.sin(t * 8 + k.size) * .4;

    m.visible = d < 110;

    c.cd -= dt;

    if (d < (s + k.size) * 1.1) {
      if (me.bite <= 0) {
        me.bite = .5;

        hurt(
          c,
          8 + me.stage * 5 + me.parts.jaws * 7
        );
      }

      if (hunter && c.cd <= 0 && !c.dead) {
        c.cd = 1.2;

        me.hp -= k.dmg * (
          1 - me.parts.armour * .12
        );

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
      if (
        c.mesh.position.distanceTo(p) <
        8 + me.parts.zap * 3
      ) {
        hurt(c, me.parts.zap * 18);
      }
    }
  }

  flash.intensity *= .9;
  me.zapCd -= dt;
  me.bite -= dt;

  me.hp = Math.min(
    maxHp(),
    me.hp + 1.5 * dt
  );

  if (me.hp <= 0) {
    me.dna = Math.floor(me.dna / 2);
    me.hp = maxHp();
    body.position.set(0, 10, 0);

    if (!boss.dead) {
      spawn(boss);
    }

    say("You were eaten. Half your spare DNA didn't make it.");
  }

  const bd = boss.mesh.position.distanceTo(body.position);
  const next = STAGES[me.stage + 1];

  $('stage').textContent = STAGES[me.stage][0];

  $('hp').style.width =
    `${100 * me.hp / maxHp()}%`;

  $('dna').textContent =
    `${me.dna} DNA.${next ? ` ${next[1] - me.total} more to grow.` : ''} Dash ${Math.round(me.energy * 100)}%`;

  $('bounty').textContent =
    boss.dead
      ? 'Bounty claimed'
      : `Bounty: the red beam, ${Math.round(bd)} m`;

  $('boss').hidden = boss.dead || bd > 45;

  $('bosshp').style.width =
    `${Math.max(0, 100 * boss.hp / boss.k.hp)}%`;
}

function frame() {
  requestAnimationFrame(frame);

  const dt = Math.min(clock.getDelta(), .05);
  const t = clock.elapsedTime;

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

    camera.position.copy(p)
      .addScaledVector(fwd, -7 * s - 2);

    camera.position.y += 2 * s + .5;
  }

  camera.position.y = Math.max(
    camera.position.y,
    floorY(camera.position.x, camera.position.z) + .5
  );

  camera.lookAt(p);

  kelp.forEach((k, i) => {
    k.rotation.z = Math.sin(t + i) * .08;
  });

  renderer.render(scene, camera);
}

frame();
