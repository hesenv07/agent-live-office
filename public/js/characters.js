// Human characters: CC0 rigged GLB (Quaternius) + AnimationMixer + procedural sit/type/coffee/wave.
// v4: all staff are male; only founder + Chief of Staff in Executive; idle permanent staff now and then go to the kitchen (tea/coffee)
// or the WC and come back; the cleaner roams the office mopping floors; the secretary is in the front room. Click → character
// turns to the camera and waves.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { person } from './assets.js';
import { findBones, applyPose } from './pose.js';
import { DEPT, ROOMS, PLACES, ENTRANCE, LOBBY, EPHEMERAL, SPECIAL_PERSONAS, SKIN, HAIR, OUTFIT, OUTFIT_ROLES, seatsFor, overflowSpots, maleModel } from './layout.js';
import { hash, esc, STATUS } from './util.js';
import { Trips } from './trips.js';
import { OFFICE } from './office-config.js';

const WALK_SPEED = 1.5;
const SCALE = 1.2;
const SEAT_H = 0.52;
const WAVE_DUR = 3.2;
const tmpV = new THREE.Vector3(); const tmpQ = new THREE.Quaternion();
const clipBy = (anims, name) => anims.find((a) => a.name.split('|').pop() === name);
const lerp = (a, b, k) => a + (b - a) * k;
const angDiff = (a, b) => ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const angLerp = (a, b, k) => a + angDiff(a, b) * k;

let BLOB = null;
function blobTex() {
  if (BLOB) return BLOB;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.2)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  BLOB = new THREE.CanvasTexture(c); return BLOB;
}

function headProp(kind, color) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.4, metalness: 0.3 });
  const acc = new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.15 });
  if (kind === 'glasses') {
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 18), dark); rim.position.set(s * 0.055, 0, 0); g.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.25, roughness: 0.05 })); lens.position.set(s * 0.055, 0, 0.001); g.add(lens);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.16), dark); arm.position.set(s * 0.1, 0, -0.08); g.add(arm);
    }
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.008), dark));
  } else if (kind === 'headset' || kind === 'headphones') {
    const big = kind === 'headphones';
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, big ? 0.022 : 0.012, 8, 24, Math.PI), big ? acc : dark); band.position.set(0, 0.04, -0.07); g.add(band);
    for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.07 : 0.045, big ? 0.07 : 0.045, big ? 0.05 : 0.035, 16), big ? dark : acc); cup.rotation.z = Math.PI / 2; cup.position.set(s * 0.175, 0.03, -0.07); g.add(cup); }
    if (!big) {
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.17, 6), dark); boom.rotation.x = Math.PI / 2; boom.rotation.y = -0.35; boom.position.set(0.15, -0.06, 0); g.add(boom);
      const mic = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), acc); mic.position.set(0.12, -0.07, 0.08); g.add(mic);
    }
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
  return g;
}

function attachAt(bone, obj, root, localPos, rotX = 0) {
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4().compose(localPos, new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, 0, 0)), new THREE.Vector3(1, 1, 1));
  const world = new THREE.Matrix4().multiplyMatrices(root.matrixWorld, m);
  const local = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(bone.matrixWorld).invert(), world);
  local.decompose(obj.position, obj.quaternion, obj.scale);
  bone.add(obj);
}

