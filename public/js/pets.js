// Office cats: stylized low-poly cats from primitives (no model file, no license needed).
// One (white, gold collar) mostly stays in the CEO room: sleeps on the bed / rug, wanders now and then.
// The other (orange) roams the hallway + lobby. Paths are straight lines in open zones only (never through walls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOMS, LOBBY, FLOOR } from './layout.js';

const lerp = (a, b, k) => a + (b - a) * k;
const angDiff = (a, b) => ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const G = {}; // shared geometries
function geos() {
  if (G.body) return G;
  G.body = new THREE.SphereGeometry(0.13, 12, 9);
  G.head = new THREE.SphereGeometry(0.1, 12, 9);
  G.muzzle = new THREE.SphereGeometry(0.045, 8, 6);
  G.ear = new THREE.ConeGeometry(0.04, 0.085, 4);
  G.eye = new THREE.SphereGeometry(0.014, 6, 5);
  G.nose = new THREE.SphereGeometry(0.01, 5, 4);
  G.leg = new THREE.CylinderGeometry(0.026, 0.022, 0.19, 6).translate(0, -0.095, 0);
  G.paw = new THREE.SphereGeometry(0.03, 6, 5);
  G.tail = new THREE.CylinderGeometry(0.024, 0.02, 0.13, 6).translate(0, 0.065, 0);
  G.collar = new THREE.TorusGeometry(0.075, 0.012, 6, 18);
  return G;
}
// Merge parts into one geometry with vertex colors: ~10 draw calls per cat (instead of 24)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function part(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const g = (geo.index ? geo.toNonIndexed() : geo.clone());
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.applyMatrix4(_m.compose(_p.set(...pos), _q.setFromEuler(_e.set(...rot)), _s.set(...scale)));
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const merged = (parts, mat) => new THREE.Mesh(mergeGeometries(parts, false), mat);

export class Cat {
  /** opts: { name, coat, belly, eyes, collar, tailTip, zone: 'ceo'|'hall' } */
  constructor(scene, opts) {
    this.opts = opts; this.scene = scene;
    const g = geos();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const C = opts.coat, Bl = opts.belly;
    const root = this.root = new THREE.Group();
    const bodyG = this.bodyG = new THREE.Group(); root.add(bodyG);       // body (tilts when sitting/sleeping)
    const bodyParts = [part(g.body, C, [0, 0.22, 0], [0, 0, 0], [1, 0.85, 1.95]), part(g.body, Bl, [0, 0.2, 0.15], [0, 0, 0], [0.75, 0.7, 0.8])];
    if (opts.collar) bodyParts.push(part(g.collar, opts.collar, [0, 0.27, 0.22], [Math.PI / 2 - 0.5, 0, 0]));
    const body = merged(bodyParts, mat); bodyG.add(body);
    const headG = this.headG = new THREE.Group(); headG.position.set(0, 0.33, 0.27); bodyG.add(headG);
    const hp = [part(g.head, C, [0, 0, 0], [0, 0, 0], [1.12, 0.98, 1]), part(g.muzzle, Bl, [0, -0.035, 0.075], [0, 0, 0], [1.3, 0.85, 1]), part(g.nose, '#e58fa0', [0, -0.015, 0.118])];
    for (const s2 of [-1, 1]) {
      hp.push(part(g.ear, C, [s2 * 0.058, 0.085, -0.01], [0, s2 * 0.3, -s2 * 0.28]));
      hp.push(part(g.eye, opts.eyes, [s2 * 0.042, 0.015, 0.088]));
      hp.push(part(g.eye, '#141010', [s2 * 0.042, 0.015, 0.1], [0, 0, 0], [0.45, 1, 0.6]));
    }
    const head = merged(hp, mat); headG.add(head);
    const legGeo = mergeGeometries([part(g.leg, C), part(g.paw, Bl, [0, -0.19, 0.01], [0, 0, 0], [1, 0.6, 1.3])], false);
    this.legs = [];
    for (const [x, z] of [[0.068, 0.15], [-0.068, 0.15], [0.068, -0.16], [-0.068, -0.16]]) {
      const lg = new THREE.Mesh(legGeo, mat); lg.position.set(x, 0.2, z); bodyG.add(lg); this.legs.push(lg);
    }
    // tail: 4-segment chain
    const tailGeo = mergeGeometries([part(g.tail, C)], false), tipGeo = mergeGeometries([part(g.tail, opts.tailTip || C)], false);
    this.tail = [];
    let parent = bodyG;
    for (let i = 0; i < 4; i++) {
      const tg = new THREE.Mesh(i === 3 ? tipGeo : tailGeo, mat);
      if (i === 0) tg.position.set(0, 0.26, -0.25); else tg.position.set(0, 0.12, 0);
      parent.add(tg); this.tail.push(tg); parent = tg;
    }
    // only body + head cast shadows
    root.traverse((m) => { if (m.isMesh) { m.castShadow = m === body || m === head; m.receiveShadow = false; } });
    scene.add(root);
    this.state = 'idle'; this.timer = 1 + Math.random() * 3; this.target = null; this.heading = Math.random() * 6;
    this.pose = { sit: 0, sleep: 0 }; this.walkPhase = 0; this.speed = 0.5;
    this.place();
  }

