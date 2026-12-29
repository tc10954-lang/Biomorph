// Visual upgrade layer. Loads after game.js and hooks into rendering.
(() => {
GEO.ball = new THREE.IcosahedronGeometry(1, 2); // smoother creatures from here on
for (const c of npcs) c.mesh.traverse(o => { if (o.isMesh && o.geometry.type === 'IcosahedronGeometry') o.geometry = GEO.ball; });
rebuild();

// ---------- Caustics ----------
// Rippling light on the seabed, drawn as an additive overlay that rides just
// above the terrain. Deliberately NOT a shader patch: patching the seabed
// material means a single compile failure takes the entire floor with it.
// Two drifting scales interfere, which is what reads as real caustics.
const causticLayers = [];
try {
const makeCausticTexture = (size, seed) => {
const c = document.createElement('canvas');
c.width = c.height = size;
const g = c.getContext('2d');
const img = g.createImageData(size, size);
const TAU = Math.PI * 2;
// Integer frequencies keep the tile seamless in both axes.
const waves = [
[1, 0, 1.00, seed],
[0, 1, 1.00, seed * 1.7],
[1, 1, 0.72, seed * 2.3],
[2, -1, 0.52, seed * 3.1],
[-1, 2, 0.46, seed * 4.7],
[3, 1, 0.30, seed * 5.9]
];
for (let y = 0; y < size; y++) {
for (let x = 0; x < size; x++) {
const u = x / size, v = y / size;
let s = 0;
for (let w = 0; w < waves.length; w++) {
const q = waves[w];
s += q[2] * Math.sin(TAU * (q[0] * u + q[1] * v) + q[3]);
}
// Sharpen the ridges into thin bright filaments.
const a = Math.pow(Math.max(0, 1 - Math.abs(s) * 0.62), 6);
const o = (y * size + x) * 4;
img.data[o] = 205; img.data[o + 1] = 255; img.data[o + 2] = 238;
img.data[o + 3] = Math.min(255, a * 255);
}
}
g.putImageData(img, 0, 0);
const t = new THREE.CanvasTexture(c);
t.wrapS = t.wrapT = THREE.RepeatWrapping;
t.center.set(.5, .5);
if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
return t;
};
// Low-resolution copy of the seabed: a soft glow does not need 240 segments,
// and this keeps the extra triangle cost negligible.
const cGeo = new THREE.PlaneGeometry(R * 2.25, R * 2.25, 96, 96).rotateX(-Math.PI / 2);
const cPos = cGeo.attributes.position;
for (let i = 0; i < cPos.count; i++) cPos.setY(i, floorY(cPos.getX(i), cPos.getZ(i)) + .25);
cGeo.computeVertexNormals();
const specs = [
{ repeat: 26, dx: .0090, dy: .0060, base: .30, pulse: .55, phase: 0, rot: 0 },
{ repeat: 17, dx: -.0062, dy: .0104, base: .20, pulse: .38, phase: 2.1, rot: .42 }
];
specs.forEach((s, i) => {
const tex = makeCausticTexture(256, 1.3 + i * 2.9);
tex.repeat.set(s.repeat, s.repeat);
tex.rotation = s.rot;
const m = new THREE.MeshBasicMaterial({
map: tex,
color: 0xcfffe9,
transparent: true,
opacity: s.base,
blending: THREE.AdditiveBlending,
depthWrite: false,
polygonOffset: true,
polygonOffsetFactor: -2,
polygonOffsetUnits: -2,
fog: true
});
const mesh = new THREE.Mesh(cGeo, m);
mesh.renderOrder = 2 + i;
mesh.frustumCulled = false;
scene.add(mesh);
causticLayers.push({ tex, mat: m, dx: s.dx, dy: s.dy, base: s.base, pulse: s.pulse, phase: s.phase });
});
} catch (e) { /* no shimmer is survivable; no seabed is not */ }

// Water that is bright above and dark below.
const water = { value: new THREE.Color(0x0a4358) };
const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 16), new THREE.ShaderMaterial({
side: THREE.BackSide, depthWrite: false, uniforms: { water },
vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
fragmentShader: 'uniform vec3 water; varying float h; void main() { vec3 c = h > 0. ? mix(water, water * 2.6 + .08, pow(max(h, 0.), .7)) : mix(water, water * .3, clamp(-h, 0., 1.)); gl_FragColor = vec4(c, 1.); }'
}));
dome.renderOrder = -1;
dome.frustumCulled = false;
scene.add(dome);
// Soft glows: one draw call per cloud.
const dotCanvas = document.createElement('canvas');
dotCanvas.width = dotCanvas.height = 64;
const g = dotCanvas.getContext('2d'), fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
fade.addColorStop(0, '#fff'); fade.addColorStop(.25, '#fff8'); fade.addColorStop(1, '#fff0');
g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
const dot = new THREE.CanvasTexture(dotCanvas);
function cloud(points, color, size, opacity) {
const geo = new THREE.BufferGeometry().setFromPoints(points);
const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, color, size, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
p.frustumCulled = false;
scene.add(p);
return p;
}
const plankton = cloud(food.map(f => f.position), 0xffdf70, 2.4, .7);
cloud(marks.filter(m => m[0] === 'vent').map(([, x, z]) => new THREE.Vector3(x, floorY(x, z) + 11.5, z)), 0xff6a20, 16, .8);
for (const coral of coralMats) {
const spots = scene.children.filter(o => o.isGroup && o.children.some(c => c.material === coral)).map(o => o.position.clone().setY(o.position.y + 2));
if (spots.length) cloud(spots, coral.color, 8, .28);
}
// Drifting marine snow that follows the camera.
const snow = cloud(Array.from({ length: 700 }, () => new THREE.Vector3(rand(-40, 40), rand(-25, 25), rand(-40, 40))), 0xc8fff4, .35, .5);
const lamp = new THREE.PointLight(0x8fffe0, .25, 16);
scene.add(lamp);
// Each region has its own water colour. Built once, not every frame.
const moods = { reef: 0x0c5a6e, kelp: 0x0d4a35, trench: 0x061a3a, lair: 0x35142c, ruins: 0x2e4a44, vents: 0x3a231f, east: 0x2a2560, giant: 0x1c4a26 };
const open = new THREE.Color(0x0a4358), target = new THREE.Color(), moodColours = {};
for (const name in moods) moodColours[name] = new THREE.Color(moods[name]);
const causticTint = new THREE.Color();
const wrap = (v, c, span) => c + ((((v - c + span) % (span * 2)) + span * 2) % (span * 2)) - span;
const draw = renderer.render.bind(renderer);
let last = performance.now(), elapsed = 0;
renderer.render = (view, cam) => {
if (view !== scene) return draw(view, cam);
const now = performance.now(), dt = Math.min((now - last) / 1000, .05);
last = now;
elapsed += dt;
target.copy(open);
for (const name in moodColours) {
const z = ZONES[name];
if (!z) continue;
const near = clamp(1.6 - Math.hypot(body.position.x - z.x, body.position.z - z.z) / z.r, 0, 1);
if (near) target.lerp(moodColours[name], near);
}
water.value.lerp(target, Math.min(1, dt * 1.5));
scene.fog.color.copy(water.value);
dome.position.copy(cam.position);
lamp.position.copy(body.position).y += 2;
// Caustics drift, breathe, and borrow a little of the region's colour.
if (causticLayers.length) {
causticTint.setHex(0xcfffe9).lerp(target, .16);
for (const L of causticLayers) {
L.tex.offset.x += L.dx * dt;
L.tex.offset.y += L.dy * dt;
L.mat.color.copy(causticTint);
L.mat.opacity = L.base * (.82 + .18 * Math.sin(elapsed * L.pulse + L.phase));
}
}
const pos = plankton.geometry.attributes.position;
food.forEach((f, i) => pos.setXYZ(i, f.position.x, f.position.y, f.position.z));
pos.needsUpdate = true;
const flakes = snow.geometry.attributes.position, c = cam.position;
for (let i = 0; i < flakes.count; i++)
flakes.setXYZ(i, wrap(flakes.getX(i) + dt * .4, c.x, 40), wrap(flakes.getY(i) - dt * .7, c.y, 25), wrap(flakes.getZ(i), c.z, 40));
flakes.needsUpdate = true;
draw(view, cam);
};
})();

// ---------- Marine Discovery Journal ----------
// Bootstrapped here, at the tail of the final script in the load order, so the
// world, ecosystem, map, editor and visual layer are all initialised first.
(() => {
if (window.__biomorphJournalBoot) return;
window.__biomorphJournalBoot = true;
const host = document.body || document.documentElement;
const link = document.createElement('link');
link.rel = 'stylesheet';
link.href = 'journal.css';
document.head.appendChild(link);
const script = document.createElement('script');
script.src = 'journal.js';
script.async = false;
host.appendChild(script);
const ecss = document.createElement('link');
ecss.rel = 'stylesheet';
ecss.href = 'evolution.css';
document.head.appendChild(ecss);
const escript = document.createElement('script');
escript.src = 'evolution.js';
escript.async = false;
host.appendChild(escript);
})();
