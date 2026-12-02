// "Task" handoff animation between agents: a glowing packet flies along an arc + trail.
// spawn: Chief of Staff → new subagent; back: subagent → parent (report).
import * as THREE from 'three';

let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  GLOW = new THREE.CanvasTexture(c); return GLOW;
}

const N = 48;
const v = new THREE.Vector3();
export class Beams {
  constructor(scene) { this.scene = scene; this.list = []; }

  add(from, to, color = '#ffffff', kind = 'spawn') {
    const col = new THREE.Color(color);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col.clone().multiplyScalar(2.2), transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
    line.frustumCulled = false;
    const mat = new THREE.SpriteMaterial({ map: glowTex(), color: col.clone().multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const head = new THREE.Sprite(mat); head.scale.setScalar(1.4);
    const trail = [];
    for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(mat.clone()); s.material.opacity = 0.5 * (1 - i / 7); s.scale.setScalar(0.55 * (1 - i / 9)); trail.push(s); this.scene.add(s); }
    this.scene.add(line, head);
    this.list.push({ from, to, line, head, trail, t: 0, dur: kind === 'spawn' ? 4.5 : 2.4, laps: kind === 'spawn' ? 3 : 1 });
  }

  point(b, u, out) {
    const a = b.from.root.position, c = b.to.root.position;
    const ax = a.x, az = a.z, cx = c.x, cz = c.z;
    const dist = Math.hypot(cx - ax, cz - az);
    const h = 1.8 + Math.min(6, dist * 0.35);
    out.set(ax + (cx - ax) * u, 1.6 + Math.sin(Math.PI * u) * h, az + (cz - az) * u);
    return out;
  }

  update(dt) {
    if (!this.list.length) return;
    for (const b of this.list) {
      b.t += dt;
      const life = b.dur * b.laps;
      const fadeIn = Math.min(1, b.t / 0.4), fadeOut = Math.min(1, (life - b.t) / 0.6);
      const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      const pos = b.line.geometry.attributes.position;
      for (let i = 0; i < N; i++) { this.point(b, i / (N - 1), v); pos.setXYZ(i, v.x, v.y, v.z); }
      pos.needsUpdate = true;
      b.line.material.opacity = 0.9 * alpha;
      const u = (b.t % b.dur) / b.dur;
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      this.point(b, e, v); b.head.position.copy(v); b.head.material.opacity = alpha;
      b.trail.forEach((s, i) => { this.point(b, Math.max(0, e - (i + 1) * 0.025), v); s.position.copy(v); s.material.opacity = alpha * 0.5 * (1 - i / 7); });
      if (b.t >= life || b.from.dead || b.to.dead) b.done = true;
    }
    for (const b of this.list.filter((x) => x.done)) {
      this.scene.remove(b.line, b.head, ...b.trail); b.line.geometry.dispose();
    }
    this.list = this.list.filter((x) => !x.done);
  }
}
