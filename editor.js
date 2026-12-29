// Evolution Lab: build, paint, shape and test. Existing click-to-attach workflow is retained.
const CATALOG = {
  eye:['Eye',5,0,'Improves awareness'],jaw:['Jaw',10,0,'Stronger bite'],fin:['Fin',8,0,'Sharper turning'],tail:['Tail',12,0,'Faster swimming'],
  dorsal:['Dorsal fin',9,0,'Decorative / stabilising'],pectoral:['Pectoral fin',10,0,'Better manoeuvring'],fan:['Fan tail',16,0,'Swimming control'],eelTail:['Eel tail',15,0,'Flexible movement'],
  spike:['Spike',15,1,'Hurts attackers'],armour:['Armour plate',18,1,'Reduces damage'],tentacle:['Tentacle',18,1,'Longer reach'],lure:['Glow lure',25,1,'Attracts prey'],toxin:['Toxin sac',30,1,'Poison bite'],zap:['Electric organ',40,1,'F to zap'],
  horn:['Horn',12,1,'Decorative / defensive'],whisker:['Whiskers',8,0,'Sensory detail'],gills:['External gills',14,1,'Decorative detail'],frill:['Frill',13,1,'Decorative detail']
};
const SWATCHES=[0x4df0b5,0xff6f91,0xffb13d,0x8d83ef,0x4aa8ff,0xd9f24a,0xf2eee0,0x18344f,0xff5c36,0x9bdbd0,0xb16be0,0x22252c];
const design={len:1,girth:1,colour:SWATCHES[0],accent:0xffb13d,pattern:'none',finish:'smooth',parts:[{id:'eye',u:[.5,.45,.74]},{id:'fin',u:[.995,-.1,0]},{id:'tail',u:[0,0,-1]}]};
function statsOf(d,stage){const n=id=>d.parts.filter(p=>p.id===id).length;return{speed:Math.max(4,8+n('tail')*2.5+n('fan')*1.7+n('eelTail')*1.2+(d.len-1)*4-(d.girth-1)*4-n('armour')*.3),turn:Math.max(.5,1+n('fin')*.15+n('pectoral')*.12-(d.len-1)*.5),hp:Math.round(60+stage*40+n('armour')*18+(d.girth-1)*60+(d.len-1)*30),guard:Math.min(.5,n('armour')*.07),bite:6+stage*5+n('jaw')*7,fog:Math.max(.006,.012-n('eye')*.0015),thorns:n('spike')*4,reach:n('tentacle')*.35,lure:n('lure'),tox:n('toxin')*5,zap:n('zap')}}
const lab=new THREE.Scene();lab.background=new THREE.Color(0x06222e);const labLight=new THREE.DirectionalLight(0xffffff,1);labLight.position.set(3,5,4);lab.add(labLight,new THREE.HemisphereLight(0xbdf6ff,0x2a1c44,1));
const orbit={yaw:.9,pitch:.3};let preview,tool='eye',drag=null,selected=-1,hpShare=1,mode='build',history=[],future=[];
const cloneDesign=()=>JSON.parse(JSON.stringify(design));
function remember(){history.push(cloneDesign());if(history.length>40)history.shift();future.length=0;}
function restore(d){Object.assign(design,JSON.parse(JSON.stringify(d)));refresh();}
function undo(){if(!history.length)return;future.push(cloneDesign());restore(history.pop());}
function redo(){if(!future.length)return;history.push(cloneDesign());restore(future.pop());}
const slots=()=> (window.BIOMORPH_EVOLUTION ? window.BIOMORPH_EVOLUTION.slots() : ([6,12,20][me.stage]||20));
function rebuildPreview(){if(preview){lab.remove(preview);preview.traverse(o=>{if(o.geometry&&o.geometry!==GEO.ball&&o.geometry!==GEO.lowBall&&o.geometry!==GEO.cone)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}});}preview=buildCreature(design);lab.add(preview);}
function panelMarkup(){return `
 <div class="lab-tabs"><button data-mode="build">BUILD</button><button data-mode="paint">PAINT</button><button data-mode="shape">SHAPE</button><button data-mode="test">TEST</button></div>
 <div id="labinfo"></div>
 <section class="lab-page" data-page="build">
  <p class="lab-help">Choose a part, then click the creature to attach it. Drag empty space to rotate.</p>
  <div class="lab-actions"><button data-action="undo">↶ Undo</button><button data-action="redo">↷ Redo</button><button data-action="duplicate">Duplicate</button><button data-action="mirror">Mirror</button><button data-id="cut">Remove</button></div>
  <div class="lab-section-title">ANATOMY</div><div class="lab-parts">${Object.entries(CATALOG).map(([id,[name,cost,stage,effect]])=>`<button data-id="${id}">${name}<small>${cost} DNA · ${effect}</small></button>`).join('')}</div>
  <div class="lab-section-title">SELECTED PART</div><div id="part-controls"><p>Select a part on your creature to adjust it.</p></div>
 </section>
 <section class="lab-page" data-page="paint" hidden>
  <div class="lab-section-title">BASE COLOUR</div><div class="lab-swatches">${SWATCHES.map(c=>`<button class="swatch" data-colour="${c}" style="background:#${c.toString(16).padStart(6,'0')}" aria-label="Base colour"></button>`).join('')}</div>
  <label>Accent colour<input type="color" data-colour-input="accent" value="#ffb13d"></label>
  <div class="lab-section-title">PATTERN</div><div class="lab-options">${[['none','Plain'],['stripes','Stripes'],['spots','Spots'],['bands','Bands'],['rings','Rings'],['mottled','Mottled'],['gradient','Gradient']].map(([v,n])=>`<button data-pattern="${v}">${n}</button>`).join('')}</div>
  <div class="lab-section-title">SURFACE FINISH</div><div class="lab-options">${[['smooth','Smooth'],['scales','Scales'],['armoured','Plated'],['speckles','Speckled'],['glossy','Glossy'],['pearlescent','Pearlescent'],['translucent','Translucent']].map(([v,n])=>`<button data-finish="${v}">${n}</button>`).join('')}</div>
 </section>
 <section class="lab-page" data-page="shape" hidden>
  ${[['len','Body length',.65,1.9],['girth','Body girth',.6,1.7]].map(([id,n,min,max])=>`<label>${n}<input type="range" data-shape="${id}" min="${min}" max="${max}" step="0.025" value="${design[id]}"></label>`).join('')}
  <p class="lab-help">Body proportions affect your creature's movement and health. More sculpting controls can be added as the body mesh evolves.</p>
 </section>
 <section class="lab-page" data-page="test" hidden>
  <p>Preview your creature swimming in the Evolution Lab. Its current biological statistics are shown above.</p>
  <div class="lab-section-title">CREATURE PROFILE</div><label>Name<input id="creature-name" maxlength="24" placeholder="Unnamed species"></label>
  <button data-action="save">Save creature</button><button data-action="load">Load saved creature</button><button data-action="export">Export design</button><button data-action="import">Import design</button>
  <p class="lab-help">Saved locally in this browser. Export gives you a portable design code.</p>
 </section>`;}