// Cleaner's mop + bucket: each a SINGLE vertex-colored mesh (few draw calls)
let MOP = null;
function vcPart(geo, color, pos, rot = [0, 0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function mopKit() {
  if (MOP) return MOP;
  MOP = {
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    // handle (top end at 0) + head + strands; mop along the handle axis -y
    mop: mergeGeometries([
      vcPart(new THREE.CylinderGeometry(0.014, 0.014, 1.45, 8), '#c9ced4', [0, -0.62, 0]),
      vcPart(new THREE.BoxGeometry(0.42, 0.035, 0.12), '#3c79c9', [0, -1.33, 0], [0.62, 0, 0]),
      vcPart(new THREE.BoxGeometry(0.44, 0.03, 0.16), '#e9e4d8', [0, -1.36, 0], [0.62, 0, 0]),
    ], false),
    bucket: mergeGeometries([
      vcPart(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 16), '#f2c230', [0, 0.19, 0]),
      vcPart(new THREE.CircleGeometry(0.155, 16), '#7fb6c9', [0, 0.335, 0], [-Math.PI / 2, 0, 0]),
      ...[[0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]].map(([x, z]) => vcPart(new THREE.SphereGeometry(0.03, 6, 6), '#222222', [x, 0.03, z])),
    ], false),
  };
  return MOP;
}
function buildMop() {
  const K = mopKit();
  const pivot = new THREE.Group();                        // at hand height; handle down-forward
  const arm = new THREE.Mesh(K.mop, K.mat); arm.rotation.x = -0.62; pivot.add(arm);
  pivot.position.set(-0.05, 1.12, 0.3);
  const bucket = new THREE.Mesh(K.bucket, K.mat); bucket.position.set(0.48, 0, -0.32);
  arm.castShadow = bucket.castShadow = true;
  return { pivot, bucket };
}

// Game controller: dark body + two grips + buttons — single vertex-colored mesh (shared geometry/material)
let PAD = null;
function padKit() {
  if (PAD) return PAD;
  PAD = {
    mat: mopKit().mat,
    geo: mergeGeometries([
      vcPart(new THREE.BoxGeometry(0.15, 0.035, 0.07), '#1d2128', [0, 0, 0]),
      vcPart(new THREE.CylinderGeometry(0.024, 0.02, 0.07, 8), '#1d2128', [-0.065, -0.01, -0.03], [Math.PI / 2 - 0.3, 0, 0]),
      vcPart(new THREE.CylinderGeometry(0.024, 0.02, 0.07, 8), '#1d2128', [0.065, -0.01, -0.03], [Math.PI / 2 - 0.3, 0, 0]),
      vcPart(new THREE.BoxGeometry(0.02, 0.01, 0.02), '#2f7bff', [0.04, 0.022, 0.0]),
      vcPart(new THREE.BoxGeometry(0.03, 0.01, 0.012), '#e94b3c', [-0.04, 0.022, 0.0]),
    ], false),
  };
  return PAD;
}
const CHEER_DUR = 2.8;

export class Character {
  constructor(agent, persona, mgr) {
    this.id = agent.id; this.agent = agent; this.persona = persona; this.mgr = mgr;
    this.npc = agent.kind === 'npc' ? agent.npcRole : null;
    this.root = new THREE.Group(); this.root.visible = false;
    this.ready = false; this.mode = 'walk'; this.path = []; this.seat = null; this.heading = 0; this.room = null;
    this.w = { sit: 0, type: 0, sleep: 0, rest: 0, sip: 0, wave: 0, carry: 0, brew: 0, mop: 0, sweep: 0, wash: 0, pad: 0, cheer: 0, groan: 0 };
    this.walkW = 0; this.sitY = 0; this.fade = 0; this.leaving = false; this.dead = false;
    this.phase = (hash(agent.id) % 100) / 30;
    this.nextSip = 8 + Math.random() * 20; this.sipT = -1; this.t = 0;
    this.hovered = false; this.selected = false;
    this.speed = this.npc === 'cleaner' ? 1.05 : WALK_SPEED;
    this.waveT = -1; this.waveStand = false; this.standOff = 0;
    this.trip = null; this.hold = false; this.hidden = false; this.lastTrip = -1e9;
    this.actUntil = 0; this.mopping = false;
    this.perch = null; this.cheerT = -1; this.groanT = -1; this.hop = 0; // sitting on a trip (sofa/toilet), goal celebration
  }

  async init() {
    const { scene, animations } = await person(this.persona.model);
    this.model = scene; scene.scale.setScalar(SCALE); this.root.add(scene);
    const h = hash(this.id);
    const skinI = this.persona.skin ?? h % SKIN.length;
    const hairI = this.persona.hair ?? (h >> 3) % HAIR.length;
    const hairCol = this.persona.hairColor || HAIR[hairI];
    const cloth = this.persona.cloth || {};
    const roleOf = {};
    for (const [role, names] of Object.entries(OUTFIT_ROLES[this.persona.model] || {})) for (const n of names) roleOf[n] = role;
    this.mats = [];
    scene.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((mat) => {
        const k = mat.clone(); k.roughness = Math.max(0.55, k.roughness ?? 0.7); k.metalness = 0;
        const n = mat.name;
        const role = roleOf[n];
        if (/^Skin/.test(n)) { k.color.set(SKIN[skinI]).multiplyScalar(n === 'Skin_Darker' ? 0.85 : 1); k.roughness = 0.62; }
        else if (/^(Hair|Eyebrows|Moustache)/.test(n) || role === 'hair') { k.color.set(hairCol); if (this.persona.hairColor) k.roughness = 0.5; }
        else if (cloth[n]) { k.color.set(cloth[n]); if (role === 'shoes') k.roughness = 0.3; }
        else if (role && OUTFIT[role]) { const pal = OUTFIT[role]; k.color.set(pal[hash(this.id + role) % pal.length]); k.roughness = role === 'shoes' ? 0.45 : 0.85; }
        this.mats.push(k); return k;
      });
      m.material = mats.length === 1 ? mats[0] : mats;
    });
    this.bones = findBones(scene);
    this.root.updateMatrixWorld(true);
    this.hipY = this.bones.hips ? this.bones.hips.getWorldPosition(tmpV).y : 1.05;
    this.feetRest = [];
    for (const k of ['footL', 'footR']) if (this.bones[k]) this.feetRest.push([this.bones[k], this.bones[k].position.clone()]);
    this.mixer = new THREE.AnimationMixer(scene);
    this.act = {};
    for (const n of ['Idle', 'Walk', 'Wave', 'Interact']) { const c = clipBy(animations, n); if (c) this.act[n] = this.mixer.clipAction(c); }
    this.act.Idle?.play(); this.act.Walk?.play(); this.act.Walk?.setEffectiveWeight(0);
    this.act.Idle?.setEffectiveTimeScale(0.8 + (h % 40) / 100);
    if (this.speed !== WALK_SPEED) this.act.Walk?.setEffectiveTimeScale(this.speed / WALK_SPEED);
    for (const n of ['Wave', 'Interact']) if (this.act[n]) this.act[n].setLoop(THREE.LoopOnce, 1);

    const head = this.bones.head;
    if (head) {
      const hp = head.getWorldPosition(new THREE.Vector3());
      const ep = (this.bones.headEnd || head).getWorldPosition(new THREE.Vector3());
      const len = Math.max(0.18, ep.y - hp.y);
      for (const p of this.persona.props || []) {
        const obj = headProp(p, DEPT[this.agent.dept]?.color || '#fff');
        attachAt(head, obj, this.root, new THREE.Vector3(0, hp.y + len * (p === 'glasses' ? 0.38 : 0.42), p === 'glasses' ? 0.17 * SCALE : 0.02));
        obj.scale.multiplyScalar(SCALE);
      }
    }
    // coffee/tea cup (right hand: visible while sipping and when returning from the kitchen)
    if (this.bones.handR) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.1, 12), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.5 }));
      const wp = this.bones.handR.getWorldPosition(new THREE.Vector3());
      attachAt(this.bones.handR, cup, this.root, new THREE.Vector3(wp.x - 0.03, wp.y - 0.05, wp.z + 0.06));
      cup.visible = false; this.cup = cup;
    }
    if (this.npc === 'cleaner') { const m = buildMop(); this.mop = m.pivot; this.root.add(m.pivot, m.bucket); }
    // contact shadow
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.035; blob.renderOrder = 1; this.root.add(blob); this.blob = blob;
    this.hit = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.2, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.y = 1.1; this.hit.userData.character = this; this.root.add(this.hit);
    const col = this.agent.color || DEPT[this.agent.dept]?.color || '#fff';
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.04; this.root.add(this.ring);

    const el = document.createElement('div');
    el.className = 'agent-tag';
    el.innerHTML = `<div class="bubble"></div><div class="name"><i></i><span></span></div>`;
    el.addEventListener('pointerenter', () => this.mgr.onHover?.(this, true));
    el.addEventListener('pointerleave', () => this.mgr.onHover?.(this, false));
    el.addEventListener('click', (e) => { e.stopPropagation(); this.mgr.onSelect?.(this); });
    el.addEventListener('dblclick', (e) => { e.stopPropagation(); this.mgr.onFly?.(this); });
    this.el = el; this.bubbleEl = el.querySelector('.bubble'); this.nameBox = el.querySelector('.name'); this.nameEl = el.querySelector('.name span'); this.dotEl = el.querySelector('.name i');
    this.label = new CSS2DObject(el); this.label.position.set(0, 2.5, 0); this.root.add(this.label);
    this.ready = true; this.root.visible = true;
    this.setAgent(this.agent, true);
    this.mgr.placed?.(this);
  }

  setAgent(a, first = false) {
    const prev = this.agent; this.agent = a;
    if (!this.ready) return;
    const col = a.color || DEPT[a.dept]?.color || '#fff';
    if (this.nameEl.textContent !== a.name) this.nameEl.textContent = a.name;
    this.el.title = a.task ? `${a.name} — ${a.task}` : a.name;
    this.el.style.setProperty('--dept', col);
    this.dotEl.style.background = STATUS[a.status]?.color || '#999';
    this.el.dataset.status = a.status;
    this.el.classList.toggle('roster', a.kind === 'roster' || a.kind === 'runner' || a.kind === 'human' || a.role === 'chief');
    this.el.classList.toggle('npc', a.kind === 'npc');
    this.el.classList.toggle('live', a.kind === 'session' || a.kind === 'subagent');
    this.ring.material.color.set(col);
    let html = '';
    if (a.status === 'working' && a.kind !== 'npc') {
      const tool = a.tool?.name || (a.kind === 'human' ? 'Planning' : a.kind === 'runner' ? 'Working' : 'Thinking');
      const txt = a.tool?.text ? `<small>${esc(a.tool.text.slice(0, 28))}</small>` : '';
      html = `<b>${esc(tool)}${txt}</b>`;
    } else if (a.status === 'waiting') html = '<b class="q">?</b>';
    else if (a.status === 'sleeping') html = '<b class="z">z<sup>z</sup><sup>z</sup></b>';
    if (html !== this._bubble) {
      this.bubbleEl.innerHTML = html; this._bubble = html; this.bubbleEl.classList.toggle('show', !!html);
      if (a.status === 'working' && prev.tool?.at !== a.tool?.at) { this.bubbleEl.classList.remove('pop'); void this.bubbleEl.offsetWidth; this.bubbleEl.classList.add('pop'); }
    }
    if (!first && this.seat && this.mode === 'sit') this.mgr.office.setScreen(this.seat, screenMode(a.status), col);
    if (!first && prev.dept !== a.dept) this.mgr.reseat(this);
    // called to work: the kitchen/WC trip is cut short, returns to the desk at once
    if (!first && this.trip && (a.status === 'working' || a.status === 'waiting') && a.status !== prev.status) this.mgr.cancelTrip(this);
  }

  // Game controller (created only when needed, in the right hand; both hands hold it in front)
  ensurePad() {
    if (this.pad || !this.bones.handR) return;
    const K = padKit();
    const pad = new THREE.Mesh(K.geo, K.mat);
    const wp = this.bones.handR.getWorldPosition(new THREE.Vector3());
    this.root.updateMatrixWorld(true);
    const lp = this.root.worldToLocal(wp.clone());
    attachAt(this.bones.handR, pad, this.root, new THREE.Vector3(lp.x + 0.07, lp.y - 0.02, lp.z + 0.04));
    pad.visible = false; this.pad = pad;
  }

  // On click: turn to the camera, wave, then go back to work
  greet() {
    if (!this.ready || this.leaving || this.hidden) return;
    const cam = this.mgr.camera?.position; if (!cam) return;
    const want = Math.atan2(cam.x - this.root.position.x, cam.z - this.root.position.z);
    this.waveStand = this.mode === 'sit' && !this.path.length && !this.seat?.throne && Math.abs(angDiff(this.heading, want)) > 1.1;
    this.waveT = 0;
  }

  update(dt, t) {
    if (!this.ready) return;
    this.t = t;
    const R = this.root;
    let moving = false;
    const waving = this.waveT >= 0;
    if (waving) { this.waveT += dt; if (this.waveT > WAVE_DUR) this.waveT = -1; }
    if (this.walkAt) { if (t < this.walkAt) { this.hidden = true; } else { this.walkAt = 0; this.hidden = false; } }
    if (this.path.length && !waving && !this.walkAt) {
      const p = this.path[0];
      const dx = p.x - R.position.x, dz = p.z - R.position.z, d = Math.hypot(dx, dz), step = this.speed * dt;
      if (d <= step) { R.position.x = p.x; R.position.z = p.z; this.path.shift(); if (p.room !== undefined) this.room = p.room; }
      else { R.position.x += (dx / d) * step; R.position.z += (dz / d) * step; this.heading = angLerp(this.heading, Math.atan2(dx, dz), Math.min(1, dt * 10)); }
      moving = true;
      if (!this.path.length) this.arrive();
    } else if (waving) {
      const cam = this.mgr.camera.position;
      this.heading = angLerp(this.heading, Math.atan2(cam.x - R.position.x, cam.z - R.position.z), Math.min(1, dt * 6));
    } else if (this.goalHeading != null) this.heading = angLerp(this.heading, this.goalHeading, Math.min(1, dt * 6));
    R.rotation.y = this.heading;

    this.walkW = lerp(this.walkW, moving ? 1 : 0, Math.min(1, dt * 8));
    this.act.Walk?.setEffectiveWeight(this.walkW);
    this.act.Idle?.setEffectiveWeight(1 - this.walkW);
    const standUp = waving && this.waveStand;
    // goal celebration: up from the sofa, hands up, hopping; the losing side stays seated holding their heads
    const cheering = this.cheerT >= 0;
    if (cheering) { this.cheerT += dt; if (this.cheerT > CHEER_DUR) this.cheerT = -1; }
    if (this.groanT >= 0) { this.groanT += dt; if (this.groanT > 2.2) this.groanT = -1; }
    const perched = this.mode === 'act' && this.perch && !moving;
    const sitting = ((this.mode === 'sit' && !moving) || perched) && !standUp && !cheering;
    const pose = this.mode === 'act' && !moving ? this.trip?.pose : null;
    const st = this.agent.status;
    const k = Math.min(1, dt * 4);
    // sip: if seated and idle, drinks coffee now and then
    if (sitting && st === 'idle' && this.sipT < 0 && t > this.nextSip) { this.sipT = 0; }
    if (this.sipT >= 0) { this.sipT += dt; if (this.sipT > 3.2 || (st !== 'idle' && !this.hold)) { this.sipT = -1; this.hold = false; this.nextSip = t + 14 + Math.random() * 22; } }
    const sipW = this.sipT >= 0 && sitting ? Math.min(1, this.sipT / 0.5, (3.2 - this.sipT) / 0.5) : 0;
    const carrying = this.hold && !sitting;
    if (this.cup) { const v = sipW > 0.05 || carrying; this.cup.visible = v; if (this.seat?.cup) this.seat.cup.visible = !v; }
    this.w.sit = lerp(this.w.sit, sitting ? 1 : 0, k);
    this.w.type = lerp(this.w.type, sitting && st === 'working' ? 1 : 0, k);
    this.w.sleep = lerp(this.w.sleep, sitting && st === 'sleeping' ? 1 : 0, k * 0.6);
    this.w.rest = lerp(this.w.rest, sitting && pose !== 'pad' && (st === 'idle' || st === 'waiting') ? 1 : 0, k);
    this.w.sip = sipW;
    this.w.carry = lerp(this.w.carry, carrying ? 1 : 0, k * 1.5);
    this.w.brew = lerp(this.w.brew, pose === 'brew' ? 1 : 0, k);
    this.w.wash = lerp(this.w.wash, pose === 'wash' ? 1 : 0, k);
    this.w.pad = lerp(this.w.pad, pose === 'pad' && !cheering ? 1 : 0, k);
    this.w.cheer = cheering ? Math.max(0, Math.min(1, this.cheerT / 0.35, (CHEER_DUR - this.cheerT) / 0.4)) : 0;
    this.w.groan = this.groanT >= 0 ? Math.max(0, Math.min(1, this.groanT / 0.3, (2.2 - this.groanT) / 0.4)) : 0;
    if (pose === 'pad' || this.pad) { this.ensurePad(); this.pad.visible = this.w.pad > 0.3 || cheering; }
    const ww = waving ? Math.min(1, this.waveT / 0.45, (WAVE_DUR - this.waveT) / 0.5) : 0;
    this.w.wave = Math.max(0, ww);
    if (this.mop) {
      this.w.mop = 1;
      const sw = this.mopping ? Math.sin(t * 3.4) : 0;
      this.w.sweep = lerp(this.w.sweep, sw, Math.min(1, dt * 10));
      this.mop.rotation.y = this.w.sweep * 0.55;
    }
    this.sitY = lerp(this.sitY, sitting ? -(this.hipY - (perched ? this.perch.h : SEAT_H)) : 0, k);
    this.hop = cheering && this.cheerT > 0.45 && this.cheerT < CHEER_DUR - 0.5 ? Math.abs(Math.sin((this.cheerT - 0.45) * 7.5)) * 0.16 : lerp(this.hop, 0, k * 2);
    R.position.y = this.sitY + this.hop;
    // standing wave: steps back a little from the chair
    this.standOff = lerp(this.standOff, standUp ? 1 : 0, k);
    if (this.mode === 'sit' && !moving && this.seat) {
      const bx = -Math.sin(this.seat.heading) * 0.55, bz = -Math.cos(this.seat.heading) * 0.55;
      R.position.x = this.seat.seat.x + bx * this.standOff; R.position.z = this.seat.seat.z + bz * this.standOff;
    }
    // sofa / toilet: smooth move to the sitting point; one step forward when cheering
    if (perched) {
      const f = cheering ? 0.42 : 0, hx = Math.sin(this.goalHeading ?? this.heading), hz = Math.cos(this.goalHeading ?? this.heading);
      R.position.x = lerp(R.position.x, this.perch.x + hx * f, k * 1.5); R.position.z = lerp(R.position.z, this.perch.z + hz * f, k * 1.5);
    }

    for (const [bone, v] of this.feetRest) bone.position.copy(v);
    this.mixer.update(dt);
    R.updateMatrixWorld(true);
    R.getWorldQuaternion(tmpQ);
    applyPose(this.bones, this.w, t, tmpQ, this.phase, st === 'waiting');

    this.label.position.y = lerp(this.label.position.y, sitting ? 2.05 : 2.55, k);
    const ringTarget = this.selected ? 0.95 : this.hovered ? 0.7 : 0;
    this.ring.material.opacity = lerp(this.ring.material.opacity, ringTarget, Math.min(1, dt * 10));

    const out = (this.leaving && !this.path.length) || this.hidden;
    if (out) { this.fade = Math.max(0, this.fade - dt * 1.5); if (this.fade <= 0 && this.leaving) this.dead = true; }
    else this.fade = Math.min(1, this.fade + dt * 2);
    if (this.fade !== this._fade) {
      this._fade = this.fade; this.el.style.opacity = this.fade;
      this.el.style.visibility = this.fade < 0.02 ? 'hidden' : '';
      for (const x of this.mats) { x.transparent = this.fade < 0.99; x.opacity = this.fade; }
      this.blob.material.opacity = this.fade;
      this.root.visible = this.fade > 0.01;
    }
  }

  arrive() {
    if (this.leaving) return;
    if (this.trip) { this.mgr.tripArrive(this); return; }
    if (this.npc === 'cleaner') { this.mgr.cleanerArrive(this); return; }
    this.sitDown();
  }

  sitDown() {
    if (this.seat) {
      this.root.position.set(this.seat.seat.x, this.root.position.y, this.seat.seat.z);
      this.goalHeading = this.seat.heading; this.mode = 'sit';
      this.mgr.office.setScreen(this.seat, screenMode(this.agent.status), this.agent.color || DEPT[this.agent.dept]?.color);
    } else { this.mode = 'stand'; this.goalHeading = this.standHeading ?? Math.PI; }
  }

  dispose() { this.root.parent?.remove(this.root); this.el.remove(); this.mixer?.stopAllAction(); }
}

