// Illustrated world map, painted from what is really in the ocean.
let mapOpen = false, wasPaused = true, mapTimer, chart;
const SIZE = 1500, at = v => (v + R) / (2 * R) * SIZE;

function paintChart() {
  chart = document.createElement('canvas');
  chart.width = chart.height = SIZE;
  const g = chart.getContext('2d'), N = 500, img = g.createImageData(N, N);
  const stops = [[-32, 8, 30, 58], [-24, 16, 72, 104], [-18, 34, 124, 138], [-13, 112, 176, 154], [-7, 222, 205, 150]];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N * 2 * R - R, z = j / N * 2 * R - R, h = floorY(x, z);
    let k = 1;
    while (k < stops.length - 1 && h > stops[k][0]) k++;
    const a = stops[k - 1], b = stops[k], f = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    const light = 1 + clamp((h - floorY(x - 4, z - 4)) * .28, -.3, .3);
    const line = Math.floor(h / 3) !== Math.floor(floorY(x + 1.2, z + 1.2) / 3) ? .82 : 1;
    const grain = .96 + Math.random() * .08, o = (j * N + i) * 4;
    for (let c = 0; c < 3; c++) img.data[o + c] = (a[c + 1] + (b[c + 1] - a[c + 1]) * f) * light * line * grain;
    img.data[o + 3] = 255;
  }
  const small = document.createElement('canvas');
  small.width = small.height = N;
  small.getContext('2d').putImageData(img, 0, 0);
  g.drawImage(small, 0, 0, SIZE, SIZE);

  const blob = (x, y, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const poly = (colour, pts) => { g.fillStyle = colour; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
  for (const q of Object.values(ZONES)) {
    const x = at(q.x), y = at(q.z), r = q.r / R * SIZE * .65, wash = g.createRadialGradient(x, y, 0, x, y, r);
    wash.addColorStop(0, q.colour + '55'); wash.addColorStop(1, q.colour + '00');
    blob(x, y, r, wash);
  }
  for (const o of solids) {
    const x = at(o.p.x), y = at(o.p.z), r = o.r * SIZE / R / 2;
    blob(x + 4, y + 5, r, '#02101855'); blob(x, y, r, '#526a74'); blob(x - r * .25, y - r * .3, r * .55, '#8aa0a2');
  }
  for (const item of scene.children) {
    const part = item.isGroup && item.children.find(c => coralMats.includes(c.material));
    if (!part) continue;
    const x = at(item.position.x), y = at(item.position.z), colour = part.material.color.getStyle();
    for (let i = 0; i < 6; i++) blob(x + Math.cos(i * 1.05) * 7, y + Math.sin(i * 1.05) * 7, 4.5, colour);
    blob(x, y, 5, '#fff3d6');
  }
  g.lineCap = 'round'; g.lineWidth = 3;
  for (const w of kelpPlants) {
    const x = at(w.position.x), y = at(w.position.z);
    for (const [dx, colour] of [[-6, '#1f6b45'], [5, '#8fd66a']]) {
      g.strokeStyle = colour; g.beginPath(); g.moveTo(x + dx, y + 8); g.bezierCurveTo(x + dx - 7, y, x + dx + 7, y - 6, x + dx, y - 15); g.stroke();
    }
  }
  for (const [kind, wx, wz] of marks) {
    const x = at(wx), y = at(wz);
    if (kind === 'pillar') {
      g.fillStyle = '#0005'; g.fillRect(x - 4, y - 6, 16, 26);
      g.fillStyle = '#e6dfb8'; g.fillRect(x - 8, y - 16, 16, 28); g.fillRect(x - 12, y - 21, 24, 6);
    } else {
      poly('#3a2b33', [[x - 20, y + 14], [x, y - 18], [x + 20, y + 14]]);
      blob(x, y - 16, 7, '#ff8a3d'); blob(x + 5, y - 29, 5, '#ffd27a99');
    }
  }
  const wx = at(78), wy = at(-82);
  poly('#6b4a35', [[wx - 36, wy - 4], [wx + 38, wy - 14], [wx + 24, wy + 14], [wx - 24, wy + 16]]);
  g.strokeStyle = '#e9d9b0'; g.beginPath(); g.moveTo(wx, wy - 4); g.lineTo(wx + 10, wy - 48); g.stroke();
  poly('#e9d9b0', [[wx + 10, wy - 46], [wx + 30, wy - 28], [wx + 7, wy - 26]]);
  for (const [cx, cz] of [[-104, -62], [105, 72]]) { blob(at(cx), at(cz), 24, '#7b8f91'); blob(at(cx), at(cz) + 5, 15, '#04131d'); }
}

function initMap() {
  const box = document.createElement('div'), view = document.createElement('canvas'), open = document.createElement('button');
  box.id = 'map'; box.hidden = true;
  box.innerHTML = '<p>Scroll to zoom, drag to pan, click a discovered place to travel. M or Esc closes.</p>';
  box.append(view);
  document.body.append(box);
  open.textContent = 'World map (M)'; open.className = 'secondary-button';
  $('start').append(open);
  let zoom = 1, cx = SIZE / 2, cy = SIZE / 2, drag;
  const scale = () => Math.min(view.width, view.height) / SIZE * zoom;
  const screen = (x, z) => [view.width / 2 + (at(x) - cx) * scale(), view.height / 2 + (at(z) - cy) * scale()];
  const draw = () => {
    const c = view.getContext('2d'), s = scale();
    c.fillStyle = '#04131d'; c.fillRect(0, 0, view.width, view.height);
    c.drawImage(chart, view.width / 2 - cx * s, view.height / 2 - cy * s, SIZE * s, SIZE * s);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const label = (text, x, y, colour) => {
      c.font = '700 14px Georgia, serif';
      const w = c.measureText(text).width + 20;
      c.fillStyle = '#04131dd9'; c.fillRect(x - w / 2, y - 12, w, 24);
      c.fillStyle = colour; c.fillRect(x - w / 2, y + 10, w, 2);
      c.fillStyle = '#fff7e0'; c.fillText(text, x, y);
    };
    for (const q of Object.values(ZONES)) {
      const [x, y] = screen(q.x, q.z), r = q.r / (2 * R) * SIZE * s * 1.3;
      if (!q.seen) {
        const fog = c.createRadialGradient(x, y, 0, x, y, r);
        fog.addColorStop(0, '#071a27'); fog.addColorStop(.65, '#071a27f2'); fog.addColorStop(1, '#071a2700');
        c.fillStyle = fog; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
      label(q.seen ? q.name : 'Uncharted', x, y - r * .45, q.seen ? q.colour : '#6b8794');
    }
    if (!boss.dead) {
      const [x, y] = screen(boss.mesh.position.x, boss.mesh.position.z);
      c.font = '30px serif'; c.fillStyle = '#ff3b66'; c.fillText('☠', x, y);
      label('Bounty', x, y + 26, '#ff3b66');
    }
    const [px, py] = screen(body.position.x, body.position.z);
    c.save(); c.translate(px, py); c.rotate(-me.yaw);
    c.fillStyle = '#4df0b5'; c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 15); c.lineTo(10, -10); c.lineTo(0, -4); c.lineTo(-10, -10); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.fillStyle = '#fff7e0'; c.font = '700 16px Georgia, serif'; c.fillText('N', view.width - 30, 18);
    c.beginPath(); c.moveTo(view.width - 30, 30); c.lineTo(view.width - 23, 56); c.lineTo(view.width - 37, 56); c.fill();
  };
  const toggle = () => {
    if (!$('editor').hidden) return;
    mapOpen = !mapOpen; box.hidden = !mapOpen;
    if (!mapOpen) {
      clearInterval(mapTimer); paused = wasPaused; drag = null;
      if (!paused) lock();
      return;
    }
    wasPaused = paused; paused = true; document.exitPointerLock();
    if (!chart) paintChart();
    view.width = innerWidth - 32; view.height = innerHeight - 90;
    zoom = 1; cx = cy = SIZE / 2;
    draw(); mapTimer = setInterval(draw, 100);
  };
  open.onclick = toggle;
  addEventListener('keydown', e => { if (!e.repeat && (e.code === 'KeyM' || (e.code === 'Escape' && mapOpen))) toggle(); });
  view.onwheel = e => { e.preventDefault(); zoom = clamp(zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 1, 4); draw(); };
  view.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; view.setPointerCapture(e.pointerId); };
  view.onpointermove = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    cx = clamp(cx - dx / scale(), 0, SIZE); cy = clamp(cy - dy / scale(), 0, SIZE);
    draw();
  };
  view.onpointerup = e => {
    const clicked = drag && drag.moved < 6;
    drag = null;
    if (!clicked) return;
    const box = view.getBoundingClientRect(), mx = e.clientX - box.left, my = e.clientY - box.top;
    const to = Object.values(ZONES).find(q => { const [x, y] = screen(q.x, q.z); return q.seen && Math.hypot(mx - x, my - y) < q.r / (2 * R) * SIZE * scale(); });
    if (!to) return;
    body.position.set(to.x, floorY(to.x, to.z) + 14, to.z);
    toggle();
  };
}