function openLab(){hpShare=me.hp/maxHp();document.exitPointerLock?.();document.body.classList.add('editing');$('editor').hidden=false;$('lab').innerHTML=panelMarkup();mode='build';selected=-1;refresh();}
function closeLab(){if(!document.body.classList.contains('editing'))return;document.body.classList.remove('editing');camera.clearViewOffset();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();$('editor').hidden=true;rebuild();me.hp=Math.min(maxHp(),hpShare*maxHp());}
function refresh(skipPartControls=false){if(!preview){rebuildPreview();}else rebuildPreview();const s=statsOf(design,me.stage);const info=$('labinfo');if(info)info.innerHTML=`<strong>${me.dna} DNA</strong> · ${design.parts.length}/${slots()} parts<br>Speed ${s.speed.toFixed(1)} · Turn ${s.turn.toFixed(2)} · Health ${s.hp}<br>Bite ${s.bite} · Guard ${Math.round(s.guard*100)}% · Spikes ${s.thorns} · Poison ${s.tox}`;
 document.querySelectorAll('#lab [data-id]').forEach(b=>{b.classList.toggle('on',b.dataset.id===tool);b.disabled=b.dataset.id!=='cut'&&me.stage<(CATALOG[b.dataset.id]?.[2]||0);});
 document.querySelectorAll('#lab [data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode));document.querySelectorAll('#lab [data-page]').forEach(p=>p.hidden=p.dataset.page!==mode);
 document.querySelectorAll('#lab [data-pattern]').forEach(b=>b.classList.toggle('on',b.dataset.pattern===design.pattern));document.querySelectorAll('#lab [data-finish]').forEach(b=>b.classList.toggle('on',b.dataset.finish===design.finish));
 const pc=$('part-controls');if(pc&&!skipPartControls){const p=design.parts[selected];pc.innerHTML=p?`<label>Horizontal position<input type="range" data-part="u0" min="-1" max="1" step=".02" value="${p.u[0]}"></label><label>Vertical position<input type="range" data-part="u1" min="-1" max="1" step=".02" value="${p.u[1]}"></label><label>Depth position<input type="range" data-part="u2" min="-1" max="1" step=".02" value="${p.u[2]}"></label><label>Rotation<input type="range" data-part="rotation" min="-180" max="180" value="${p.rotation||0}"></label><label>Width<input type="range" data-part="sx" min=".25" max="2.5" step=".05" value="${p.sx||1}"></label><label>Height<input type="range" data-part="sy" min=".25" max="2.5" step=".05" value="${p.sy||1}"></label><label>Depth<input type="range" data-part="sz" min=".25" max="2.5" step=".05" value="${p.sz||1}"></label>`:'<p>Select a part on your creature to adjust it.</p>';}
}
function labRender(t){const far=5+3*Math.max(design.len,design.girth),flat=Math.cos(orbit.pitch);camera.clearViewOffset();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();camera.position.set(Math.sin(orbit.yaw)*flat,Math.sin(orbit.pitch),Math.cos(orbit.yaw)*flat).multiplyScalar(far);camera.lookAt(0,0,0);wiggle(preview,t*3);renderer.render(lab,camera);}
function selectOrPlace(e){const rect=renderer.domElement.getBoundingClientRect(),ndc=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera);
 if(tool==='cut'){const hit=ray.intersectObject(preview,true).find(h=>h.object.userData.index!==undefined);if(!hit)return;remember();const idx=hit.object.userData.index;const part=design.parts.splice(idx,1)[0];me.dna+=part.paid||0;selected=-1;refresh();return;}
 const partHit=ray.intersectObject(preview,true).find(h=>h.object.userData.index!==undefined);if(partHit){selected=partHit.object.userData.index;refresh();return;}
 const hit=ray.intersectObject(preview.userData.body)[0];if(!hit)return;const [,cost,stage]=CATALOG[tool]||[];if(!cost)return;if(me.stage<stage)return;if(me.dna<cost)return say('Not enough DNA. Go and eat something.');if(design.parts.length>=slots())return say('No free slots. Evolve or remove a part.');remember();const r=radii(design),u=new THREE.Vector3(hit.point.x/r[0],hit.point.y/r[1],hit.point.z/r[2]).normalize();design.parts.push({id:tool,u:u.toArray(),paid:cost,mirror:Math.abs(u.x)>.015});me.dna-=cost;selected=design.parts.length-1;refresh();}