export class CharacterManager {
  constructor(scene, office, beams) {
    this.scene = scene; this.office = office; this.beams = beams;
    this.chars = new Map(); this.seatOwner = new Map(); this.overflow = new Map();
    this.booted = false; this.camera = null;
    this.trips = new Trips(this); this.secT = 25; this.cleanIdx = 0; this.route = null;
    this._pick = [];
  }

  personaFor(a) {
    if (a.kind === 'npc') return SPECIAL_PERSONAS[a.npcRole];
    if (a.kind === 'human') return SPECIAL_PERSONAS.founder;
    if (a.role === 'chief') return SPECIAL_PERSONAS.chief;
    if (a.kind === 'roster' || a.kind === 'runner') {
      // gender rule: converted to a male model even if office.json sets a female persona
      return { title: a.title || '', model: maleModel(a.persona, hash(a.id)), props: a.props || [], desk: a.desk };
    }
    const p = EPHEMERAL[hash(a.id) % EPHEMERAL.length];
    return { ...p, title: a.kind === 'subagent' ? 'Subagent' : 'Claude session' };
  }

  // Only founder + Chief of Staff sit in the Executive room; other live agents of the boss dept go to the meeting table.
  roomFor(a) {
    const d = ROOMS[a.dept] ? a.dept : 'boss';
    return d === 'boss' && a.role !== 'chief' ? 'lounge' : d;
  }