  // Zone points (recomputed when the layout changes)
  points() {
    if (this.opts.zone === 'ceo') {
      const r = ROOMS.boss; if (!r) return { walk: [], sleep: [] };
      const cx = r.cx, cz = r.cz;
      return {
        walk: [{ x: cx - 1.6, z: cz + 3.6 }, { x: cx + 0.9, z: cz + 2.6 }, { x: cx - 1.9, z: cz + 2.0 }, { x: cx + 1.1, z: cz + 3.9 }, { x: cx - 0.9, z: cz + 2.9 }],
        sleep: [{ x: cx - 0.25, z: cz + 3.55, bed: true }, { x: cx - 3.9, z: cz - 0.1 }],
      };
    }
    const walk = [];
    for (let x = FLOOR.minX + 2; x < LOBBY.x0; x += 3.5) walk.push({ x, z: (walk.length % 3 - 1) * 0.5 });
    walk.push({ x: LOBBY.x0 + 2.5, z: 1.2 }, { x: LOBBY.x0 + 5.0, z: 1.6 }, { x: LOBBY.x0 + 6.4, z: -1.0 }, { x: LOBBY.x0 + 3.6, z: -1.4 });
    return { walk, sleep: [{ x: LOBBY.x0 + 5.6, z: 1.9 }, { x: LOBBY.x0 - 0.2, z: 0.3 }] };
  }

  place() {
    const P = this.points(); const s = P.sleep[0] || P.walk[0];
    if (!s) return;
    this.root.position.set(s.x, 0, s.z); this.state = 'sleep'; this.timer = 6 + Math.random() * 10; this.spot = s;
  }
  relayout() { this.place(); }

  decide() {
    const P = this.points(); if (!P.walk.length) return;
    const ceo = this.opts.zone === 'ceo';
    const r = Math.random();
    if (r < (ceo ? 0.45 : 0.6)) { this.target = P.walk[Math.floor(Math.random() * P.walk.length)]; this.state = 'walk'; this.next = null; }
    else if (r < (ceo ? 0.65 : 0.85)) { this.state = 'sit'; this.timer = 4 + Math.random() * 6; }
    else { const s = P.sleep[Math.floor(Math.random() * P.sleep.length)]; this.target = s; this.state = 'walk'; this.next = 'sleep'; this.spot = s; }
  }

