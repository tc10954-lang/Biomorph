// Visual upgrade layer. Loads after game.js and hooks into rendering.
(() => {
GEO.ball = new THREE.IcosahedronGeometry(1, 2); // smoother creatures from here on
for (const c of npcs) c.mesh.traverse(o => { if (o.isMesh && o.geometry.type === 'IcosahedronGeometry') o.geometry = GEO.ball; });
rebuild();
const time = { value: 0 };
// Rippling caustic light on the seabed and rocks.
const floor = scene.children.find(o => o.isMesh && o.material.vertexColors);
for (const m of [floor.material, rockMat, darkRockMat]) {
m.onBeforeCompile = s => {
s.uniforms.uTime = time;
s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex> vec4 wp = vec4(transformed, 1.); #ifdef USE_INSTANCING wp = instanceMatrix * wp; #endif vW = (modelMatrix * wp).xyz;`);
s.fragmentShader = 'uniform float uTime; varying vec3 vW;\n' + s.fragmentShader.replace('#include <fog_fragment>', `vec2 q = vW.xz * .28; float w = sin(q.x + sin(q.y * 1.3 + uTime * .8)) + sin(q.y + sin(q.x * 1.7 - uTime)); gl_FragColor.rgb += vec3(.35, .75, .65) * pow(max(0., 1. - abs(w)), 5.) * .1; #include <fog_fragment>`);
};
m.customProgramCacheKey = () => 'caustic';
m.needsUpdate = true;
}
// Water that is bright above and dark below.
const water = { value: new THREE.Color(0x0a4358) };
const dome = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 16), new THREE.ShaderMaterial({
side: THREE.BackSide, depthWrite: false, uniforms: { water },
vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
fragmentShader: 'uniform vec3 water; varying float h; void main() { vec3 c = h > 0. ? mix(water, water * 2.6 + .08, pow(h, .7)) : mix(water, water * .3, -h); gl_FragColor = vec4(c, 1.); }'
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
// Each region has its own water colour.
const moods = { reef: 0x0c5a6e, kelp: 0x0d4a35, trench: 0x061a3a, lair: 0x35142c, ruins: 0x2e4a44, vents: 0x3a231f, east: 0x2a2560, giant: 0x1c4a26 };
const open = new THREE.Color(0x0a4358), target = new THREE.Color();
const wrap = (v, c, span) => c + ((((v - c + span) % (span * 2)) + span * 2) % (span * 2)) - span;
const draw = renderer.render.bind(renderer);
let last = performance.now();
renderer.render = (view, cam) => {
if (view !== scene) return draw(view, cam);
const now = performance.now(), dt = Math.min((now - last) / 1000, .05);
last = now;
time.value += dt;
target.copy(open);
for (const [name, colour] of Object.entries(moods)) {
const z = ZONES[name], near = clamp(1.6 - Math.hypot(body.position.x - z.x, body.position.z - z.z) / z.r, 0, 1);
if (near) target.lerp(new THREE.Color(colour), near);
}
water.value.lerp(target, Math.min(1, dt * 1.5));
scene.fog.color.copy(water.value);
dome.position.copy(cam.position);
lamp.position.copy(body.position).y += 2;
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
// Nothing above this line is modified, and index.html script order is untouched.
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
})();