  seatFor(a) {
    if (a.kind === 'human') return this.office.seats.get('founder');
    if (a.kind === 'npc') return a.npcRole === 'secretary' ? this.office.seats.get('secretary') : null;
    const room = this.roomFor(a);
    for (const [sid, cid] of this.seatOwner) if (cid === a.id) { const s = this.office.seats.get(sid); if (s && (s.room === room || (s.room === 'lounge' && room !== 'boss'))) return s; this.seatOwner.delete(sid); }
    const seats = seatsFor(room).map((s) => this.office.seats.get(s.id)).filter(Boolean);
    let pick = null;
    if (a.role === 'chief') pick = seats.find((s) => s.chief);
    else if (a.kind === 'roster' || a.kind === 'runner') pick = seats[a.seatIndex];
    if (pick && this.seatOwner.has(pick.id) && this.seatOwner.get(pick.id) !== a.id) pick = null;
    if (!pick) {
      const reserved = this.reserved?.[room] || 0; // permanent staff desks
      pick = seats.find((s) => !this.seatOwner.has(s.id) && !s.chief && s.index >= reserved) || seats.find((s) => !this.seatOwner.has(s.id) && !s.chief);
    }
    // if own room is full: a free spot at the meeting room's round table (then standing)
    if (!pick && room !== 'lounge' && a.role !== 'chief') pick = seatsFor('lounge').map((s) => this.office.seats.get(s.id)).find((s) => s && !this.seatOwner.has(s.id)) || null;
    if (pick) this.seatOwner.set(pick.id, a.id);
    return pick || null;
  }