  update(dt, t) {
    const R = this.root; let moving = false;
    if (this.state === 'walk' && this.target) {
      const dx = this.target.x - R.position.x, dz = this.target.z - R.position.z, d = Math.hypot(dx, dz);
      if (d < 0.05) {
        if (this.next === 'sleep') { this.state = 'sleep'; this.timer = (this.opts.zone === 'ceo' ? 25 : 12) + Math.random() * 25; }
        else { this.state = 'idle'; this.timer = 0.6 + Math.random() * 2; }
        this.target = null;
      } else {
        const want = Math.atan2(dx, dz);
        this.heading += angDiff(this.heading, want) * Math.min(1, dt * 6);
        const step = Math.min(d, this.speed * dt * Math.max(0.2, Math.cos(angDiff(this.heading, want))));
        R.position.x += Math.sin(this.heading) * step; R.position.z += Math.cos(this.heading) * step;
        moving = true;
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) this.decide();
    }
    R.rotation.y = this.heading;
    const k = Math.min(1, dt * 3);
    const P = this.pose;
    P.sit = lerp(P.sit, this.state === 'sit' ? 1 : 0, k);
    P.sleep = lerp(P.sleep, this.state === 'sleep' ? 1 : 0, k * 0.7);
    if (moving) this.walkPhase += dt * 9;
    const sw = moving ? 1 : 0;
    const [fl, fr, bl, br] = this.legs;
    const a = Math.sin(this.walkPhase) * 0.55 * sw;
    fl.rotation.x = a; br.rotation.x = a; fr.rotation.x = -a; bl.rotation.x = -a;
    // sitting: hind legs fold, body tilts back; sleeping: body down, legs tucked under
    bl.rotation.x += -1.2 * P.sit + 1.4 * P.sleep; br.rotation.x += -1.2 * P.sit + 1.4 * P.sleep;
    fl.rotation.x += 1.3 * P.sleep; fr.rotation.x += 1.3 * P.sleep;
    const bed = this.state === 'sleep' && this.spot?.bed ? 0.07 : 0;
    this.bodyG.rotation.x = -0.42 * P.sit;
    this.bodyG.position.y = -0.06 * P.sit - 0.12 * P.sleep + bed * P.sleep + (moving ? Math.abs(Math.sin(this.walkPhase)) * 0.012 : 0);
    this.bodyG.position.z = -0.06 * P.sit;
    this.bodyG.rotation.z = 0.25 * P.sleep;
    this.headG.rotation.x = 0.35 * P.sleep - 0.15 * P.sit + Math.sin(t * 0.7) * 0.05 * (1 - P.sleep);
    this.headG.rotation.y = (1 - P.sleep) * Math.sin(t * 0.37 + this.root.id) * 0.4 * (moving ? 0.3 : 1);
    this.headG.position.y = 0.33 - 0.07 * P.sleep;
    // tail: up when walking, on the floor when sitting, wrapped around the body when sleeping
    for (let i = 0; i < this.tail.length; i++) {
      const tg = this.tail[i];
      tg.rotation.x = (i === 0 ? -0.9 - 0.6 * (1 - P.sit - P.sleep) * (moving ? 1 : 0.4) : 0.18) * (1 - P.sleep) + (i === 0 ? -1.4 : 0.1) * P.sleep;
      tg.rotation.z = Math.sin(t * (moving ? 4 : 1.6) + i * 0.7) * (0.25 + i * 0.08) * (1 - P.sleep) + 0.55 * P.sleep;
    }
    // breathing
    const br2 = 1 + Math.sin(t * (this.state === 'sleep' ? 1.6 : 2.6)) * 0.02;
    this.bodyG.scale.set(br2, br2, 1);
  }
}

export class Pets {
  constructor(scene) {
    this.scene = scene; this.cats = [];
  }
  ensure() {
    if (this.cats.length || !ROOMS.boss) return;
    this.cats.push(new Cat(this.scene, { name: 'Sultan', coat: '#f1ede6', belly: '#ffffff', eyes: '#4aa8ff', collar: '#d9ad45', tailTip: '#e5ddd0', zone: 'ceo' }));
    this.cats.push(new Cat(this.scene, { name: 'Ginger', coat: '#d98a3d', belly: '#f4d9b4', eyes: '#7ccf4a', tailTip: '#f4d9b4', zone: 'hall' }));
  }
  relayout() { for (const c of this.cats) c.relayout(); }
  update(dt, t) { for (const c of this.cats) c.update(dt, t); }
}