function action(a){if(a==='undo')undo();if(a==='redo')redo();if(a==='duplicate'&&selected>=0){remember();const p=JSON.parse(JSON.stringify(design.parts[selected]));p.u[0]=Math.max(-1,Math.min(1,p.u[0]+.12));design.parts.push(p);selected=design.parts.length-1;refresh();}if(a==='mirror'&&selected>=0){remember();design.parts[selected].mirror=design.parts[selected].mirror===false;refresh();}if(a==='save'){const data={...cloneDesign(),name:$('creature-name')?.value||'Unnamed species'};localStorage.setItem('biomorph-creature',JSON.stringify(data));say('Creature saved in this browser.');}if(a==='load'){try{const d=JSON.parse(localStorage.getItem('biomorph-creature'));if(d){remember();Object.assign(design,d);$('creature-name').value=d.name||'';refresh();}}catch(e){say('Could not load that saved design.');}}if(a==='export'){const code=btoa(unescape(encodeURIComponent(JSON.stringify(cloneDesign()))));prompt('Copy your creature design code:',code);}if(a==='import'){const code=prompt('Paste a creature design code:');if(code)try{const d=JSON.parse(decodeURIComponent(escape(atob(code))));if(!Array.isArray(d.parts)||d.parts.length>20)throw Error();remember();Object.assign(design,d);refresh();}catch(e){say('That design code is invalid.');}}}
const labBox=document.getElementById('lab');
labBox.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.mode){mode=b.dataset.mode;refresh();return;}if(b.dataset.action){action(b.dataset.action);return;}if(b.dataset.id){tool=b.dataset.id;refresh();return;}if(b.dataset.colour){remember();design.colour=+b.dataset.colour;refresh();return;}if(b.dataset.pattern){remember();design.pattern=b.dataset.pattern;refresh();return;}if(b.dataset.finish){remember();design.finish=b.dataset.finish;refresh();}});
labBox.addEventListener('input',e=>{const t=e.target;if(t.dataset.shape){design[t.dataset.shape]=+t.value;refresh();}else if(t.dataset.colourInput){design[t.dataset.colourInput]=parseInt(t.value.slice(1),16);refresh();}else if(t.dataset.part&&selected>=0){remember();const p=design.parts[selected],k=t.dataset.part;if(k.startsWith('u'))p.u[+k.slice(1)]=+t.value;else p[k]=+t.value;refresh(true);}});
addEventListener('pointerdown',e=>{if(e.button===0&&document.body.classList.contains('editing')&&e.target===renderer.domElement)drag={x:e.clientX,y:e.clientY,moved:0};});
addEventListener('pointermove',e=>{if(!drag)return;drag.moved+=Math.abs(e.movementX)+Math.abs(e.movementY);orbit.yaw-=e.movementX*.01;orbit.pitch=Math.max(-1.35,Math.min(1.35,orbit.pitch+e.movementY*.01));});
addEventListener('pointerup',e=>{if(drag&&drag.moved<7)selectOrPlace(e);drag=null;});