  sync(agents) {
    this.reserved = {};
    for (const a of agents) if (a.kind === 'roster' || a.kind === 'runner') this.reserved[a.dept] = Math.max(this.reserved[a.dept] || 0, (a.seatIndex ?? 0) + 1);
    const seen = new Set();
    for (const a of agents) {
      seen.add(a.id);
      let c = this.chars.get(a.id);
      if (c && c.leaving && !c.dead) { c.leaving = false; c.agent = { ...a, status: '_' }; this.goSeat(c, false); }
      if (!c) {
        c = this.spawn(a);
        c.teleport = !this.booted || a.kind === 'roster' || a.kind === 'runner' || a.kind === 'human' || a.role === 'chief';
        if (this.booted && a.parent) c.spawnFrom = a.parent;
      } else {
        const wasDone = c.agent.done;
        c.setAgent(a);
        if (!wasDone && a.done && a.parent) { const p = this.chars.get(a.parent); if (p?.ready) this.beams?.add(c, p, DEPT[a.dept]?.color, 'back'); }
      }
    }
    for (const [id, c] of this.chars) if (!c.npc && !seen.has(id) && !c.leaving) this.leave(c);
    this.booted = true;
    this.ensureNpcs();
  }

  spawn(a) {
    const c = new Character(a, this.personaFor(a), this);
    this.chars.set(a.id, c);
    c.root.position.set(ENTRANCE.x, 0, ENTRANCE.z); c.heading = -Math.PI / 2;
    this.scene.add(c.root);
    c.init().catch((e) => console.error('character failed to load', a.id, e));
    return c;
  }

