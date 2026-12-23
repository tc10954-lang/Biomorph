// BIOMORPH creature construction. Anatomy stays data-driven so saved designs remain portable.
const matCache = new Map();
const GEO = {
  ball: new THREE.IcosahedronGeometry(1, 2),
  lowBall: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 7).translate(0, .5, 0),
  fin: new THREE.SphereGeometry(.1, 8, 6)
};
const radii = d => [.7 * (d.girth || 1), .65 * (d.girth || 1), 1.1 * (d.len || 1)];
const UP = new THREE.Vector3(0, 1, 0);

function skinTexture(d) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  const base = '#' + (d.colour || 0x4df0b5).toString(16).padStart(6, '0');
  const accent = '#' + (d.accent || 0xffb13d).toString(16).padStart(6, '0');
  x.fillStyle = base; x.fillRect(0, 0, c.width, c.height);
  const pattern = d.pattern || 'none';
  x.fillStyle = accent; x.strokeStyle = accent;
  if (pattern === 'stripes' || pattern === 'bands') {
    for (let i = -256; i < 768; i += pattern === 'bands' ? 105 : 48) {
      x.save(); x.translate(i, 0); if (pattern === 'stripes') x.rotate(.22);
      x.globalAlpha = .78; x.fillRect(0, -100, pattern === 'bands' ? 36 : 17, 460); x.restore();
    }
  } else if (pattern === 'spots' || pattern === 'rings') {
    for (let y = 18; y < 270; y += 39) for (let xx = 15 + (y % 2) * 22; xx < 530; xx += 48) {
      x.globalAlpha = .82; x.beginPath(); x.arc(xx, y, pattern === 'rings' ? 11 : 7, 0, Math.PI * 2);
      if (pattern === 'rings') { x.lineWidth = 4; x.stroke(); } else x.fill();
    }
  } else if (pattern === 'mottled') {
    for (let i = 0; i < 240; i++) { const q = n => (Math.sin(i * (n * 12.9898 + 78.233)) * 43758.5453) % 1; const a = Math.abs(q(1)), b = Math.abs(q(2)), c = Math.abs(q(3)); x.globalAlpha = .12 + c * .25; x.beginPath(); x.ellipse(a*512,b*256,8+c*25,4+a*15,b*3,0,7); x.fill(); }
  } else if (pattern === 'gradient') {
    const g = x.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, accent); g.addColorStop(.48, base); g.addColorStop(1, '#071b35'); x.fillStyle = g; x.fillRect(0,0,512,256);
  }
  if (d.finish === 'scales' || d.finish === 'armoured') {
    x.globalAlpha = d.finish === 'scales' ? .24 : .42; x.strokeStyle = d.finish === 'scales' ? '#ffffff' : '#071b35'; x.lineWidth = 2;
    for (let y=0;y<256;y+=18) for(let xx=0;xx<512;xx+=24){ x.beginPath(); x.arc(xx+(y%36?12:0),y,12,Math.PI,0); x.stroke(); }
  } else if (d.finish === 'speckles') {
    x.fillStyle = '#ffffff'; for(let i=0;i<950;i++){x.globalAlpha=Math.random()*.35;x.fillRect(Math.random()*512,Math.random()*256,1.5,1.5);}
  }
  const tex = new THREE.CanvasTexture(c); if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; return tex;
}
function bodyMaterial(d) {
  const tex = skinTexture(d);
  const rough = d.finish === 'glossy' ? .2 : d.finish === 'translucent' ? .38 : .72;
  return new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: rough, metalness: d.finish === 'pearlescent' ? .42 : 0, transparent: d.finish === 'translucent', opacity: d.finish === 'translucent' ? .78 : 1 });
}
const partColour = (d, part) => part.colour || d.colour || 0x4df0b5;
const SHAPES = {
  eye: (a) => { a('ball',0xfff3d6,.05,.19); a('ball',0x061018,.2,.095); },
  jaw: a => a('cone',0xffe3c5,0,.13,.62,.13),
  fin: (a,s) => a('cone',s,0,.07,.95,.48),
  dorsal: (a,s) => a('cone',s,0,.08,.85,.34),
  pectoral: (a,s) => a('cone',s,0,.08,.65,.42),
  fan: (a,s) => { for(let i=-2;i<=2;i++) a('cone',s,0,.055,.9,.22,0,i*.19); },
  tail: (a,s) => { a('cone',s,0,.3,1,.3); a('ball',s,1.12,.12,.38,.62); },
  eelTail: (a,s) => { for(let i=0;i<4;i++) a('ball',s,i*.25,.12-i*.018,.28-i*.045,.28-i*.045); },
  spike: a => a('cone',0xfff3d6,0,.09,.72,.09),
  horn: a => a('cone',0xe9e2d1,0,.11,.8,.11),
  armour: a => a('ball',0x8a6bff,0,.38,.14,.38),
  tentacle: (a,s) => { for(let i=0;i<5;i++) a('ball',s,.15+i*.27,.18-i*.025); },
  whisker: (a,s) => { for(let i=0;i<3;i++) a('ball',s,.1+i*.22,.035,.035,.32); },
  lure: (a,s) => { a('cone',s,0,.05,.9); a('ball',0xfff27a,.95,.17,.17,.17,1); },
  toxin: a => a('ball',0x9dff3d,.08,.25,.2,.25,.5),
  zap: a => a('ball',0x5cf6ff,.05,.2,.2,.2,1),
  gills: (a,s) => { for(let i=0;i<3;i++) a('ball',s,0,.06,.23,.045,0,0,i*.13); },
  frill: (a,s) => { for(let i=0;i<5;i++) a('cone',s,0,.045,.42,.12,0,0,i*.16); }
};
function buildCreature(d) {
  const g = new THREE.Group(), r = radii(d);
  const body = new THREE.Mesh(GEO.ball, bodyMaterial(d)); body.scale.set(...r); body.userData.isCreatureBody = true; g.add(body);
  g.userData = { body, wag: [], partNodes: [] };
  (d.parts || []).forEach((part,index) => {
    const sides = part.mirror === false || Math.abs(part.u[0]) < .015 ? [1] : [1,-1];
    for (const side of sides) {
      const u = new THREE.Vector3(part.u[0]*side,part.u[1],part.u[2]).normalize();
      const holder = new THREE.Group(), inner = new THREE.Group();
      holder.position.set(u.x*r[0],u.y*r[1],u.z*r[2]);
      holder.quaternion.setFromUnitVectors(UP,new THREE.Vector3(u.x/r[0],u.y/r[1],u.z/r[2]).normalize());
      holder.rotation.y += (part.rotation || 0) * Math.PI/180;
      holder.scale.set(part.sx || 1,part.sy || 1,part.sz || 1);
      holder.add(inner); holder.userData.partIndex=index; g.add(holder); g.userData.partNodes.push(holder);
      const shape = SHAPES[part.id] || SHAPES.fin;
      shape((geo,colour,height,x,y=x,z=x,glow=0,rx=0,rz=0)=>{
        const m = new THREE.Mesh(GEO[geo] || GEO.ball, new THREE.MeshStandardMaterial({color:colour,roughness:.48,emissive:colour,emissiveIntensity:glow}));
        m.position.set(rx,height,rz); m.scale.set(x,y,z); m.userData.index=index; inner.add(m);
      }, partColour(d,part));
      if(['tail','eelTail','tentacle','fan'].includes(part.id)) g.userData.wag.push(inner);
    }
  });
  return g;
}
const wiggle = (c,phase) => { if(c && c.userData && c.userData.wag) c.userData.wag.forEach((w,i)=>w.rotation.z=Math.sin(phase+i)*.35); };
const SPOTS = {
  eye:[[.5,.45,.74]],fin:[[1,-.1,0]],tail:[[0,0,-1],[.5,0,-.87]],jaw:[[.25,-.3,.92],[.45,-.3,.84],[.15,-.6,.78]],
  armour:[[0,.9,.4],[0,1,-.2],[0,.8,-.6]],spike:[[0,1,0],[.7,.7,0],[.7,.6,-.4]]
};
function makeCreature(colour,c={}) {
  const want={eye:1,fin:1,tail:1+(c.tail>1),jaw:c.jaws||0,armour:c.armour||0,spike:c.spikes||0};
  const parts=Object.entries(want).flatMap(([id,n])=>(SPOTS[id]||[]).slice(0,n).map(u=>({id,u:new THREE.Vector3(...u).normalize().toArray()})));
  return buildCreature({len:1,girth:1,colour,parts});
}
