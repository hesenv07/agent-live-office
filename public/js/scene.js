// Renderer, camera, lights, post-processing (bloom + tilt-shift), OrbitControls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

export class Stage {
  constructor(container) {
    this.container = container;
    this.mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    let q = null; try { q = localStorage.getItem('hq-quality'); } catch {}
    this.quality = q || (this.mobile ? 'medium' : 'high');
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, this.quality === 'high' ? 1.75 : 1.25));
    r.shadowMap.enabled = true;
    r.shadowMap.autoUpdate = false; // shadow map every 2nd frame (for 60 fps)
    this.frame = 0;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    container.appendChild(this.labels.domElement);

    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color('#e6e0d6');
    s.fog = new THREE.Fog('#e6e0d6', 70, 140);
    const pm = this.pmrem = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.3;
    this.env = {};
    const hl = new HDRLoader();
    for (const k of ['day', 'night']) hl.load(`/env/${k}.hdr`, (t) => { t.mapping = THREE.EquirectangularReflectionMapping; this.env[k] = pm.fromEquirectangular(t).texture; t.dispose(); this.setDaylight(this.k ?? 1); });

    // Lights: soft sky + sun (shadows) + warm fill
    this.hemi = new THREE.HemisphereLight('#fff7ec', '#8f8270', 0.7); s.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff1dc', 1.9);
    sun.position.set(-14, 26, 16);
    sun.castShadow = true;
    const sm = this.quality === 'high' ? 2048 : 1024; sun.shadow.mapSize.set(sm, sm);
    const sc = sun.shadow.camera; sc.left = -24; sc.right = 24; sc.top = 18; sc.bottom = -18; sc.near = 5; sc.far = 70;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    s.add(sun);
    const fill = this.fill = new THREE.DirectionalLight('#cfe0ff', 0.45); fill.position.set(18, 10, -6); s.add(fill);

    // Camera
    const cam = this.camera = new THREE.PerspectiveCamera(32, 1, 0.3, 300);
    this.home = { target: new THREE.Vector3(-1.2, 0, 1.2), dist: this.mobile ? 56 : 40, polar: 0.8, azim: 0.3 };
    this.cinema = { target: new THREE.Vector3(2, 0.9, -2.5), dist: 23, polar: 1.04, azim: 0.6 };
    this.view = 'cinema';
    // Navigation (v4): left button / one finger = pan (like a map), right button / two fingers = rotate,
    // wheel / pinch = zoom towards the cursor. The camera never drops below wall height (MIN_Y), the target stays inside the office.
    const c = this.controls = new OrbitControls(cam, r.domElement);
    c.enableDamping = true; c.dampingFactor = 0.09;
    c.minPolarAngle = 0.25; c.maxPolarAngle = 1.22;
    c.minDistance = 6; c.maxDistance = 95;
    c.screenSpacePanning = false;
    c.zoomToCursor = true; c.zoomSpeed = 1.1; c.panSpeed = 1.0; c.rotateSpeed = 0.7;
    c.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    c.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    c.addEventListener('start', () => { this.fly = null; });
    this.MIN_Y = 4.1;                       // above the walls (3.7) + logo wall
    this.keys = new Set(); this.vel = { x: 0, z: 0, r: 0, zoom: 0 };
    this._off = new THREE.Vector3(); this._mv = new THREE.Vector3(); this._sph = new THREE.Spherical();
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '=', '+', '-', '_'].includes(k)) { this.keys.add(k); e.preventDefault(); }
      if (k === 'r' || k === 'home') this.resetView(false, 'overview');
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    this.resetView(true);

    // Post-processing
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(s, cam));
    this.gtao = new GTAOPass(s, cam, 512, 512);
    { const orig = this.gtao.setSize.bind(this.gtao); this.gtao.setSize = (w, h) => orig(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5))); } // AO at half resolution
    this.gtao.blendIntensity = 0.85;
    this.gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.2, thickness: 1.0, scale: 1.0 });
    this.composer.addPass(this.gtao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1.25);
    this.composer.addPass(this.bloom);
    this.tiltH = new ShaderPass(HorizontalTiltShiftShader);
    this.tiltV = new ShaderPass(VerticalTiltShiftShader);
    this.tiltH.uniforms.r.value = this.tiltV.uniforms.r.value = 0.55;
    this.composer.addPass(this.tiltH); this.composer.addPass(this.tiltV);
    this.composer.addPass(new OutputPass());
    this.applyQuality();

    addEventListener('resize', () => this.resize());
    this.resize();
    this.resetView(true);
  }

  applyQuality() {
    const hi = this.quality === 'high';
    this.gtao.enabled = hi && new URLSearchParams(location.search).has('ao'); // AO: ?ao=1 (extra render pass, ~10 fps)
    this.tiltH.enabled = this.tiltV.enabled = hi;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? 1.5 : 1.15));
    this.shadowEvery = hi ? 3 : 5;
    this.resize?.();
  }
  setQuality(q) { this.quality = q; try { localStorage.setItem('hq-quality', q); } catch {} this.applyQuality(); }

  // k: 0 night .. 1 day
  setDaylight(k) {
    this.k = k;
    const env = k > 0.3 ? this.env.day : this.env.night;
    if (env) this.scene.environment = env;
    const c = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), k);
    const dusk = Math.max(0, 1 - Math.abs(k - 0.45) * 3.2);
    this.sun.intensity = 0.15 + 2.0 * k;
    this.sun.color.copy(c('#9db4ff', '#fff1dc')).lerp(new THREE.Color('#ffb070'), dusk * 0.6);
    // night: warm lamp light indoors (via the hemisphere light, cheap)
    this.hemi.intensity = 0.75 - 0.05 * k;
    this.hemi.color.copy(c('#ffd9a8', '#fff7ec'));
    this.hemi.groundColor.copy(c('#2a2630', '#8f8270'));
    this.fill.intensity = 0.2 + 0.25 * k;
    const bg = c('#1a1f30', '#e6e0d6');
    this.scene.background.copy(bg); this.scene.fog.color.copy(bg);
    this.scene.environmentIntensity = this.env.day ? 0.35 + 0.35 * k : 0.12 + 0.2 * k;
    this.renderer.toneMappingExposure = 0.95 + (1 - k) * 0.25;
    document.documentElement.style.setProperty('--bg', '#' + bg.getHexString());
    this.night = k < 0.3;
  }

  resetView(instant = false, view = this.view) {
    this.view = view;
    const h = view === 'cinema' ? this.cinema : this.home;
    const p = new THREE.Vector3().setFromSphericalCoords(h.dist, h.polar, h.azim).add(h.target);
    if (instant) { this.camera.position.copy(p); this.controls.target.copy(h.target); this.controls.update(); return; }
    this.fly = { from: this.camera.position.clone(), to: p, tf: this.controls.target.clone(), tt: h.target.clone(), t: 0 };
  }

  // Fly to a target: keep the current angle, but move to a pleasant 3/4 angle if it is too steep / too low
  focus(pos, dist = 20, polar = null) {
    const sph = this._sph.setFromVector3(this._off.copy(this.camera.position).sub(this.controls.target));
    const ph = polar ?? Math.min(1.05, Math.max(0.72, sph.phi));
    const tt = new THREE.Vector3(pos.x, pos.ty ?? 0.6, pos.z);
    const to = new THREE.Vector3().setFromSphericalCoords(dist, ph, sph.theta).add(tt);
    to.y = Math.max(to.y, this.MIN_Y);
    this.fly = { from: this.camera.position.clone(), to, tf: this.controls.target.clone(), tt, t: 0 };
  }
  rotateBy(a) { // button: rotate a radians around the target
    const t = this.controls.target.clone();
    const to = this._off.copy(this.camera.position).sub(t).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(t).clone();
    this.fly = { from: this.camera.position.clone(), to, tf: t.clone(), tt: t, t: 0 };
  }
  zoomBy(f) { // buttons: smooth zoom (towards the target)
    const off = this._off.copy(this.camera.position).sub(this.controls.target);
    const d = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, off.length() * f));
    const tt = this.controls.target.clone();
    const to = tt.clone().add(off.setLength(d)); to.y = Math.max(to.y, this.MIN_Y);
    this.fly = { from: this.camera.position.clone(), to, tf: tt.clone(), tt, t: 0 };
  }

  // keyboard: WASD / arrows = pan, Q/E = rotate, +/- = zoom
  keyNav(dt) {
    const K = this.keys, V = this.vel;
    const ax = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0);
    const az = (K.has('s') || K.has('arrowdown') ? 1 : 0) - (K.has('w') || K.has('arrowup') ? 1 : 0);
    const ar = (K.has('e') ? 1 : 0) - (K.has('q') ? 1 : 0);
    const ay = (K.has('=') || K.has('+') ? 1 : 0) - (K.has('-') || K.has('_') ? 1 : 0);
    const k = Math.min(1, dt * 7);
    V.x += (ax - V.x) * k; V.z += (az - V.z) * k; V.zoom += (ay - V.zoom) * k;
    const rTarget = ar * 1.4; V.r += (rTarget - V.r) * k;
    if (Math.abs(V.x) + Math.abs(V.z) + Math.abs(V.r) + Math.abs(V.zoom) < 0.002) { V.r = 0; return; }
    if (ax || az || ar || ay) this.fly = null;
    const cam = this.camera.position, t = this.controls.target;
    const off = this._off.copy(cam).sub(t);
    const dist = off.length();
    const th = Math.atan2(off.x, off.z);
    const sp = Math.max(6, dist) * 0.85 * dt;
    // the screen's "right" and "up" directions on the floor plane
    const mv = this._mv.set(Math.cos(th) * V.x + Math.sin(th) * V.z, 0, -Math.sin(th) * V.x + Math.cos(th) * V.z).multiplyScalar(sp);
    t.add(mv); cam.add(mv);
    if (Math.abs(V.r) > 0.001) { off.applyAxisAngle(THREE.Object3D.DEFAULT_UP, V.r * dt); cam.copy(t).add(off); }
    if (Math.abs(V.zoom) > 0.001) {
      const d = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, dist * (1 - V.zoom * dt * 1.3)));
      cam.copy(t).add(off.setLength(d));
    }
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h); this.labels.setSize(w, h);
    this.composer.setSize(w, h);
    this.composer.setPixelRatio?.(this.renderer.getPixelRatio());
    this.camera.aspect = w / h;
    // in portrait, pull back a little
    const span = (this.span || 37) / 37;
    const panels = w > 1100 ? (document.body.classList.contains('roster-open') ? 760 : 400) : 0; // roster + feed
    const vis = Math.max(0.55, (w - panels) / w);
    this.home.dist = (w < h ? 78 : 37 / vis) * Math.max(1, span * 0.95);
    this.home.target.set((this.spanCx ?? 1) + (w < h ? -0.5 : 4.2), 0, w < h ? 1.5 : 0.8);
    this.camera.updateProjectionMatrix();
    this.fitHome(w, h, panels);
    this.bloom.resolution.set(w / 2, h / 2);
    // cinema camera: close to the office centre, low 3/4
    this.cinema.target.set(w < h ? 1 : 4.5, 0.8, w < h ? -1 : -4.2);
    this.cinema.dist = w < h ? 36 : 27;
    this.tiltH.uniforms.h.value = 1 / w; this.tiltV.uniforms.v.value = 1 / h;
  }

  // "Overview" view: the whole office (incl. kitchen, game corner, WC, lobby) fits in the area outside the panels.
  // Projects the floor corners and adjusts the target and distance over a few iterations.
  fitHome(w, h, panels) {
    const B = this.bounds; if (!B || B.minZ == null) return;
    const cam = this.camera.clone(); cam.aspect = w / h; cam.updateProjectionMatrix();
    const H = this.home, pts = [];
    for (const x of [B.minX, B.maxX]) for (const z of [B.minZ, B.maxZ]) for (const y of [0, 2.6]) pts.push(new THREE.Vector3(x, y, z));
    const xr = 1 - (2 * panels) / w, top = 1 - 2 * 96 / h, bot = -1 + 2 * 80 / h; // KPIs at the top, buttons at the bottom
    const v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    for (let it = 0; it < 8; it++) {
      cam.position.setFromSphericalCoords(H.dist, H.polar, H.azim).add(H.target); cam.lookAt(H.target); cam.updateMatrixWorld(true);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      const sx = (x1 - x0) / (xr + 1), sy = (y1 - y0) / (top - bot), sc = Math.max(sx, sy) / 0.96;
      // shift the centre (in screen axes), then scale the distance
      const dxN = (x0 + x1) / 2 - (xr - 1) / 2, dyN = (y0 + y1) / 2 - (top + bot) / 2;
      const halfH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * H.dist, halfW = halfH * cam.aspect;
      right.setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize();
      up.setFromMatrixColumn(cam.matrixWorld, 1).setY(0).normalize();
      H.target.addScaledVector(right, dxN * halfW).addScaledVector(up, dyN * halfH / Math.cos(H.polar));
      H.dist *= sc;
    }
  }

  render(dt) {
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt * 1.6);
      const e = 1 - Math.pow(1 - f.t, 3);
      this.camera.position.lerpVectors(f.from, f.to, e);
      this.controls.target.lerpVectors(f.tf, f.tt, e);
      if (f.t >= 1) this.fly = null;
    }
    this.keyNav(dt);
    // keep the target within the office bounds (the camera shifts by the same amount — no rotation jump)
    const t = this.controls.target; const B = this.bounds || { minX: -18, maxX: 20 };
    const nx = Math.max(B.minX, Math.min(B.maxX, t.x)), nz = Math.max(-12, Math.min(12, t.z)), ny = Math.max(0, Math.min(3, t.y));
    if (nx !== t.x || nz !== t.z || ny !== t.y) { this.camera.position.x += nx - t.x; this.camera.position.z += nz - t.z; t.set(nx, ny, nz); }
    this.controls.update();
    // the camera never goes inside the walls
    if (this.camera.position.y < this.MIN_Y) { this.camera.position.y = this.MIN_Y; this.camera.lookAt(t); }
    // tilt-shift: weaker when zoomed in
    const d = this.camera.position.distanceTo(t);
    const k = Math.min(1, Math.max(0, (d - 14) / 30));
    const blur = this.view === 'cinema' ? 1.2 : 1.6 * k;
    this.tiltH.uniforms.h.value = blur / this.container.clientWidth;
    this.tiltV.uniforms.v.value = blur / this.container.clientHeight;
    if (this.frame++ % (this.shadowEvery || 2) === 0) this.renderer.shadowMap.needsUpdate = true;
    this.composer.render();
    this.labels.render(this.scene, this.camera);
  }
}