  // Secretary (front room) + cleaner: not agents, office staff (NPC). The only women in the office.
  ensureNpcs() {
    if (this.npcsMade || !ROOMS.boss) return;
    this.npcsMade = true;
    const sec = this.spawn({ id: 'npc-secretary', kind: 'npc', npcRole: 'secretary', name: OFFICE.secretary.name, title: "Founder's secretary", dept: 'boss', status: 'working', activity: "Manages the CEO's calendar, calls and meetings", model: '—' });
    sec.teleport = true;
    const cl = this.spawn({ id: 'npc-cleaner', kind: 'npc', npcRole: 'cleaner', name: 'Cleaner', title: 'Office cleaner', dept: 'lounge', color: '#5fd3c6', status: 'idle', activity: 'Walks the office, wiping desks and mopping floors', model: '—' });
    cl.teleport = true;
  }
  npc(id) { const c = this.chars.get(id); return c?.npc ? c.agent : null; }

  placed(c) { // when init finishes
    if (c.npc === 'cleaner') { c.root.position.set(LOBBY.x0 + 2.2, 0, 1.4); c.room = null; this.cleanerNext(c); return; }
    this.goSeat(c, c.teleport);
    // if many agents spawn at once they enter the door in turn (so they don't overlap and hide each other's labels)
    if (!c.teleport) { const now = c.t || this.clock || 0; c.walkAt = Math.max(now + 0.01, this.nextSpawnAt || 0); this.nextSpawnAt = c.walkAt + 1.4; }
    if (c.spawnFrom) { const p = this.chars.get(c.spawnFrom); if (p?.ready) this.beams?.add(p, c, DEPT[c.agent.dept]?.color, 'spawn'); }
  }

  goSeat(c, teleport) {
    const seat = this.seatFor(c.agent);
    c.seat = seat;
    if (!seat) { // rooms are full: standing in a free corner of the meeting room (each has their own spot)
      const spots = overflowSpots();
      let idx = this.overflow.get(c.id);
      if (idx == null) { const used = new Set(this.overflow.values()); idx = spots.findIndex((_, i) => !used.has(i)); if (idx < 0) idx = hash(c.id) % spots.length; this.overflow.set(c.id, idx); }
      const pt = spots[idx];
      c.standHeading = -Math.PI / 2;
      if (teleport) { c.root.position.set(pt.x, 0, pt.z); c.room = 'lounge'; c.path = []; c.arrive(); }
      else c.path = this.plan(c, 'lounge', [pt]);
      c.mode = 'walk'; if (teleport) c.mode = 'stand'; return;
    }
    this.overflow.delete(c.id);
    if (teleport) {
      c.root.position.set(seat.seat.x, 0, seat.seat.z); c.room = seat.room; c.heading = seat.heading;
      c.path = []; c.w.sit = 1; c.w.rest = 1; c.sitY = -(c.hipY - SEAT_H); c.sitDown(); return;
    }
    c.path = this.plan(c, seat.room, [...seat.approach, { ...seat.seat }]);
    c.mode = 'walk';
  }

  reseat(c) { for (const [k, v] of this.seatOwner) if (v === c.id) { this.office.setScreen(this.office.seats.get(k), 'off'); this.seatOwner.delete(k); } this.trips.drop(c); this.goSeat(c, false); }

  relayout() { // room layout changed: put everyone in their new place
    this.seatOwner.clear(); this.overflow.clear(); this.route = null;
    for (const c of this.chars.values()) {
      if (!c.ready || c.leaving) continue;
      this.trips.drop(c); c.hidden = false;
      if (c.npc === 'cleaner') { c.path = []; c.root.position.set(LOBBY.x0 + 2.2, 0, 1.4); c.room = null; this.cleanerNext(c); }
      else this.goSeat(c, true);
    }
  }

  leave(c) {
    this.trips.drop(c); c.leaving = true; c.hidden = false;
    for (const [k, v] of this.seatOwner) if (v === c.id) { this.office.setScreen(this.office.seats.get(k), 'off'); this.seatOwner.delete(k); }
    this.overflow.delete(c.id);
    c.path = this.plan(c, null, [{ x: ENTRANCE.x + 0.8, z: ENTRANCE.z }]);
    c.mode = 'walk';
  }

  // Path: out of the room via its door to the hallway, then in through the target room's door (never through walls).
  plan(c, toRoom, finalPts) {
    const P = [];
    const from = c.room;
    const R = (k) => ROOMS[k] || PLACES[k];
    if (from && from !== toRoom && R(from)) {
      const r = R(from);
      if (c.seat && c.seat.room === from && c.mode !== 'walk' && c.mode !== 'act') P.push(...[...c.seat.approach].reverse().map((p) => ({ ...p })));
      if (c.exitVia) { P.push(...c.exitVia.map((p) => ({ ...p }))); c.exitVia = null; }
      P.push({ ...r.inside }, { ...r.outside, room: null });
    }
    if (toRoom && from !== toRoom) { const r = R(toRoom); P.push({ ...r.outside }, { ...r.inside, room: toRoom }); }
    P.push(...finalPts);
    return P.filter((p, i) => i === 0 || Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z) > 0.05);
  }

  // ---------- Kitchen / WC / game corner trips: trips.js (pacing constants live there) ----------
  startTrip(c, kind, t = c.t) { return this.trips.start(c, kind, t); }
  tripArrive(c) { this.trips.arrive(c); }
  cancelTrip(c) { this.trips.cancel(c); }

  // ---------- Cleaner: tours the rooms in turn, stops and mops ----------
  buildRoute() {
    const R = [];
    const rooms = Object.values(ROOMS).sort((a, b) => a.col - b.col || (a.row === 'back' ? -1 : 1));
    for (const r of rooms) {
      if (r.key === 'boss') { R.push({ room: 'boss', pts: [{ x: r.cx + 2.45, z: r.cz + 3.0 }], heading: 0 }); continue; } // front room only
      if (r.key === 'lounge') { R.push({ room: 'lounge', pts: [{ x: r.cx + 1.6, z: r.cz - 3.2 }] }, { room: 'lounge', pts: [{ x: r.cx + 3.3, z: r.cz + 0.6 }] }); continue; }
      R.push({ room: r.key, pts: [{ x: r.cx - 2.6, z: r.inside.z }] });
      R.push({ room: r.key, pts: [{ x: r.cx, z: r.inside.z }, { x: r.cx, z: r.cz - 0.85 }] });
      // back aisle: through the gap between desk rows (x=cx) — exits through the same gap
      R.push({ room: r.key, pts: [{ x: r.cx, z: r.cz + 2.65 }, { x: r.cx + 2.6, z: r.cz + 2.65 }], exit: [{ x: r.cx, z: r.cz + 2.65 }] });
      R.push({ room: null, pts: [{ x: r.cx + 2.0, z: 0 }] });
    }
    const K = PLACES.kitchen;
    if (K) { const ex = [{ x: K.doorX, z: K.lane }]; R.push({ room: 'kitchen', pts: [{ x: K.doorX, z: K.lane }], exit: ex }, { room: 'kitchen', pts: [{ x: K.x0 + 4.9, z: K.lane }], exit: ex }); }
    R.push({ room: null, pts: [{ x: LOBBY.x0 + 3.0, z: 1.6 }] });
    return R;
  }

  cleanerNext(c) {
    if (!this.route) { this.route = this.buildRoute(); this.cleanIdx = 0; }
    const stop = this.route[this.cleanIdx++ % this.route.length];
    if (c.stop?.exit && c.stop.room !== stop.room) c.exitVia = c.stop.exit;
    c.mopping = false; c.stop = stop;
    c.path = this.plan(c, stop.room, stop.pts); c.mode = 'walk';
    if (!c.path.length) c.path = [{ ...stop.pts[stop.pts.length - 1] }];
  }

  cleanerArrive(c) {
    c.mode = 'stand'; c.mopping = true; c.actUntil = c.t + 4 + Math.random() * 2.5;
    c.goalHeading = c.stop?.heading ?? c.heading;
  }

  update(dt, t) {
    this.clock = t;
    for (const [id, c] of this.chars) {
      c.update(dt, t);
      if (c.dead) { c.dispose(); this.chars.delete(id); continue; }
      if (!c.ready) continue;
      if (c.npc === 'cleaner' && c.mopping && t > c.actUntil && c.waveT < 0) this.cleanerNext(c);
    }
    this.trips.tick(dt, t);
    // secretary: alternates between typing and talking on the phone / drinking coffee
    this.secT -= dt;
    if (this.secT <= 0) {
      this.secT = 18 + Math.random() * 25;
      const s = this.chars.get('npc-secretary');
      if (s?.ready) s.setAgent({ ...s.agent, status: s.agent.status === 'working' ? 'idle' : 'working' });
    }
  }

  pickables() {
    this._pick.length = 0;
    for (const c of this.chars.values()) if (c.ready && !c.leaving && !c.hidden) this._pick.push(c.hit);
    return this._pick;
  }
}

function screenMode(status) {
  return status === 'working' ? 'work' : status === 'waiting' ? 'wait' : status === 'sleeping' ? 'off' : 'idle';
}
