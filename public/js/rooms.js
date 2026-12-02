// Office environment: floor, outer walls with windows (Baku sky), glass rooms, desks, monitors, decor.
// Rooms are built from ROOMS in layout.js; build() is called again when a department is added.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { prop } from './assets.js';
import { screenTex, allScrolling } from './screens.js';
import { FootballTV } from './football.js';
import { OFFICE } from './office-config.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEPT, ROOMS, PLACES, ROOM_HW as HW, ROOM_HD as HD, FLOOR, ENTRANCE, LOBBY, BOSS_PLAN, LOUNGE_TABLE, seatsFor, founderSeat, secretarySeat, DEFAULT_DESKS, SPECIAL_PERSONAS } from './layout.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
const MAT = {
  baseEdge: std('#3a3631', { roughness: 0.8 }),
  wall: std('#f1ece4', { roughness: 0.92 }),
  wallWood: std('#b98a5e', { roughness: 0.6 }),
  frame: std('#2a2d33', { roughness: 0.45, metalness: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#dbeef4', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0, reflectivity: 0.6, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }),
  alu: new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.32, metalness: 0.85 }),
  steel: new THREE.MeshStandardMaterial({ color: '#1e2024', roughness: 0.4, metalness: 0.7 }),
  dark: std('#23262c', { roughness: 0.5 }),
  paper: std('#fbfaf6', { roughness: 0.9 }),
  oak: '#c9a27a', oakDark: '#8a6446', metal: '#9aa3ad',
};
const WALL_TOP = 3.7;

function box(w, h, d, mat, x = 0, y = 0, z = 0, opts = {}) {
  const g = opts.r ? new RoundedBoxGeometry(w, h, d, 2, opts.r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  return m;
}
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.userData.canvas = c;
  return t;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

let WOOD = null;
const woodTex = () => WOOD || (WOOD = canvasTex(1024, 1024, (g, w, h) => {
  const r = rng(7); const rows = 8, pl = h / rows;
  for (let i = 0; i < rows; i++) {
    let x = -r() * 400;
    while (x < w) {
      const len = 300 + r() * 380, l = 0.62 + r() * 0.12;
      g.fillStyle = `hsl(${30 + r() * 6}, ${38 + r() * 10}%, ${l * 100}%)`; g.fillRect(x, i * pl, len, pl);
      g.globalAlpha = 0.08;
      for (let k = 0; k < 14; k++) { g.fillStyle = r() > 0.5 ? '#5b3b22' : '#fff3df'; g.fillRect(x, i * pl + r() * pl, len, 1 + r() * 2); }
      g.globalAlpha = 1; g.fillStyle = 'rgba(70,45,25,0.35)'; g.fillRect(x, i * pl, 2, pl); x += len;
    }
    g.fillStyle = 'rgba(70,45,25,0.3)'; g.fillRect(0, i * pl, w, 2);
  }
}, [6, 6]));
const carpetTex = (hex) => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = hex; g.fillRect(0, 0, w, h);
  const r = rng(hex.length * 99 + hex.charCodeAt(1));
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.fillRect(r() * w, r() * h, 2, 2); }
}, [3, 3]);

let OAK = null;
const oakTex = () => OAK || (OAK = canvasTex(1024, 256, (g, w, h) => {
  const r = rng(3); g.fillStyle = '#c8a27a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { const y = r() * h; g.strokeStyle = `rgba(${r() > 0.5 ? '120,80,45' : '235,205,165'},${0.08 + r() * 0.14})`; g.lineWidth = 0.6 + r() * 1.8; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 * r()); g.stroke(); }
}));
const concreteTex = () => canvasTex(512, 512, (g, w, h) => {
  const r = rng(9); g.fillStyle = '#c9c6c0'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = 150 + r() * 90; g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.12)`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
  g.strokeStyle = 'rgba(90,85,80,0.25)'; g.lineWidth = 1.2; g.strokeRect(0, 0, w, h);
}, [1, 1]);
const tileTex = (hex) => canvasTex(512, 512, (g, w, h) => {
  const r = rng(hex.charCodeAt(2) * 13); const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    g.fillStyle = hex; g.fillRect(i * s, j * s, s, s);
    g.globalAlpha = 0.05 + r() * 0.05; g.fillStyle = r() > 0.5 ? '#000' : '#fff'; g.fillRect(i * s, j * s, s, s); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(0,0,0,0.05)';
    for (let k = 0; k < 40; k++) { const o = r() * s; g.beginPath(); if ((i + j) % 2) { g.moveTo(i * s + o, j * s); g.lineTo(i * s + o, j * s + s); } else { g.moveTo(i * s, j * s + o); g.lineTo(i * s + s, j * s + o); } g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.strokeRect(i * s + 0.5, j * s + 0.5, s - 1, s - 1);
  }
}, [HW * 2 / 2, HD * 2 / 2]);


// ---------- v4: luxury textures (canvas, created once) ----------
const once = (f) => { let v = null; return () => v || (v = f()); };
const crestTex = once(() => canvasTex(512, 512, (g, w, h) => {
  const c = w / 2;
  const grd = g.createRadialGradient(c, c, 20, c, c, c); grd.addColorStop(0, '#24305a'); grd.addColorStop(1, '#101731');
  g.fillStyle = grd; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d9ad45'; g.lineWidth = 14; g.beginPath(); g.arc(c, c, c - 22, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.arc(c, c, c - 44, 0, Math.PI * 2); g.stroke();
  // laurel wreath
  g.fillStyle = '#d9ad45';
  for (const side of [-1, 1]) for (let i = 0; i < 11; i++) {
    const a = Math.PI / 2 + side * (0.35 + i * 0.2); const rr = c - 92;
    g.save(); g.translate(c + Math.cos(a) * rr, c + Math.sin(a) * rr); g.rotate(a + side * 0.9);
    g.beginPath(); g.ellipse(0, 0, 22, 9, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.fillStyle = '#f0cf6e'; g.font = '700 230px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 10; g.fillText('N', c, c + 14);
  g.shadowBlur = 0; g.beginPath(); // crown
  const cy = c - 150; g.moveTo(c - 60, cy + 30); g.lineTo(c - 60, cy - 6); g.lineTo(c - 30, cy + 14); g.lineTo(c, cy - 22); g.lineTo(c + 30, cy + 14); g.lineTo(c + 60, cy - 6); g.lineTo(c + 60, cy + 30); g.closePath(); g.fill();
}));
const persianTex = once(() => canvasTex(1024, 800, (g, w, h) => {
  g.fillStyle = '#7b1626'; g.fillRect(0, 0, w, h);
  const r = rng(77);
  // field pattern
  g.globalAlpha = 0.35;
  for (let y = 60; y < h; y += 54) for (let x = 60 + ((y / 54) % 2) * 27; x < w; x += 54) { g.fillStyle = r() > 0.5 ? '#c9973d' : '#1d2a52'; g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 12, y); g.lineTo(x, y + 12); g.lineTo(x - 12, y); g.closePath(); g.fill(); }
  g.globalAlpha = 1;
  // borders
  const band = (m, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.strokeRect(m, m, w - 2 * m, h - 2 * m); };
  band(22, '#1d2a52', 40); band(48, '#d9ad45', 8); band(72, '#1d2a52', 18); band(90, '#d9ad45', 4);
  for (let x = 30; x < w - 20; x += 36) { g.fillStyle = '#d9ad45'; g.beginPath(); g.arc(x, 22, 6, 0, Math.PI * 2); g.arc(x, h - 22, 6, 0, Math.PI * 2); g.fill(); }
  // central medallion
  const cx = w / 2, cy = h / 2;
  g.fillStyle = '#1d2a52'; g.beginPath(); g.ellipse(cx, cy, 210, 160, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d9ad45'; g.lineWidth = 8; g.beginPath(); g.ellipse(cx, cy, 196, 148, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#b3253a'; g.beginPath(); g.ellipse(cx, cy, 120, 90, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d9ad45'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(a) * 150, cy + Math.sin(a) * 112, 16, 8, a, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.arc(cx, cy, 30, 0, Math.PI * 2); g.fill();
  // edge fringes
  g.fillStyle = '#efe6d2'; for (let y = 0; y < h; y += 6) { g.fillRect(0, y, 8, 3); g.fillRect(w - 8, y, 8, 3); }
}));
const bannerTex = once(() => canvasTex(256, 672, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, '#5e0d18'); grd.addColorStop(0.5, '#8d1626'); grd.addColorStop(1, '#5e0d18');
  g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h - 60); g.lineTo(w / 2, h); g.lineTo(0, h - 60); g.closePath(); g.fill();
  g.strokeStyle = '#d9ad45'; g.lineWidth = 8; g.beginPath(); g.moveTo(14, 10); g.lineTo(w - 14, 10); g.lineTo(w - 14, h - 66); g.lineTo(w / 2, h - 16); g.lineTo(14, h - 66); g.closePath(); g.stroke();
  g.fillStyle = '#e9c66a'; g.font = '700 150px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', w / 2, h * 0.42);
  g.font = '60px serif'; for (const [x, y] of [[w / 2, 110], [70, 560], [w - 70, 560]]) g.fillText('✦', x, y);
}));
const azFlagTex = once(() => canvasTex(192, 124, (g, w, h) => {
  g.fillStyle = '#00b5e2'; g.fillRect(0, 0, w, h / 3); g.fillStyle = '#ef3340'; g.fillRect(0, h / 3, w, h / 3); g.fillStyle = '#509e2f'; g.fillRect(0, (2 * h) / 3, w, h / 3);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2 - 5, h / 2, 14, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ef3340'; g.beginPath(); g.arc(w / 2, h / 2, 11.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.save(); g.translate(w / 2 + 14, h / 2); g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? 3 : 7; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.restore();
}));
const napFlagTex = once(() => canvasTex(192, 124, (g, w, h) => {
  g.fillStyle = '#141a2e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9ad45'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = '#e9c66a'; g.font = '700 84px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', w / 2, h / 2 + 4);
}));
const globeTex = once(() => canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#d8c79a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#7a5a32'; const r = rng(5);
  for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * w, 20 + r() * (h - 40), 10 + r() * 28, 6 + r() * 16, r() * 3, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = 'rgba(80,60,30,0.4)'; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
}));
function checkerTex(a, b, repeat) {
  return canvasTex(128, 128, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2); g.strokeStyle = 'rgba(0,0,0,0.08)'; g.strokeRect(0.5, 0.5, w / 2, h / 2); g.strokeRect(w / 2 + 0.5, h / 2 + 0.5, w / 2, h / 2); }, repeat);
}
function subwayTex(repeat) {
  return canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#c8c3ba'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = -1; x < 5; x++) { g.fillStyle = '#f6f4ef'; g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); } }, repeat);
}

// Monitor screens: code (working), desktop (idle)
function codeTex(color) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#0c1220'; g.fillRect(0, 0, w, h);
    const r = rng(color.charCodeAt(1) * 31 + color.charCodeAt(3));
    const cols = [color, '#e8edf7', '#8fa0c0', color, '#c8a2ff', '#7fe3a8'];
    for (let y = 8; y < h; y += 14) {
      let x = 10 + Math.floor(r() * 4) * 14; const n = 1 + Math.floor(r() * 4);
      for (let k = 0; k < n && x < w - 20; k++) { const len = 16 + r() * 70; g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.9; g.fillRect(x, y, len, 6); x += len + 8; }
    }
    g.globalAlpha = 1;
  }, [1, 0.5]);
}
function desktopTex(color) {
  return canvasTex(256, 160, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#1a2033'); grd.addColorStop(1, color); g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.25; g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(14, 14 + i * 26, 20, 18); g.globalAlpha = 1;
  });
}

// ---------- Baku sky (behind the windows) ----------
export function drawSky(c, k, hour) {
  const g = c.getContext('2d'); const W = c.width, H = c.height;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const dusk = Math.max(0, 1 - Math.abs(k - 0.45) * 3.2);
  const top = mix(mix([12, 18, 40], [96, 160, 222], k), [210, 120, 110], dusk * 0.6);
  const bot = mix(mix([30, 34, 70], [206, 228, 244], k), [255, 178, 120], dusk * 0.8);
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, `rgb(${top})`); grd.addColorStop(1, `rgb(${bot})`);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // sun / moon
  const sx = W * (0.15 + 0.7 * (((hour - 6) / 13) % 1 + 1) % 1);
  if (k > 0.15) { g.fillStyle = `rgba(255,240,200,${0.5 * k + 0.3})`; g.beginPath(); g.arc(sx, H * (0.55 - 0.35 * k), 26, 0, Math.PI * 2); g.fill(); }
  else { g.fillStyle = 'rgba(235,240,255,0.9)'; g.beginPath(); g.arc(W * 0.78, H * 0.22, 18, 0, Math.PI * 2); g.fill(); for (let i = 0; i < 70; i++) { const r = rng(i); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(r() * W, r() * H * 0.5, 2, 2); } }
  // sea strip (Caspian)
  g.fillStyle = `rgba(${mix([20, 30, 60], [70, 130, 170], k)},1)`; g.fillRect(0, H * 0.86, W, H * 0.14);
  // skyline: buildings + Flame Towers
  const r = rng(42);
  const night = 1 - k;
  const bcol = mix([24, 28, 46], [120, 136, 160], k);
  let x = 0;
  while (x < W) {
    const bw = 30 + r() * 70, bh = H * (0.12 + r() * 0.28);
    g.fillStyle = `rgb(${bcol})`; g.fillRect(x, H * 0.86 - bh, bw - 4, bh);
    if (night > 0.3) { g.fillStyle = `rgba(255,214,140,${0.8 * night})`; for (let wy = H * 0.86 - bh + 8; wy < H * 0.84; wy += 12) for (let wx = x + 5; wx < x + bw - 10; wx += 10) if (r() > 0.55) g.fillRect(wx, wy, 4, 5); }
    x += bw;
  }
  const flame = (fx, fw, fh) => {
    g.beginPath(); g.moveTo(fx - fw / 2, H * 0.86); g.quadraticCurveTo(fx - fw / 2, H * 0.86 - fh * 0.6, fx, H * 0.86 - fh);
    g.quadraticCurveTo(fx + fw * 0.6, H * 0.86 - fh * 0.5, fx + fw / 2, H * 0.86); g.closePath();
    if (night > 0.4) { const fg = g.createLinearGradient(0, H * 0.86 - fh, 0, H * 0.86); fg.addColorStop(0, '#ffcf4a'); fg.addColorStop(0.5, '#ff6a2a'); fg.addColorStop(1, '#b0201a'); g.fillStyle = fg; }
    else g.fillStyle = `rgb(${mix([60, 80, 110], [150, 175, 200], k)})`;
    g.fill();
  };
  flame(W * 0.42, 70, H * 0.62); flame(W * 0.47, 60, H * 0.52); flame(W * 0.375, 56, H * 0.48);
}

// ---------- walls ----------
function wallSeg(group, x1, z1, x2, z2, h, kind, gaps = []) {
  const horiz = Math.abs(z2 - z1) < 1e-6;
  const a = horiz ? Math.min(x1, x2) : Math.min(z1, z2);
  const b = horiz ? Math.max(x1, x2) : Math.max(z1, z2);
  const fixed = horiz ? z1 : x1;
  const segs = []; let cur = a;
  for (const g of [...gaps].sort((p, q) => p.c - q.c)) { segs.push([cur, g.c - g.w / 2]); cur = g.c + g.w / 2; }
  segs.push([cur, b]);
  for (const [s, e] of segs) {
    const len = e - s; if (len <= 0.05) continue;
    const mid = (s + e) / 2;
    const place = (m) => { if (horiz) { m.position.x = mid; m.position.z = fixed; } else { m.position.z = mid; m.position.x = fixed; m.rotation.y = Math.PI / 2; } return m; };
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(len, h - 0.08), MAT.glass);
    glass.renderOrder = 2; place(glass); glass.position.y = h / 2; group.add(glass);
    const top = place(box(len, 0.05, 0.06, MAT.frame)); top.position.y = h - 0.05; group.add(top);
    group.add(place(box(len, 0.06, 0.07, MAT.frame)));
    const n = Math.max(1, Math.round(len / 1.8));
    for (let i = 0; i <= n; i++) {
      const p = box(0.05, h, 0.06, MAT.frame); const t = s + (len * i) / n;
      if (horiz) { p.position.x = t; p.position.z = fixed; } else { p.position.z = t; p.position.x = fixed; }
      p.position.y = h / 2; group.add(p);
    }
  }
}

function signDraw(c, text, color, sub, n) {
  const g = c.getContext('2d'); const w = c.width, h = c.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(18,20,26,0.94)'; roundRect(g, 4, 4, w - 8, h - 8, 44); g.fill();
  g.fillStyle = color; roundRect(g, 36, 40, 56, 56, 14); g.fill();
  g.font = '700 96px -apple-system, Inter, system-ui, sans-serif'; g.fillStyle = '#fff'; g.textBaseline = 'middle';
  g.fillText(text, 116, 70);
  g.font = '600 40px -apple-system, Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText(sub, 40, 166);
  const label = n > 0 ? `● ${n} working` : 'quiet';
  g.font = '800 54px -apple-system, Inter, system-ui, sans-serif';
  const tw = g.measureText(label).width + 50;
  g.fillStyle = n > 0 ? '#3BE38B' : 'rgba(255,255,255,0.12)'; roundRect(g, w - tw - 36, 130, tw, 76, 38); g.fill();
  g.fillStyle = n > 0 ? '#06210f' : 'rgba(255,255,255,0.6)'; g.fillText(label, w - tw - 11, 170);
}

function papers(x, z, y) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const p = box(0.24, 0.012, 0.32, MAT.paper, 0, i * 0.013, 0, { cast: false }); p.rotation.y = (i - 1) * 0.12; g.add(p); }
  g.position.set(x, y, z); return g;
}

export class Office {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); scene.add(this.group);
    this.seats = new Map(); this.pickables = []; this.screens = []; this.signs = {}; this.nightLights = []; this.lampGlows = [];
    this.codeTex = {}; this.deskTex = {};
    this.skyCanvas = document.createElement('canvas'); this.skyCanvas.width = 2048; this.skyCanvas.height = 512;
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas); this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyTex.wrapS = THREE.RepeatWrapping;
  }

  clear() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.seats.clear(); this.pickables = []; this.screens = []; this.signs = {}; this.nightLights = []; this.lampGlows = []; this.leds = []; this.flags = []; this.arcadeScreen = null; this.fx = []; this.stalls = null; this.tv = null;
  }

  // roster: [{dept, seatIndex, desk, persona}] — for desk accessories
  build(roster = []) {
    this.clear();
    const G = this.group;
    const W = FLOOR.maxX - FLOOR.minX, D = FLOOR.maxZ - FLOOR.minZ;
    const cx = (FLOOR.maxX + FLOOR.minX) / 2, cz = (FLOOR.maxZ + FLOOR.minZ) / 2;
    const base = box(W + 0.6, 0.6, D + 0.6, MAT.baseEdge, cx, -0.62, cz); base.castShadow = false; G.add(base);
    const wood = new THREE.MeshStandardMaterial({ color: '#ffffff', map: concreteTex(), roughness: 0.32, metalness: 0, envMapIntensity: 0.8 });
    wood.map.repeat.set(W / 3, D / 3); wood.map.needsUpdate = true;
    const floor = box(W, 0.02, D, wood, cx, -0.02, cz); floor.castShadow = false; G.add(floor);
    this.buildOuterWalls();
    const rosterBy = {};
    for (const r of roster) (rosterBy[r.dept] ||= [])[r.seatIndex] = r;
    for (const [key, r] of Object.entries(ROOMS)) this.buildRoom(key, r, rosterBy[key] || []);
    this.buildCorridor();
    this.buildEntrance();
    this.buildKitchen();
    this.buildWC();
    this.buildGameroom();
    this.optimize();
  }

  // Merge static geometry by material: ~1400 draw calls → ~150 (for 60 fps)
  optimize() {
    const keep = new Set([...this.screens, ...this.pickables]);
    for (const s of this.seats.values()) if (s.cup) keep.add(s.cup);
    for (const o of [this.arcadeScreen, ...(this.flags || []), ...(this.leds || []), ...(this.fx || [])]) if (o) keep.add(o);
    this.group.updateMatrixWorld(true);
    const groups = new Map();
    this.group.traverse((m) => {
      if (!m.isMesh || m.isSkinnedMesh || keep.has(m) || Array.isArray(m.material) || m.morphTargetInfluences) return;
      let p = m; let skip = false; while (p) { if (keep.has(p)) { skip = true; break; } p = p.parent; } if (skip) return;
      const k = m.material.uuid + (m.castShadow ? 's' : '') + (m.renderOrder || 0);
      (groups.get(k) || groups.set(k, []).get(k)).push(m);
    });
    let before = 0, after = 0;
    for (const list of groups.values()) {
      before += list.length;
      if (list.length < 2) { after++; continue; }
      const hasUv = list.every((m) => m.geometry.attributes.uv);
      const geos = [];
      for (const m of list) {
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name) || (name === 'uv' && !hasUv)) g.deleteAttribute(name);
        for (const name of ['position', 'normal', 'uv']) {
          const a = g.attributes[name]; if (!a) continue;
          if (a.normalized || !(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute) {
            const f = new Float32Array(a.count * a.itemSize);
            for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent ? a.getComponent(i, c) : [a.getX, a.getY, a.getZ][c].call(a, i);
            g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
          }
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        g.applyMatrix4(m.matrixWorld);
        geos.push(g);
      }
      let merged = null;
      try { merged = mergeGeometries(geos, false); } catch { merged = null; }
      if (!merged) { after += list.length; continue; }
      const mm = new THREE.Mesh(merged, list[0].material);
      mm.castShadow = list[0].castShadow; mm.receiveShadow = true; mm.renderOrder = list[0].renderOrder;
      for (const m of list) m.parent.remove(m);
      this.group.add(mm); after++;
    }
    console.info(`[HQ] static meshes: ${before} → ${after}`);
  }

  buildOuterWalls() {
    const G = this.group;
    const nz = -6.5 - HD - 0.12, wx = FLOOR.minX + 0.72;
    const xEnd = FLOOR.maxX;
    // north wall: solid below, ribbon window above (Baku sky)
    G.add(box(xEnd - wx, 2.7, 0.2, MAT.wall, (xEnd + wx) / 2, 0, nz));
    G.add(box(xEnd - wx, 0.18, 0.24, MAT.wall, (xEnd + wx) / 2, WALL_TOP - 0.18, nz));
    const skyN = new THREE.Mesh(new THREE.PlaneGeometry(xEnd - wx, 0.82), new THREE.MeshBasicMaterial({ map: this.skyTex, toneMapped: false }));
    skyN.position.set((xEnd + wx) / 2, 2.7 + 0.41, nz - 0.02); G.add(skyN); this.skyN = skyN;
    this.skyTex.repeat.set((xEnd - wx) / 22, 1);
    for (let x = wx; x <= xEnd + 0.01; x += 1.6) G.add(box(0.07, 0.82, 0.12, MAT.frame, x, 2.7, nz + 0.06));
    G.add(box(xEnd - wx, 0.05, 0.14, MAT.frame, (xEnd + wx) / 2, 2.68, nz + 0.06));
    for (let x = wx + 0.6; x < xEnd - 0.4; x += 0.42) G.add(box(0.2, 1.9, 0.04, MAT.wallWood, x, 0.35, nz + 0.11, { cast: false }));
    G.add(box(xEnd - wx, 0.12, 0.05, MAT.dark, (xEnd + wx) / 2, 0, nz + 0.12, { cast: false }));
    // west wall: full-height windows
    const zA = nz, zB = FLOOR.maxZ - 0.2;
    G.add(box(0.2, 0.75, zB - zA, MAT.wall, wx, 0, (zA + zB) / 2));
    G.add(box(0.2, 0.3, zB - zA, MAT.wall, wx, WALL_TOP - 0.3, (zA + zB) / 2));
    const skyTexW = this.skyTex.clone(); skyTexW.repeat.set((zB - zA) / 22, 1); skyTexW.offset.x = 0.37; skyTexW.needsUpdate = true; this.skyTexW = skyTexW;
    const skyW = new THREE.Mesh(new THREE.PlaneGeometry(zB - zA, WALL_TOP - 1.05), new THREE.MeshBasicMaterial({ map: skyTexW, toneMapped: false }));
    skyW.rotation.y = Math.PI / 2; skyW.position.set(wx - 0.05, 0.75 + (WALL_TOP - 1.05) / 2, (zA + zB) / 2); G.add(skyW); this.skyW = skyW;
    for (let z = zA; z <= zB + 0.01; z += 1.5) G.add(box(0.12, WALL_TOP - 1.05, 0.07, MAT.frame, wx + 0.06, 0.75, z));
  }

  buildRoom(key, r, rosterSeats) {
    const G = new THREE.Group(); this.group.add(G);
    const dept = DEPT[key];
    const f = box(HW * 2 - 0.1, 0.03, HD * 2 - 0.1, std('#ffffff', { map: key === 'boss' || key === 'lounge' ? woodTex().clone() : tileTex(dept.floor), roughness: key === 'boss' || key === 'lounge' ? 0.5 : 0.97 }), r.cx, 0, r.cz, { cast: false });
    if (key === 'boss' || key === 'lounge') { f.material.map.repeat.set(2.2, 2.2); f.material.color.set(key === 'boss' ? '#d9c3a3' : '#e6ddd2'); f.material.map.needsUpdate = true; }
    f.userData.room = key; G.add(f); this.pickables.push(f);
    const em = new THREE.MeshStandardMaterial({ color: dept.color, emissive: dept.color, emissiveIntensity: 0.6 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(HW * 2 - 0.1, 0.035, 0.06), em); e.position.set(r.cx, 0.02, r.cz + s * (HD - 0.08)); G.add(e);
      const e2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, HD * 2 - 0.1), em); e2.position.set(r.cx + s * (HW - 0.08), 0.02, r.cz); G.add(e2);
    }
    const x0 = r.cx - HW, x1 = r.cx + HW, z0 = r.cz - HD, z1 = r.cz + HD;
    const doorGap = [{ c: r.cx + r.door, w: 1.7 }];
    const westOuter = r.col === 0, eastEnd = !Object.values(ROOMS).some((o) => o.col > r.col && o.row === r.row);
    if (r.row === 'back') {
      wallSeg(G, x0, z1, x1, z1, 2.45, 'glass', doorGap);
      if (!westOuter) wallSeg(G, x0, z0, x0, z1, 2.45, 'glass');
      wallSeg(G, x1, z0, x1, z1, eastEnd ? 1.1 : 2.45, 'glass');
    } else {
      wallSeg(G, x0, z0, x1, z0, 2.45, 'glass', doorGap);
      wallSeg(G, x0, z1, x1, z1, 1.05, 'glass');
      if (!westOuter) wallSeg(G, x0, z0, x0, z1, 2.45, 'glass');
      wallSeg(G, x1, z0, x1, z1, eastEnd ? 1.05 : 2.45, 'glass');
    }
    // room sign (live count)
    if (key !== 'lounge') {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 240;
      const sub = key === 'boss' ? 'Founder (CEO) + Chief of Staff' : (dept.folder || '');
      signDraw(c, dept.name, dept.color, sub, 0);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.68), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
      const onGlass = r.row === 'front';
      sign.position.set(r.cx + (key === 'boss' ? BOSS_PLAN.chiefX : -2.2), onGlass ? 2.05 : 2.25, z0 + (onGlass ? 0.06 : 0.16));
      sign.userData.room = key; this.pickables.push(sign);
      G.add(sign);
      this.signs[key] = { c, tex, name: dept.name, color: dept.color, sub, n: -1 };
    }
    // night light (pendant lamp)

    // linear pendant LED lamps
    const lampMat = this._lamp || (this._lamp = new THREE.MeshStandardMaterial({ color: '#d9dcdf', roughness: 0.4, metalness: 0.5 }));
    for (const dz of [-2.0, 1.6]) for (const dx of key === 'boss' ? [BOSS_PLAN.chiefX] : [-2.5, 2.5]) {
      const bar = box(1.6, 0.03, 0.06, lampMat, r.cx + dx, 2.95, r.cz + dz, { cast: false }); G.add(bar);
      this._glowMat ||= new THREE.MeshBasicMaterial({ color: '#fff4e2', toneMapped: false });
      const glow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.008, 0.03), this._glowMat); glow.position.set(r.cx + dx, 2.985, r.cz + dz); G.add(glow); this.lampGlows.push(glow);
      for (const sx of [-0.65, 0.65]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.7, 3), lampMat); w.position.set(r.cx + dx + sx, 3.33, r.cz + dz); G.add(w); }
    }
    if (key === 'lounge') { this.buildLounge(G, r); return; }
    if (key === 'boss') { this.buildBoss(G, r); return; }
    for (const s of seatsFor(key)) {
      const ro = rosterSeats[s.index];
      const deskProps = s.chief ? SPECIAL_PERSONAS.chief.desk : ro?.desk || DEFAULT_DESKS[s.index % DEFAULT_DESKS.length];
      this.buildDesk(G, s, dept.color, deskProps);
      this.seats.set(s.id, s);
    }
    this.decorate(G, key, r);
  }

  buildDesk(G, s, color, deskProps = ['monitor'], opts = {}) {
    const { x, z } = s.desk;
    const face = s.heading === 0 ? -1 : 1;
    s.color = color;
    let top;
    if (opts.exec) { const desk = prop('exec-desk', { w: 2.1 }); desk.position.set(x, 0, z); if (face < 0) desk.rotation.y = Math.PI; G.add(desk); top = (desk.userData.size?.y || 0.76) - 0.005; }
    else if (opts.reception) { top = this.receptionDesk(G, x, z, face); }
    else { top = this.modernDesk(G, x, z, face, color); }
    s.deskTop = top;
    const chair = prop('office-chair', { h: 1.05, colors: { Chair: opts.exec ? '#4a2c1e' : opts.reception ? '#e9e2d6' : '#2f3540', Grey: '#5c626b' } });
    chair.position.set(s.seat.x, 0, s.seat.z + 0.14 * face); chair.rotation.y = face > 0 ? Math.PI : 0; G.add(chair); s.chair = chair;
    // coffee cup (on the desk)
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.09, 12), std('#f4f1ea', { roughness: 0.5 }));
    cup.position.set(x + 0.5 * face, top + 0.045, z + face * 0.22); cup.castShadow = true; G.add(cup); s.cup = cup;
    s.screens = [];
    const monZ = z - face * 0.16;
    const addMon = (mx, w, rotY = 0) => {
      const mon = prop('monitor', { w }); mon.position.set(mx, top, monZ); mon.rotation.y = (face > 0 ? 0 : Math.PI) + rotY; G.add(mon);
      const sz = mon.userData.size;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 0.9, sz.y * 0.62), new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false }));
      scr.position.set(0, sz.y * 0.6, sz.z * 0.5 - 0.035); mon.add(scr);
      s.screens.push(scr); this.screens.push(scr);
    };
    const has = (p) => deskProps.includes(p);
    if (has('dual')) { addMon(x - 0.3, 0.56, 0.22 * face); addMon(x + 0.3, 0.56, -0.22 * face); }
    else if (has('wide')) addMon(x, 1.0);
    else if (has('monitor')) addMon(x + (has('laptop') ? -0.18 : 0), 0.62);
    if (has('laptop')) {
      const lp = prop('laptop', { w: 0.34, colors: { metal: '#b7bec7' } });
      lp.position.set(x + (has('monitor') ? 0.42 : 0), top, z + face * 0.02); lp.rotation.y = face > 0 ? Math.PI : 0; G.add(lp);
      if (!has('monitor') && !has('dual')) {
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.18), new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false }));
        scr.position.set(x, top + 0.13, z - face * 0.07); scr.rotation.x = -0.25 * face; if (face < 0) scr.rotation.y = Math.PI;
        G.add(scr); s.screens.push(scr); this.screens.push(scr);
      }
    }
    if (!(has('laptop') && !has('monitor') && !has('dual'))) {
      const kb = prop('keyboard', { w: 0.42, colors: { metalDark: '#2a2e35', metalMedium: '#4a5059' } }); kb.position.set(x, top, z + face * 0.17); if (face < 0) kb.rotation.y = Math.PI; G.add(kb);
    }
    const ms = prop('mouse', { w: 0.06 }); ms.position.set(x + 0.3, top, z + face * 0.18); G.add(ms);
    if (has('papers')) G.add(papers(x - 0.48, z + face * 0.05, top));
    if (has('drawpad')) { const d = box(0.4, 0.015, 0.28, MAT.dark, x + 0.05, top, z + face * 0.2, { r: 0.006 }); G.add(d); }
    if (has('controller')) { const c = box(0.16, 0.035, 0.09, std('#2b2f3a'), x - 0.42, top, z + face * 0.15, { r: 0.015 }); c.rotation.y = 0.3; G.add(c); }
    if (has('mic')) { const m = prop('mic', { h: 0.42 }); m.position.set(x - 0.45, top, z + face * 0.1); G.add(m); }
    if (has('tablet')) { const t = box(0.22, 0.012, 0.3, MAT.dark, x - 0.48, top, z + face * 0.12, { r: 0.004 }); t.rotation.y = 0.3; G.add(t); }
    if ((s.index ?? 0) % 4 === 1) { const p = prop('plant-small', { h: 0.3, colors: { wood: '#e9e4dc', woodDark: '#bfb6a8' } }); p.position.set(x - 0.56, top, z - face * 0.2); G.add(p); }
  }

  // Secretary's reception desk: white lacquer body, tall counter on the guest side + gold stripe
  receptionDesk(G, x, z, face) {
    const W = 1.7, D = 0.72, T = 0.74; const M = this.luxMats();
    const white = this._lacq || (this._lacq = std('#f6f3ee', { roughness: 0.22 }));
    const topM = new THREE.Mesh(new RoundedBoxGeometry(W, 0.04, D, 2, 0.015), new THREE.MeshStandardMaterial({ map: oakTex(), roughness: 0.4 })); topM.position.set(x, T, z); topM.castShadow = topM.receiveShadow = true; G.add(topM);
    for (const sx of [-1, 1]) G.add(box(0.06, T - 0.02, D - 0.06, white, x + sx * (W / 2 - 0.05), 0, z));
    const fz = z - face * (D / 2 + 0.05);
    const front = new THREE.Mesh(new RoundedBoxGeometry(W + 0.2, 1.08, 0.1, 2, 0.03), white); front.position.set(x, 0.54, fz); front.castShadow = front.receiveShadow = true; G.add(front);
    G.add(box(W + 0.24, 0.035, 0.18, M.walnut, x, 1.08, fz));
    G.add(box(W, 0.025, 0.012, M.gold, x, 0.2, fz - face * 0.056, { cast: false }));
    G.add(box(W, 0.025, 0.012, M.gold, x, 0.92, fz - face * 0.056, { cast: false }));
    return T + 0.02;
  }

  // Modern office desk: oak top, thin black metal legs, fabric divider at the back
  modernDesk(G, x, z, face, color) {
    const W = 1.4, D = 0.72, T = 0.74;
    const oak = this._oakMat || (this._oakMat = new THREE.MeshStandardMaterial({ map: oakTex(), roughness: 0.55, metalness: 0 }));
    const topM = new THREE.Mesh(new RoundedBoxGeometry(W, 0.035, D, 2, 0.012), oak); topM.position.set(x, T, z); topM.castShadow = topM.receiveShadow = true; G.add(topM);
    for (const sx of [-1, 1]) {
      const leg = box(0.04, T - 0.02, D - 0.1, MAT.steel, x + sx * (W / 2 - 0.08), 0, z); G.add(leg);
      G.add(box(0.05, 0.02, D - 0.04, MAT.steel, x + sx * (W / 2 - 0.08), 0, z));
    }
    G.add(box(W - 0.2, 0.04, 0.03, MAT.steel, x, T - 0.12, z - face * (D / 2 - 0.08)));
    // fabric divider (far edge of the desk)
    const felt = this._felt?.[color] || ((this._felt ||= {})[color] = new THREE.MeshStandardMaterial({ color: new THREE.Color('#b9bcc0').lerp(new THREE.Color(color), 0.22), roughness: 1 }));
    G.add(box(W, 0.3, 0.03, felt, x, T + 0.017, z - face * (D / 2 + 0.01), { r: 0.01 }));
    return T + 0.017;
  }

  // ---------- Executive: CEO "throne" office + Chief of Staff + secretary in the front room ----------
  luxMats() {
    if (this._lux) return this._lux;
    this._lux = {
      walnut: new THREE.MeshStandardMaterial({ map: oakTex(), color: '#6a4028', roughness: 0.38, metalness: 0.05 }),
      walnutDark: std('#2c1a10', { roughness: 0.45 }),
      gold: new THREE.MeshStandardMaterial({ color: '#d9ad45', roughness: 0.25, metalness: 1, envMapIntensity: 1.4 }),
      velvet: std('#7a1424', { roughness: 0.92 }),
      leather: std('#1f3d2e', { roughness: 0.55 }),
      ivory: std('#f3efe6', { roughness: 0.3 }),
      glow: new THREE.MeshBasicMaterial({ color: '#ffe2a8', toneMapped: false }),
    };
    return this._lux;
  }

  buildBoss(G, r) {
    const M = this.luxMats(); const B = BOSS_PLAN;
    const cx = r.cx, cz = r.cz, z0 = cz - HD;
    // Chief of Staff's desk (east-back)
    for (const s of seatsFor('boss')) { this.buildDesk(G, s, DEPT.boss.color, SPECIAL_PERSONAS.chief.desk); this.seats.set(s.id, s); }
    // glass partition: front room (secretary) | CEO office; passage at x=gateX
    const pz = cz + B.partZ, px = cx + B.partX;
    wallSeg(G, px, pz, cx + HW, pz, 2.45, 'glass', [{ c: cx + B.gateX, w: 1.05 }]);
    wallSeg(G, px, pz, px, cz + HD, 2.45, 'glass');
    // gold plaque next to the passage
    const plq = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#141a2e'; roundRect(g, 4, 4, w - 8, h - 8, 18); g.fill(); g.strokeStyle = '#d9ad45'; g.lineWidth = 6; roundRect(g, 12, 12, w - 24, h - 24, 12); g.stroke(); g.fillStyle = '#e9c66a'; g.font = '700 54px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${OFFICE.founder.name.toUpperCase()} · CEO`, w / 2, h / 2 + 2); });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.27), new THREE.MeshBasicMaterial({ map: plq, toneMapped: false })); pl.position.set(cx + B.gateX + 1.15, 2.12, pz + 0.05); G.add(pl);

    // ---- Big CEO desk (walnut + gold trim + green leather top) ----
    const s = founderSeat();
    const X = s.desk.x, Z = s.desk.z, W = 3.1, D = 1.3, TOP = 0.8;
    G.add(box(W + 0.1, 0.08, D, M.walnutDark, X, 0, Z));
    for (const sx of [-1, 1]) {
      G.add(box(0.9, TOP - 0.1, D - 0.12, M.walnut, X + sx * (W / 2 - 0.47), 0.06, Z));
      for (const dy of [0.22, 0.44, 0.62]) G.add(box(0.16, 0.025, 0.03, M.gold, X + sx * (W / 2 - 0.47), dy, Z - D / 2 + 0.03, { cast: false }));
    }
    G.add(box(W - 0.05, 0.62, 0.07, M.walnut, X, 0.1, Z + D / 2 - 0.08));
    for (const y of [0.16, 0.66]) G.add(box(W - 0.1, 0.025, 0.02, M.gold, X, y, Z + D / 2 - 0.035, { cast: false }));
    for (const sx of [-1, 1]) for (const k of [0, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, TOP - 0.1, 12), M.gold); c.position.set(X + sx * (W / 2 - 0.02), (TOP - 0.1) / 2 + 0.05, Z + (k ? 1 : -1) * (D / 2 - 0.04)); G.add(c);
    }
    const topM = new THREE.Mesh(new RoundedBoxGeometry(W + 0.12, 0.07, D + 0.12, 2, 0.02), M.walnut); topM.position.set(X, TOP - 0.035, Z); topM.castShadow = topM.receiveShadow = true; G.add(topM);
    G.add(box(W + 0.16, 0.025, D + 0.16, M.gold, X, TOP - 0.085, Z, { cast: false }));
    G.add(box(2.3, 0.006, 0.78, M.leather, X, TOP, Z - 0.1, { cast: false }));
    const med = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), new THREE.MeshStandardMaterial({ map: crestTex(), metalness: 0.6, roughness: 0.35 }));
    med.position.set(X, 0.42, Z + D / 2 - 0.04); G.add(med);
    s.deskTop = TOP + 0.006; s.color = DEPT.boss.color; s.screens = [];
    const mon = prop('monitor', { w: 0.8 }); mon.position.set(X + 0.95, s.deskTop, Z + 0.22); mon.rotation.y = Math.PI + 0.45; G.add(mon);
    { const sz = mon.userData.size; const scr = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 0.9, sz.y * 0.62), new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false })); scr.position.set(0, sz.y * 0.6, sz.z * 0.5 - 0.035); mon.add(scr); s.screens.push(scr); this.screens.push(scr); }
    const kb = prop('keyboard', { w: 0.42, colors: { metalDark: '#2a2e35', metalMedium: '#4a5059' } }); kb.position.set(X + 0.62, s.deskTop, Z - 0.3); kb.rotation.y = 0.35; G.add(kb);
    const ms = prop('mouse', { w: 0.06 }); ms.position.set(X + 0.98, s.deskTop, Z - 0.42); G.add(ms);
    const lamp = new THREE.Group();
    lamp.add(box(0.26, 0.03, 0.14, M.gold, 0, 0, 0)); const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), M.gold); stem.position.y = 0.17; lamp.add(stem);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 16, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#1d6b3f', roughness: 0.25, emissive: '#0d3a20', emissiveIntensity: 0.4, side: THREE.DoubleSide }));
    shade.rotation.z = Math.PI / 2; shade.position.y = 0.32; lamp.add(shade);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.05), M.glow); bulb.position.y = 0.3; lamp.add(bulb);
    lamp.position.set(X - 1.05, s.deskTop, Z + 0.2); G.add(lamp);
    const np = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#d9ad45'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1a0c'; g.font = '700 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(OFFICE.founder.name.toUpperCase(), w / 2, h / 2 - 12); g.font = '600 30px Georgia, serif'; g.fillText(OFFICE.founder.title.toUpperCase(), w / 2, h / 2 + 34); });
    const plate = new THREE.Group(); plate.add(box(0.5, 0.11, 0.06, M.walnutDark, 0, 0, 0));
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.095), new THREE.MeshStandardMaterial({ map: np, metalness: 0.7, roughness: 0.3 })); pf.position.set(0, 0.055, 0.031); plate.add(pf);
    plate.position.set(X - 0.4, s.deskTop, Z + 0.45); G.add(plate);
    G.add(papers(X - 0.55, Z - 0.15, s.deskTop));
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12), M.gold); pen.position.set(X - 1.3, s.deskTop + 0.05, Z - 0.25); G.add(pen);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.09, 12), M.ivory); cup.position.set(X + 1.3, s.deskTop + 0.045, Z - 0.35); cup.castShadow = true; G.add(cup); s.cup = cup;
    this.seats.set('founder', s);

    // ---- Throne: high back, red velvet, walnut frame, gold crown ----
    const th = new THREE.Group();
    th.add(box(0.86, 0.34, 0.78, M.walnut, 0, 0.08, 0));
    for (const [fx, fz] of [[-0.4, -0.36], [0.4, -0.36], [-0.4, 0.36], [0.4, 0.36]]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), M.gold); f.position.set(fx, 0.06, fz); th.add(f); }
    const cush = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.13, 0.74, 3, 0.05), M.velvet); cush.position.set(0, 0.48, 0.02); cush.castShadow = true; th.add(cush);
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.82, 1.55, 0.16, 3, 0.06), M.velvet); back.position.set(0, 1.3, -0.38); back.castShadow = true; th.add(back);
    const frame = new THREE.Mesh(new RoundedBoxGeometry(0.96, 1.7, 0.1, 3, 0.04), M.walnut); frame.position.set(0, 1.3, -0.47); frame.castShadow = true; th.add(frame);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.85, 12), M.walnut); post.position.set(sx * 0.47, 1.0, -0.42); th.add(post);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), M.gold); fin.position.set(sx * 0.47, 1.98, -0.42); th.add(fin);
      th.add(box(0.11, 0.08, 0.72, M.walnut, sx * 0.46, 0.7, 0.0));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), M.gold); cap.position.set(sx * 0.46, 0.78, 0.38); th.add(cap);
      th.add(box(0.07, 0.24, 0.07, M.walnut, sx * 0.46, 0.44, 0.3));
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 10, 32, Math.PI), M.gold); arch.position.set(0, 2.03, -0.43); th.add(arch);
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 18, 1, true), M.gold); band.position.y = 0.05; crown.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6), M.gold); p.position.set(Math.cos(a) * 0.13, 0.15, Math.sin(a) * 0.13); crown.add(p);
      const j = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), i % 2 ? this._ruby || (this._ruby = std('#c4142c', { roughness: 0.2, metalness: 0.3 })) : this._sapph || (this._sapph = std('#1f5bd1', { roughness: 0.2, metalness: 0.3 })));
      j.position.set(Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15); crown.add(j);
    }
    crown.position.set(0, 2.45, -0.43); th.add(crown);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const bt = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), M.gold); bt.position.set(-0.24 + i * 0.24, 0.82 + j * 0.3, -0.295); th.add(bt); }
    th.position.set(s.seat.x, 0, s.seat.z - 0.08); G.add(th); s.chair = th; s.throne = true;

    // ---- Persian rug (desk zone) ----
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.3), new THREE.MeshStandardMaterial({ map: persianTex(), roughness: 0.95 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(X, 0.035, Z + 0.25); rug.receiveShadow = true; G.add(rug);
    for (const dx of [-0.85, 0.85]) { const a = prop('armchair', { w: 0.9, colors: { Couch_Blue: '#5c1b22' } }); a.position.set(X + dx, 0, Z + 1.55); a.rotation.y = Math.PI; G.add(a); }

    // ---- Back wall: crest, red banners, flags, gold floor lamps ----
    // President's portrait behind the throne, high on the wall (so the throne doesn't cover it); the crest is on the desk medallion
    if (OFFICE.portrait) { // office.config.json → decor.portrait (1022×1323 aspect)
      const ptex = new THREE.TextureLoader().load(OFFICE.portrait); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 8;
      const PW = 0.86, PH = PW * 1323 / 1022, PY = 2.92;
      G.add(box(PW + 0.2, PH + 0.2, 0.06, M.gold, X, PY - (PH + 0.2) / 2, z0 + 0.14, { cast: false }));
      G.add(box(PW + 0.08, PH + 0.08, 0.07, M.walnutDark, X, PY - (PH + 0.08) / 2, z0 + 0.15, { cast: false }));
      const portrait = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.55 }));
      portrait.position.set(X, PY, z0 + 0.195); G.add(portrait);
    }
    for (const sx of [-1, 1]) {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 2.05), new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.85, side: THREE.DoubleSide }));
      ban.position.set(X + sx * 1.55, 1.55, z0 + 0.15); G.add(ban);
      G.add(box(0.92, 0.05, 0.05, M.gold, X + sx * 1.55, 2.57, z0 + 0.17, { cast: false }));
      const tl = new THREE.Group();
      tl.add(box(0.32, 0.04, 0.32, M.gold, 0, 0, 0));
      const tp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 1.75, 10), M.gold); tp.position.y = 0.9; tl.add(tp);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.08, 0.16, 18, 1, true), M.gold); bowl.position.y = 1.84; tl.add(bowl);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(0.2, 18), M.glow); gl.rotation.x = -Math.PI / 2; gl.position.y = 1.9; tl.add(gl);
      tl.position.set(X + sx * 1.25, 0, s.seat.z - 0.45); G.add(tl);
    }
    const flagAt = (fx, tex) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 10), M.gold); pole.position.set(fx, 1.2, z0 + 0.55); G.add(pole);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), M.gold); tip.position.set(fx, 2.44, z0 + 0.55); G.add(tip);
      G.add(box(0.3, 0.05, 0.3, M.walnutDark, fx, 0, z0 + 0.55));
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.5, 10, 1), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
      flag.geometry.translate(0.39, 0, 0); flag.position.set(fx + 0.03, 2.05, z0 + 0.55); G.add(flag); this.flags.push(flag);
    };
    // office.config.json → decor.flags: at most 2 flags, left to right ("az", "napoleon")
    const FLAG_TEX = { az: azFlagTex, napoleon: napFlagTex };
    OFFICE.flags.filter((f) => FLAG_TEX[f]).slice(0, 2).forEach((f, i) => flagAt(i ? X + 2.2 : X - 2.55, FLAG_TEX[f]()));
    const bc = prop('bookcase', { h: 2.3 }); bc.position.set(cx - HW + 0.55, 0, z0 + 0.4); G.add(bc);
    // chandelier
    const ch = new THREE.Group();
    const cring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 8, 40), M.gold); cring.rotation.x = Math.PI / 2; ch.add(cring);
    const cring2 = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 30), M.gold); cring2.rotation.x = Math.PI / 2; cring2.position.y = 0.22; ch.add(cring2);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 6), M.ivory); c.position.set(Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55); ch.add(c); const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), M.glow); f.position.set(Math.cos(a) * 0.55, 0.14, Math.sin(a) * 0.55); ch.add(f); }
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), M.gold); chain.position.y = 0.5; ch.add(chain);
    ch.position.set(X, 3.05, Z + 0.1); G.add(ch); ch.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    // globe
    const globe = new THREE.Group();
    globe.add(box(0.36, 0.05, 0.36, M.walnutDark, 0, 0, 0));
    const gs = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 10), M.walnut); gs.position.y = 0.38; globe.add(gs);
    const gb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 28, 20), new THREE.MeshStandardMaterial({ map: globeTex(), roughness: 0.4 })); gb.position.y = 0.98; gb.rotation.z = 0.4; globe.add(gb);
    const mer = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 40), M.gold); mer.position.y = 0.98; mer.rotation.y = Math.PI / 2; mer.rotation.x = 0.4; globe.add(mer);
    globe.position.set(X - 2.45, 0, Z + 0.1); G.add(globe);

    // ---- Front left: seating corner + cat bed ----
    const sofa = prop('couch', { w: 2.0, colors: { Couch_Beige: '#5c1b22', Couch_BeigeDark: '#3e1016' } }); sofa.position.set(cx - HW + 0.62, 0, cz + 2.75); sofa.rotation.y = Math.PI / 2; G.add(sofa);
    const ct = prop('coffee-table', { w: 0.85, colors: { wood: '#3b2416' } }); ct.position.set(cx - HW + 1.75, 0, cz + 2.75); G.add(ct);
    const rug2 = prop('rug-rounded', { w: 2.4, colors: { carpet: '#1e2a4a', carpetDarker: '#141c33' }, shadow: false }); rug2.position.set(cx - HW + 1.5, 0.02, cz + 2.75); G.add(rug2);
    const bed = new THREE.Group();
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.08, 24), M.velvet); cushion.position.y = 0.05; bed.add(cushion);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 24), std('#d9ad45', { roughness: 0.6 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.09; bed.add(rim);
    bed.position.set(cx - 0.25, 0, cz + 3.55); G.add(bed);
    this.catBed = { x: cx - 0.25, z: cz + 3.55, y: 0.1 };
    for (const [n, x, z, h] of [['plant-monstera', -HW + 0.5, 0.75, 1.2], ['plant-big', HW - 0.5, -HD + 0.55, 1.5]]) { const p = prop(n, { h }); p.position.set(cx + x, 0, cz + z); G.add(p); }

    // ---- Front room: secretary's reception desk ----
    const ss = secretarySeat();
    this.buildDesk(G, ss, '#d9ad45', ['monitor', 'papers'], { reception: true });
    this.seats.set('secretary', ss);
    const vase = new THREE.Group();
    const vb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 12), M.ivory); vb.position.y = 0.11; vase.add(vb);
    for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), i % 2 ? (this._pink ||= std('#f2a7c3', { roughness: 0.8 })) : M.ivory); f.position.set(Math.cos(i) * 0.06, 0.28 + (i % 3) * 0.03, Math.sin(i * 1.7) * 0.06); vase.add(f); }
    vase.position.set(ss.desk.x + 0.6, ss.deskTop, ss.desk.z + 0.1); G.add(vase);
    G.add(box(0.18, 0.05, 0.2, MAT.dark, ss.desk.x - 0.55, ss.deskTop, ss.desk.z + 0.05, { r: 0.01 }));
    const wa = prop('armchair', { w: 0.8, colors: { Couch_Blue: '#3a4560' } }); wa.position.set(cx + HW - 0.55, 0, cz + HD - 0.75); wa.rotation.y = -Math.PI / 2 - 0.4; G.add(wa);
  }

  // ---------- Kitchen (north of the lobby) ----------
  buildKitchen() {
    const K = PLACES.kitchen; if (!K) return;
    const G = this.group; const M = this.luxMats();
    const x0 = K.x0, x1 = K.x1, zN = K.z0, zS = K.z1, cxk = (x0 + x1) / 2, czk = (zN + zS) / 2;
    const fl = box(x1 - x0 - 0.1, 0.02, zS - zN, std('#ffffff', { map: checkerTex('#ebe5da', '#cfc5b6', [(x1 - x0) / 1.2, (zS - zN) / 1.2]), roughness: 0.4 }), cxk, 0.004, czk, { cast: false });
    G.add(fl); fl.userData.room = 'kitchen'; this.pickables.push(fl);
    G.add(box(0.12, 2.7, zS - zN, MAT.wall, x0 + 0.06, 0, czk));
    G.add(box(0.12, 1.1, zS - zN, MAT.wall, x1 - 0.06, 0, czk));          // east: low partition (game corner side)
    G.add(box(0.18, 0.05, zS - zN + 0.04, MAT.wallWood, x1 - 0.06, 1.1, czk, { cast: false }));
    // door header + sign
    G.add(box(K.doorX - x0 + 0.85, 0.9, 0.25, std('#2a2622', { roughness: 0.7 }), (x0 + K.doorX + 0.85) / 2, 2.3, zS));
    this.doorSign(G, '☕  Kitchen', '#e9a23b', K.doorX + 0.05, 2.62, zS + 0.14, 0);
    // counter (along the north wall)
    const green = std('#33493f', { roughness: 0.6 }), stone = std('#ece8df', { roughness: 0.25 });
    const ca = x0 + 2.1, cb = x1 - 1.3, cl = cb - ca, ccx = (ca + cb) / 2, cdz = zN + 0.33;
    G.add(box(cl, 0.86, 0.62, green, ccx, 0, cdz));
    G.add(box(cl + 0.04, 0.05, 0.68, stone, ccx, 0.86, cdz + 0.02));
    for (let x = ca + 0.6; x < cb - 0.1; x += 0.6) G.add(box(0.012, 0.74, 0.01, MAT.dark, x, 0.06, cdz + 0.315, { cast: false }));
    for (let x = ca + 0.3; x < cb; x += 0.6) G.add(box(0.14, 0.02, 0.02, M.gold, x, 0.72, cdz + 0.33, { cast: false }));
    const tiles = new THREE.Mesh(new THREE.PlaneGeometry(cl, 0.72), new THREE.MeshStandardMaterial({ map: subwayTex([cl / 0.6, 2]), roughness: 0.2 }));
    tiles.position.set(ccx, 1.27, zN + 0.015); G.add(tiles);
    G.add(box(cl, 0.72, 0.36, green, ccx, 1.68, zN + 0.18));
    // under-cabinet light strip
    const led = new THREE.Mesh(new THREE.BoxGeometry(cl - 0.2, 0.01, 0.03), new THREE.MeshBasicMaterial({ color: '#fff1d6', toneMapped: false })); led.position.set(ccx, 1.675, zN + 0.33); G.add(led);
    // coffee machine, kettle, sink, microwave, mugs
    const top = 0.91;
    const cm = prop('coffee-machine', { h: 0.42 }); cm.position.set(K.spots[0].x, top, cdz - 0.05); G.add(cm);
    const cm2 = prop('coffee-machine', { h: 0.42 }); cm2.position.set(K.spots[3].x, top, cdz - 0.05); G.add(cm2);
    const kettle = new THREE.Group();
    kettle.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 20), MAT.dark));
    const kb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.2, 20), std('#c9ced4', { metalness: 0.8, roughness: 0.25 })); kb.position.y = 0.12; kettle.add(kb);
    const kh = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16, Math.PI), MAT.dark); kh.position.set(0, 0.24, 0); kettle.add(kh);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.1, 8), std('#c9ced4', { metalness: 0.8, roughness: 0.25 })); sp.position.set(0.1, 0.15, 0); sp.rotation.z = -0.8; kettle.add(sp);
    kettle.position.set(K.spots[1].x, top, cdz); G.add(kettle);
    const sink = box(0.62, 0.012, 0.4, MAT.steel, K.spots[2].x, top, cdz, { cast: false }); G.add(sink);
    const fa = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 14, Math.PI), MAT.alu); fa.position.set(K.spots[2].x, top + 0.18, cdz - 0.22); G.add(fa);
    G.add(box(0.025, 0.18, 0.025, MAT.alu, K.spots[2].x - 0.1, top, cdz - 0.22));
    const mug = (x, c) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 12), std(c, { roughness: 0.4 })); m.position.set(x, top + 0.045, cdz + 0.15); G.add(m); };
    mug(K.spots[1].x + 0.25, '#e9a23b'); mug(K.spots[1].x + 0.36, '#f4f1ea'); mug(K.spots[2].x + 0.4, '#3b6fb6');
    // fridge
    const fr = new THREE.Group();
    fr.add(box(0.82, 1.95, 0.7, std('#c9ccd0', { metalness: 0.6, roughness: 0.32 }), 0, 0, 0, { r: 0.03 }));
    fr.add(box(0.8, 0.012, 0.01, MAT.dark, 0, 1.25, 0.351, { cast: false }));
    fr.add(box(0.03, 0.55, 0.04, MAT.alu, -0.33, 1.32, 0.37)); fr.add(box(0.03, 0.4, 0.04, MAT.alu, -0.33, 0.75, 0.37));
    fr.position.set(x1 - 0.6, 0, zN + 0.42); G.add(fr);
    // small table + chairs
    const tb = new THREE.Group();
    const tt = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 28), stone); tt.position.y = 0.74; tt.castShadow = true; tb.add(tt);
    const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.72, 10), MAT.steel); tl.position.y = 0.36; tb.add(tl);
    tb.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.025, 20), MAT.steel));
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.ivory); bowl.position.y = 0.88; bowl.rotation.x = Math.PI; tb.add(bowl);
    for (const [c, dx, dz] of [['#e94b3c', 0.04, 0], ['#f2c230', -0.05, 0.03], ['#6cb33f', 0, -0.05]]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), std(c, { roughness: 0.5 })); f.position.set(dx, 0.8, dz); tb.add(f); }
    tb.position.set(K.table.x, 0, K.table.z); G.add(tb);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; const st = prop('desk-chair', { h: 0.9, colors: { carpet: '#e9a23b', metalMedium: '#3a4048' } }); st.position.set(K.table.x + Math.cos(a) * 0.85, 0, K.table.z + Math.sin(a) * 0.85); st.rotation.y = -a - Math.PI / 2; G.add(st); }
    // pendant lamp
    for (const dx of [-0.35, 0.35]) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#2a2d33', { roughness: 0.4, side: THREE.DoubleSide })); dome.position.set(K.table.x + dx, 2.05, K.table.z); G.add(dome);
      const b = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), M.glow); b.rotation.x = Math.PI / 2; b.position.set(K.table.x + dx, 2.05, K.table.z); G.add(b);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.2, 4), MAT.dark); w.position.set(K.table.x + dx, 2.8, K.table.z); G.add(w);
    }
    const p = prop('plant-tall', { h: 1.5 }); p.position.set(x1 - 0.55, 0, zS - 0.6); G.add(p);
    const tr = prop('trash', { h: 0.5 }); tr.position.set(x0 + 1.95, 0, zN + 0.35); G.add(tr);
  }

  // ---------- WC (south of the lobby) ----------
  // Open ceiling (like the other rooms), low glass south wall → visible from above / in cinema mode.
  // 3 stalls along the north wall: hinged door (opens/closes), toilet, occupied light; 2 urinals; 2 sinks + mirror.
  buildWC() {
    const P = PLACES.wc; if (!P) return;
    const G = this.group;
    const x0 = P.x0, x1 = P.x1, zN = P.z0, zS = P.z1, cxw = (x0 + x1) / 2, czw = (zN + zS) / 2;
    const fl = box(x1 - x0 - 0.1, 0.02, zS - zN, std('#ffffff', { map: checkerTex('#e4e8ea', '#d3d9dd', [(x1 - x0) / 0.6, (zS - zN) / 0.6]), roughness: 0.35 }), cxw, 0.004, czw, { cast: false });
    G.add(fl); fl.userData.room = 'wc'; this.pickables.push(fl);
    const wallM = std('#dfe3e6', { roughness: 0.85 }), WH = 2.45;
    const dx = P.doorX + 0.85;
    G.add(box(x1 - 0.06 - dx, WH, 0.12, wallM, (dx + x1 - 0.06) / 2, 0, zN));          // north wall (lobby side)
    G.add(box(dx - x0, WH - 2.1, 0.12, wallM, (x0 + dx) / 2, 2.1, zN));                 // door header
    G.add(box(0.12, WH, zS - zN, wallM, x0 + 0.06, 0, czw));
    G.add(box(0.12, WH, zS - zN, wallM, x1 - 0.06, 0, czw));
    wallSeg(G, x0 + 0.12, zS, x1 - 0.12, zS, 1.05, 'glass');                           // south: low glass (so the camera can see in)
    // entrance door (open) + sign
    const leaf = box(0.82, 2.05, 0.045, std('#a8835e', { map: oakTex(), roughness: 0.5 }), 0, 0, 0); leaf.position.set(0.41, 1.025, 0);
    const hinge = new THREE.Group(); hinge.add(leaf); hinge.position.set(x0 + 0.2, 0, zN + 0.06); hinge.rotation.y = -1.75; G.add(hinge);
    this.doorSign(G, 'WC', '#5b9bff', P.doorX, 2.28, zN - 0.07, Math.PI, true);
    const porc = this._porc || (this._porc = std('#ffffff', { roughness: 0.12 }));
    // sinks + mirror (west wall)
    const s0 = P.sinks[0].z, s1 = P.sinks[P.sinks.length - 1].z, vz = (s0 + s1) / 2, vl = s1 - s0 + 1.0;
    G.add(box(0.55, 0.82, vl, std('#3b3f46', { roughness: 0.5 }), x0 + 0.4, 0, vz));
    G.add(box(0.6, 0.04, vl + 0.04, std('#f2f0ec', { roughness: 0.2 }), x0 + 0.42, 0.82, vz));
    for (const sk of P.sinks) {
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.1, 18), porc); basin.position.set(sk.basinX, 0.9, sk.z); G.add(basin);
      G.add(box(0.025, 0.2, 0.025, MAT.alu, x0 + 0.2, 0.86, sk.z));
      G.add(box(0.14, 0.025, 0.025, MAT.alu, x0 + 0.27, 1.04, sk.z));
      G.add(box(0.06, 0.12, 0.08, MAT.alu, x0 + 0.16, 1.15, sk.z + 0.32, { r: 0.01 })); // soap dispenser
    }
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(vl - 0.2, 0.85), new THREE.MeshStandardMaterial({ color: '#cfe4ee', metalness: 0.9, roughness: 0.05, envMapIntensity: 1.6 }));
    mir.rotation.y = Math.PI / 2; mir.position.set(x0 + 0.13, 1.6, vz); G.add(mir);
    G.add(box(0.12, 0.3, 0.36, std('#c9ced4', { metalness: 0.6, roughness: 0.3 }), x0 + 0.18, 1.1, s1 + 0.95, { r: 0.02 })); // hand dryer
    // urinals (on the north wall, facing south) + divider between them
    for (const u of P.urinals) {
      const ur = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.62, 16, 1, false, -Math.PI / 2, Math.PI), porc);
      ur.position.set(u.x, 0.92, zN + 0.07); G.add(ur);
      G.add(box(0.34, 0.04, 0.2, porc, u.x, 0.6, zN + 0.16));
      G.add(box(0.04, 0.1, 0.04, MAT.alu, u.x, 1.25, zN + 0.1));
    }
    G.add(box(0.04, 0.95, 0.5, std('#3d6f86', { roughness: 0.5 }), (P.urinals[0].x + P.urinals[1].x) / 2, 0.55, zN + 0.3));
    // stalls
    const part = std('#3d6f86', { roughness: 0.5 });
    const doorM = this._stallDoor || (this._stallDoor = std('#4b86a1', { roughness: 0.45 }));
    const D = P.stallD, zf = zN + D, ph = 1.95, py = 0.14;
    const S = P.stalls;
    for (const e of [S[0].left, ...S.map((s) => s.right).slice(0, -1)]) G.add(box(0.05, ph, D, part, e, py, zN + D / 2));
    G.add(box(S[S.length - 1].right - S[0].left, 0.06, 0.06, part, (S[0].left + S[S.length - 1].right) / 2, py + ph, zf));
    this.stalls = S; this.wcFlush = [];
    const ringM = this._flushM || (this._flushM = new THREE.MeshBasicMaterial({ color: '#8fd3ff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    for (const s of S) {
      // fixed panels beside the door
      const l = s.doorX0 - s.left - 0.03, r = s.right - (s.doorX0 + s.doorW) - 0.03;
      if (l > 0.02) G.add(box(l, ph - 0.04, 0.04, part, s.left + 0.025 + l / 2, py, zf));
      if (r > 0.02) G.add(box(r, ph - 0.04, 0.04, part, s.right - 0.025 - r / 2, py, zf));
      // hinged door (not merged — it rotates)
      const pivot = new THREE.Group(); pivot.position.set(s.doorX0, 0, zf);
      const dl = new THREE.Mesh(new THREE.BoxGeometry(s.doorW - 0.02, ph - 0.1, 0.035), doorM); dl.position.set(s.doorW / 2, py + (ph - 0.1) / 2, 0); dl.castShadow = true; pivot.add(dl);
      const knob = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.06), MAT.alu); knob.position.set(s.doorW - 0.1, 1.0, 0); pivot.add(knob);
      G.add(pivot); this.fx.push(pivot);
      s.pivot = pivot; s.ang = 0; s.open = false;
      // toilet: tank against the wall, seat faces south
      const tz = s.toilet.z;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.38, 18), porc); bowl.scale.set(1, 1, 1.25); bowl.position.set(s.x, 0.19, tz + 0.08); G.add(bowl);
      const seatR = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), porc); seatR.rotation.x = Math.PI / 2; seatR.scale.set(1, 1.25, 1); seatR.position.set(s.x, 0.4, tz + 0.08); G.add(seatR);
      G.add(box(0.42, 0.42, 0.17, porc, s.x, 0.38, zN + 0.15, { r: 0.03 }));
      G.add(box(0.06, 0.02, 0.06, MAT.alu, s.x, 0.8, zN + 0.15));
      G.add(box(0.14, 0.14, 0.1, MAT.dark, s.right - 0.12, 0.75, zN + 0.55)); // paper
      // occupied light (above the door, facing south)
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.02), new THREE.MeshBasicMaterial({ color: '#3BE38B', toneMapped: false }));
      ind.position.set(s.x, py + ph + 0.1, zf + 0.04); G.add(ind); s.ind = ind; this.fx.push(ind);
      // flush effect: small water ring above the toilet (silent)
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.12, 20), ringM.clone()); ring.rotation.x = -Math.PI / 2; ring.position.set(s.x, 0.43, tz + 0.08); ring.visible = false; G.add(ring); this.fx.push(ring);
      s.flush = ring; s.flushT = -1;
    }
    for (const [n, x, z, h] of [['plant-snake', x1 - 0.5, zS - 0.5, 0.9], ['plant-monstera', x0 + 0.55, zS - 0.55, 1.0]]) { const p = prop(n, { h }); p.position.set(x, 0, z); G.add(p); }
  }
  // Stall door: open=true → opens outward; occupied → red light
  stallDoor(i, open) { const s = this.stalls?.[i]; if (s) s.open = open; }
  stallBusy(i, busy) { const s = this.stalls?.[i]; if (s) s.ind.material.color.set(busy ? '#ff4d4d' : '#3BE38B'); }
  flush(i) { const s = this.stalls?.[i]; if (s) { s.flushT = 0; s.flush.visible = true; } }

  // ---------- Game corner (east of the kitchen, open, no walls) ----------
  // Football video game on the big wall TV (CanvasTexture, ~10 fps), sofa + armchair + coffee table + rug + bean bag.
  buildGameroom() {
    const P = PLACES.gameroom; if (!P) return;
    const G = this.group; const M = this.luxMats();
    const zN = P.z0, gc = P.cx;
    // floor: the lobby oak continues north + large rug
    const fm = new THREE.MeshStandardMaterial({ color: '#e9dcc9', map: woodTex().clone(), roughness: 0.45 }); fm.map.repeat.set(1.6, 1.3);
    const fl = box(P.x1 - P.x0, 0.02, -5.5 - zN, fm, (P.x0 + P.x1) / 2, 0.005, (zN - 5.5) / 2, { cast: false }); G.add(fl);
    const pick = new THREE.Mesh(new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - zN), new THREE.MeshBasicMaterial({ visible: false }));
    pick.rotation.x = -Math.PI / 2; pick.position.set((P.x0 + P.x1) / 2, 0.03, (zN + P.z1) / 2); pick.userData.room = 'gameroom'; G.add(pick); this.pickables.push(pick);
    const rug = box(4.4, 0.012, 3.3, std('#3b4a63', { roughness: 1 }), gc, 0.026, -8.35, { cast: false }); G.add(rug);
    G.add(box(4.1, 0.004, 3.0, std('#5d7096', { roughness: 1 }), gc, 0.038, -8.35, { cast: false }));
    // TV: wall-mounted, facing south
    const T = P.tv, tvH = T.w * 9 / 16;
    G.add(box(T.w + 0.08, tvH + 0.08, 0.06, std('#0c0d10', { roughness: 0.3, metalness: 0.4 }), T.x, T.y - 0.04, T.z, { r: 0.015 }));
    this.tv = new FootballTV(11);
    this.tvTex = new THREE.CanvasTexture(this.tv.canvas); this.tvTex.colorSpace = THREE.SRGBColorSpace; this.tvTex.anisotropy = 4;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(T.w, tvH), new THREE.MeshBasicMaterial({ map: this.tvTex, toneMapped: false }));
    scr.position.set(T.x, T.y + tvH / 2, T.z + 0.035); G.add(scr); this.fx.push(scr); this.tvScreen = scr;
    // media console under the TV + game console + spare controller, speakers
    const wal = M.walnut;
    G.add(box(2.4, 0.42, 0.45, wal, T.x, 0, zN + 0.35, { r: 0.02 }));
    G.add(box(0.38, 0.07, 0.3, std('#f4f4f4', { roughness: 0.3 }), T.x - 0.6, 0.42, zN + 0.35, { r: 0.02 }));
    G.add(box(0.03, 0.005, 0.2, std('#2f7bff', { roughness: 0.3 }), T.x - 0.6, 0.492, zN + 0.42, { cast: false }));
    G.add(box(0.16, 0.035, 0.09, MAT.dark, T.x + 0.5, 0.42, zN + 0.38, { r: 0.012 }));
    for (const sx of [-1, 1]) { const sp = prop('speaker', { h: 0.42 }); sp.position.set(T.x + sx * 1.05, 0.42, zN + 0.33); G.add(sp); }
    // sofa (facing north, toward the TV), coffee table, armchair, bean bag
    const S = P.sofa;
    const sofa = prop('couch', { w: S.w, colors: { Couch_Beige: '#b14a3a', Couch_BeigeDark: '#8a3528' } }); sofa.scale.set(1, 0.72, 0.55); sofa.position.set(S.x, 0, S.z); G.add(sofa); // model is deep: squashed into a compact sofa
    const ct = prop('coffee-table', { w: 1.1, colors: { wood: '#6a4028' } }); ct.position.set(gc, 0, -8.75); G.add(ct);
    const ctTop = ct.userData.size?.y || 0.28;
    G.add(box(0.15, 0.035, 0.09, MAT.dark, gc - 0.2, ctTop, -8.7, { r: 0.012 }));
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.07, 16), M.ivory); bowl.position.set(gc + 0.28, ctTop + 0.035, -8.78); G.add(bowl);
    const arm = prop('armchair', { w: 1.0, colors: { Couch_Blue: '#3a4560' } }); arm.position.set(gc + 2.35, 0, -8.2); arm.rotation.y = -Math.PI / 2 - 0.55; G.add(arm);
    // bean bag: flattened sphere + fold
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), std('#e9a23b', { roughness: 0.95 })); bb.scale.set(1, 0.55, 1); bb.position.set(gc - 2.45, 0.24, -9.05); bb.castShadow = true; G.add(bb);
    const bb2 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 10), bb.material); bb2.scale.set(1, 0.75, 0.6); bb2.position.set(gc - 2.5, 0.48, -9.3); bb2.castShadow = true; G.add(bb2);
    const fl2 = prop('floor-lamp', { h: 1.7 }); fl2.position.set(gc + 3.0, 0, zN + 0.55); G.add(fl2);
    for (const [n, x, z, h] of [['plant-big', gc - 3.05, zN + 0.55, 1.6], ['plant-monstera', gc + 3.0, -4.0, 1.1]]) { const p = prop(n, { h }); p.position.set(x, 0, z); G.add(p); }
    // hanging sign
    this.doorSign(G, '🎮  Game corner', '#9D7BFF', gc - 2.6, 2.45, zN + 0.16, 0);
  }

  doorSign(G, text, color, x, y, z, rotY = 0, picto = false) {
    const tex = canvasTex(512, 160, (g, w, h) => {
      g.fillStyle = '#15171c'; roundRect(g, 4, 4, w - 8, h - 8, 26); g.fill();
      g.fillStyle = color; roundRect(g, 24, 30, 100, 100, 20); g.fill();
      g.fillStyle = '#fff'; g.textBaseline = 'middle';
      if (picto) { // man + woman pictogram
        g.beginPath(); g.arc(56, 56, 11, 0, Math.PI * 2); g.arc(94, 56, 11, 0, Math.PI * 2); g.fill();
        g.fillRect(46, 70, 20, 40); g.beginPath(); g.moveTo(94, 68); g.lineTo(108, 108); g.lineTo(80, 108); g.closePath(); g.fill();
        g.font = '800 84px -apple-system, sans-serif'; g.fillText(text, 160, 84);
      } else { g.font = '700 64px -apple-system, sans-serif'; g.fillText(text.split('  ')[1] || text, 150, 84); g.font = '64px sans-serif'; g.fillText(text.split('  ')[0], 42, 84); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.44), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    m.position.set(x, y, z); m.rotation.y = rotY; G.add(m);
  }
  decorate(G, key, r) {
    const plant = (name, x, z, h) => { const p = prop(name, { h }); p.position.set(x, 0, z); G.add(p); };
    plant('plant-monstera', r.cx + HW - 0.55, r.cz - HD + 0.55, 1.1);
    plant(key === 'games' ? 'plant-cactus' : 'plant-snake', r.cx - HW + 0.45, r.cz + HD - 0.5, 0.9);
    const backZ = r.cz - HD;
    if (key === 'boss') return;
    if (key === 'research') { const bc = prop('bookcase', { h: 2.0 }); bc.position.set(r.cx + 3.2, 0, backZ + 0.35); G.add(bc); this.whiteboard(G, r.cx + 0.6, backZ + 0.13, DEPT[key].color); }
    else if (key === 'games') { this.arcade(G, r.cx + 4.1, backZ + 0.5); this.poster(G, r.cx + 1.0, backZ + 0.13, 'SCRAPYARD SIEGE', DEPT[key].color); }
    else if (key === 'product') { this.stickyWall(G, r.cx + 2.6, backZ + 0.08); this.whiteboard(G, r.cx - 0.6, backZ + 0.09, DEPT[key].color, 'sprint'); }
    else if (key === 'content') { this.ringLight(G, r.cx + 4.4, r.cz + 3.6); this.poster(G, r.cx + 1.0, backZ + 0.08, 'YouTube + Reels', DEPT[key].color); }
    else this.poster(G, r.cx + 1.0, backZ + (r.row === 'back' ? 0.13 : 0.08), DEPT[key].name.toUpperCase(), DEPT[key].color);
  }

  whiteboard(G, x, z, color, kind = 'trend') {
    const tex = canvasTex(1024, 512, (g) => {
      g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, 1024, 512);
      g.font = 'italic 600 40px "Marker Felt", "Comic Sans MS", cursive'; g.fillStyle = '#1f3b8a';
      if (kind === 'sprint') {
        g.fillText('Sprint 12 — MVP', 40, 70);
        ['☐ Landing page', '☑ Auth + Stripe test', '☐ Onboarding (3 steps)', '☐ 7-day trial'].forEach((t, i) => { g.fillStyle = i === 1 ? '#2e7d32' : '#222'; g.font = 'italic 34px "Marker Felt", cursive'; g.fillText(t, 50, 140 + i * 56); });
        g.strokeStyle = '#c62828'; g.lineWidth = 5; g.beginPath(); g.arc(800, 220, 110, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#c62828'; g.fillText('$ / mo ?', 720, 230);
      } else {
        g.fillText('Trends · 14 days', 40, 70);
        g.strokeStyle = color; g.lineWidth = 7; g.beginPath();
        for (let i = 0; i < 9; i++) { const px = 60 + i * 70, py = 420 - Math.sin(i * 0.8) * 70 - i * 22; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
        g.fillStyle = '#222'; g.font = 'italic 30px "Marker Felt", cursive'; ['Reddit $35k → 8 Dec', 'Game Jam 1 Dec', 'Cloud9 $25k'].forEach((t, i) => g.fillText('• ' + t, 680, 150 + i * 54));
      }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3 })); m.position.set(x, 1.5, z); G.add(m);
    G.add(box(2.26, 1.16, 0.03, MAT.alu, x, 0.92, z - 0.02, { cast: false }));
    G.add(box(2.1, 0.03, 0.08, MAT.alu, x, 0.93, z + 0.04, { cast: false }));
  }
  poster(G, x, z, title, color) {
    const tex = canvasTex(512, 320, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#1b1f2b'); grd.addColorStop(1, '#2b2140'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.fillStyle = color; g.font = '800 52px sans-serif'; g.textAlign = 'center'; g.fillText(title, w / 2, h / 2 + 10); g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(18, 18, w - 36, h - 36);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.06), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.material.color.setScalar(0.85); m.position.set(x, 1.45, z); G.add(m);
  }
  arcade(G, x, z) {
    const g = new THREE.Group();
    g.add(box(0.75, 1.75, 0.7, std('#2a1f3d', { roughness: 0.5 }), 0, 0, 0, { r: 0.04 }));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.45), new THREE.MeshBasicMaterial({ color: '#ffb020', toneMapped: false })); scr.position.set(0, 1.3, 0.36); g.add(scr); this.arcadeScreen = scr;
    g.add(box(0.7, 0.08, 0.3, std('#ff5b8a'), 0, 0.95, 0.4)); g.position.set(x, 0, z); G.add(g);
  }
  stickyWall(G, x, z) {
    const cols = ['#fff27a', '#ffb3c7', '#9ff0ff', '#c6ff8a', '#ffd08a']; const r = rng(5);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), std('#efe7d8')); board.position.set(x, 1.5, z + 0.02); G.add(board);
    for (let i = 0; i < 24; i++) { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), std(cols[Math.floor(r() * cols.length)], { roughness: 0.9 })); n.position.set(x - 1.15 + (i % 8) * 0.33, 1.08 + Math.floor(i / 8) * 0.38, z + 0.035); n.rotation.z = (r() - 0.5) * 0.2; G.add(n); }
  }
  ringLight(G, x, z) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 8), MAT.frame); pole.position.y = 0.8; g.add(pole);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 12, 40), new THREE.MeshBasicMaterial({ color: '#fff4ea', toneMapped: false })); ring.position.y = 1.72; g.add(ring);
    g.position.set(x, 0, z); g.rotation.y = -2.4; G.add(g);
  }

  buildLounge(G, r) {
    const wb = new THREE.Group();
    const frameMat = std('#15171c', { roughness: 0.35, metalness: 0.4 });
    wb.add(box(5.2, 2.7, 0.12, frameMat, 0, 0, 0, { r: 0.04 }));
    this.wallCanvas = document.createElement('canvas'); this.wallCanvas.width = 1600; this.wallCanvas.height = 820;
    this.wallTex = new THREE.CanvasTexture(this.wallCanvas); this.wallTex.colorSpace = THREE.SRGBColorSpace; this.wallTex.anisotropy = 8;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 2.55), new THREE.MeshBasicMaterial({ map: this.wallTex, toneMapped: false }));
    screen.position.set(0, 1.35, 0.065); wb.add(screen); screen.userData.wallboard = true; this.pickables.push(screen);
    wb.position.set(r.cx + 1.2, 0.45, r.cz - HD + 0.25); G.add(wb);
    for (const sx of [-2.2, 2.2]) G.add(box(0.08, 0.45, 0.08, frameMat, r.cx + 1.2 + sx, 0, r.cz - HD + 0.25));
    // round work table: the Chief of Staff's temporary helpers work here on laptops (they don't enter the leadership room)
    const T = LOUNGE_TABLE, tx = r.cx + T.dx, tz = r.cz + T.dz;
    const t = prop('round-table', { w: 2.1 }); t.position.set(tx, 0, tz); G.add(t);
    const top = (t.userData.size?.y || 0.75) - 0.005;
    for (const s of seatsFor('lounge')) {
      const ch = prop('desk-chair', { h: 0.95, colors: { carpet: '#C9A8FF', metalMedium: '#3a4048' } });
      ch.position.set(tx + Math.cos(s.angle) * T.r, 0, tz + Math.sin(s.angle) * T.r); ch.rotation.y = -s.angle - Math.PI / 2; G.add(ch);
      s.chair = ch; s.color = DEPT.boss.color; s.deskTop = top; s.screens = [];
      const g = new THREE.Group(); g.position.set(s.desk.x, top, s.desk.z); g.rotation.y = s.heading - Math.PI; G.add(g);
      const lp = prop('laptop', { w: 0.34, colors: { metal: '#b7bec7' } }); lp.rotation.y = Math.PI; g.add(lp);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.18), new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false }));
      scr.position.set(0, 0.13, -0.07); scr.rotation.x = -0.25; g.add(scr); s.screens.push(scr); this.screens.push(scr);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.09, 12), std('#f4f1ea', { roughness: 0.5 })); cup.position.set(0.28, 0.045, 0.1); g.add(cup); s.cup = cup;
      this.seats.set(s.id, s);
    }
    const sofa = prop('sofa-corner', { w: 2.4, colors: { carpetBlue: '#5b6b8c' } }); sofa.position.set(r.cx + 3.65, 0, r.cz + 3.25); sofa.rotation.y = -Math.PI / 2; G.add(sofa);
    const rug = prop('rug-round', { w: 2.4, colors: { carpet: '#e9dcc7', carpetDarker: '#cbb89a' }, shadow: false }); rug.position.set(tx, 0.02, tz); G.add(rug);
    for (const [n, x, z, h] of [['plant-big', 4.5, -3.8, 1.5], ['plant-tall', -4.6, -3.7, 1.4], ['plant-monstera', -4.5, 4.0, 1.0]]) { const p = prop(n, { h }); p.position.set(r.cx + x, 0, r.cz + z); G.add(p); }
  }

  buildCorridor() {
    const G = this.group; const r = rng(11);
    const names = ['plant-big', 'plant-tall', 'plant-monstera', 'plant-snake'];
    const xs = new Set();
    for (const room of Object.values(ROOMS)) { xs.add(room.cx - HW - 0.5); xs.add(room.cx + HW + 0.5); }
    for (const x of xs) for (const z of [-1.55, 1.55]) {
      if (x > ENTRANCE.x - 2) continue;
      const p = prop(names[Math.floor(r() * names.length)], { h: 1.0 + r() * 0.4 }); p.position.set(x, 0, z); G.add(p);
    }
    // (cable trays removed because they blocked the cinema camera)
  }

  // Lobby: reception desk, "Napoleon" logo wall, glass entrance door, waiting corner
  buildEntrance() {
    const G = this.group; const x0 = LOBBY.x0, x1 = LOBBY.x1, kx1 = PLACES.kitchen?.x1 ?? x1, cx = (x0 + kx1) / 2;
    const lobM = new THREE.MeshStandardMaterial({ color: '#efeae3', map: woodTex().clone(), roughness: 0.45 });
    lobM.map.repeat.set(2 * (x1 - x0) / 8.8, 2.5); lobM.color.set('#e9dcc9');
    G.add(box(x1 - x0, 0.02, 11, lobM, (x0 + x1) / 2, 0.005, 0, { cast: false }));
    G.add(box(x1 - kx1, 0.02, FLOOR.maxZ - 5.5, lobM, (kx1 + x1) / 2, 0.005, (FLOOR.maxZ + 5.5) / 2, { cast: false })); // south-east: waiting corner
    // logo wall (north side, facing south)
    const wallZ = -5.3;
    // logo wall is open on the west for the kitchen door
    const wa = (PLACES.kitchen?.doorX ?? x0 + 1.05) + 0.85, wb = kx1 - 0.06, wcx = (wa + wb) / 2;
    G.add(box(wb - wa, 3.2, 0.25, new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.7 }), wcx, 0, wallZ));
    const slat = new THREE.MeshStandardMaterial({ color: '#7a5636', roughness: 0.55 });
    for (let x = wa + 0.3; x < wb - 0.2; x += 0.22) G.add(box(0.12, 3.0, 0.05, slat, x, 0.1, wallZ + 0.15, { cast: false }));
    const logo = canvasTex(1024, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#e7c25d'; g.font = '700 150px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 8; g.fillText('NAPOLEON', w / 2, h / 2 - 10);
      g.font = '500 36px -apple-system, sans-serif'; g.fillStyle = '#f2e6c8'; g.shadowBlur = 0; g.fillText('A I   A G E N T   C O M P A N Y', w / 2, h / 2 + 88);
    });
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshBasicMaterial({ map: logo, transparent: true, toneMapped: false }));
    lm.material.color.setScalar(1.35); lm.position.set(wcx, 2.05, wallZ + 0.2); G.add(lm);
    // reception desk (white body + oak top + light strip)
    const rz = wallZ + 2.0;
    const body = new THREE.Mesh(new RoundedBoxGeometry(3.6, 1.05, 0.8, 3, 0.08), new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.35 }));
    body.position.set(cx, 0.525, rz); body.castShadow = body.receiveShadow = true; G.add(body);
    const rtop = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.05, 0.95, 2, 0.02), new THREE.MeshStandardMaterial({ map: oakTex(), roughness: 0.5 })); rtop.position.set(cx, 1.08, rz); rtop.castShadow = true; G.add(rtop);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 0.01), new THREE.MeshBasicMaterial({ color: '#ffd36b', toneMapped: false })); strip.material.color.multiplyScalar(1.6); strip.position.set(cx, 0.12, rz + 0.41); G.add(strip);
    const nm = canvasTex(512, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#b8862b'; g.font = '700 54px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Napoleon', w / 2, h / 2); });
    const nmm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshBasicMaterial({ map: nm, transparent: true })); nmm.position.set(cx, 0.65, rz + 0.405); G.add(nmm);
    const mon = prop('monitor', { w: 0.5 }); mon.position.set(cx + 0.9, 1.1, rz - 0.15); mon.rotation.y = Math.PI; G.add(mon);
    // waiting corner
    const ex0 = kx1, ecx = (ex0 + x1) / 2; // south-east waiting corner (east of the WC)
    const sofa = prop('couch', { w: 2.2, colors: { Couch_Beige: '#6b5a4c', Couch_BeigeDark: '#4d4037' } }); sofa.position.set(ecx, 0, 9.6); sofa.rotation.y = Math.PI; G.add(sofa);
    const ct = prop('coffee-table', { w: 0.9, colors: { wood: '#8a6446' } }); ct.position.set(ecx, 0, 8.3); G.add(ct);
    for (const [n, x, z, h] of [['plant-big', kx1 - 0.7, wallZ + 0.8, 1.7], ['plant-tall', x0 + 2.15, wallZ + 0.65, 1.6], ['plant-monstera', x1 - 0.8, 4.3, 1.2], ['plant-snake', ex0 + 0.6, 5.0, 1.0], ['plant-big', x1 - 0.7, 10.9, 1.6], ['plant-tall', ex0 + 0.6, 10.9, 1.4]]) { const p = prop(n, { h }); p.position.set(x, 0, z); G.add(p); }
    // glass entrance door (east)
    const ex = x1 - 0.1;
    for (const z of [-1.3, 1.3]) G.add(box(0.12, 2.7, 0.12, MAT.alu, ex, 0, z));
    G.add(box(0.14, 0.18, 2.74, MAT.alu, ex, 2.62, 0));
    for (const z of [-0.62, 0.62]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 2.55), MAT.glass); d.rotation.y = Math.PI / 2; d.position.set(ex, 1.3, z); G.add(d); }
    G.add(box(1.2, 0.012, 2.2, std('#2b2f36', { roughness: 1 }), ex - 0.8, 0, 0, { cast: false }));
  }

  // ---------- live updates ----------
  setCounts(perRoom = {}) {
    for (const [key, s] of Object.entries(this.signs)) {
      const n = perRoom[key] || 0;
      if (n === s.n) continue;
      s.n = n; signDraw(s.c, s.name, s.color, s.sub, n); s.tex.needsUpdate = true;
    }
  }

  setScreen(seat, mode, color = '#88a', kind = 'editor') {
    if (!seat?.screens) return;
    for (const [n, s] of seat.screens.entries()) {
      const k2 = mode === 'work' ? (n === 1 && kind === 'editor' ? 'terminal' : kind) : 'dashboard';
      const sig = mode + color + k2;
      if (s.userData.sig === sig) continue;
      s.userData.sig = sig; s.userData.mode = mode;
      if (mode === 'work') { s.material.map = screenTex(k2, color); s.material.color.setScalar(1.5); }
      else if (mode === 'idle') { s.material.map = screenTex('dashboard', color); s.material.color.setScalar(0.5); }
      else if (mode === 'wait') { s.material.map = screenTex(k2, color); s.material.color.set('#ffb020'); }
      else { s.material.map = null; s.material.color.set('#05070b'); }
      s.material.needsUpdate = true;
    }
  }

  setDaylight(k, hour) {
    drawSky(this.skyCanvas, k, hour); this.skyTex.needsUpdate = true; if (this.skyTexW) { this.skyTexW.image = this.skyCanvas; this.skyTexW.needsUpdate = true; }
    const sk = 0.55 + 0.45 * k;
    if (this.skyN) this.skyN.material.color.setScalar(sk); if (this.skyW) this.skyW.material.color.setScalar(sk);
    for (const l of this.nightLights) l.intensity = (1 - k) * 9;
    this._glowMat?.color.set('#fff2dc').multiplyScalar(1.1 + (1 - k) * 0.9);
  }

  update(dt, t) {
    for (const tex of allScrolling()) tex.offset.y = (tex.offset.y + dt * 0.05) % 1;
    for (const s of this.screens) {
      const m = s.userData.mode;
      if (m === 'work') s.material.color.setScalar(1.4 + Math.random() * 0.15);
      else if (m === 'wait') s.material.color.setRGB(1, 0.69, 0.13).multiplyScalar(0.8 + 0.9 * Math.abs(Math.sin(t * 3)));
    }
    if (this.leds) this.leds.forEach((l, i) => { l.material.color.set(Math.sin(t * 3 + i * 1.7) > 0.2 ? '#B6FF3B' : '#25330e'); });
    if (this.arcadeScreen) this.arcadeScreen.material.color.setHSL((t * 0.05) % 1, 0.8, 0.55);
    // WC stall doors (smooth open/close) + flush ring
    if (this.stalls) for (const s of this.stalls) {
      const want = s.open ? -1.75 : 0;
      if (Math.abs(s.ang - want) > 0.002) { s.ang += (want - s.ang) * Math.min(1, dt * 5); s.pivot.rotation.y = s.ang; }
      if (s.flushT >= 0) {
        s.flushT += dt; const k = s.flushT / 1.4;
        if (k >= 1) { s.flushT = -1; s.flush.visible = false; }
        else { s.flush.scale.setScalar(0.6 + k * 1.2); s.flush.rotation.z = k * 6; s.flush.material.opacity = 0.85 * (1 - k); }
      }
    }
    // TV: football game, texture refreshed only at TV_FPS rate
    if (this.tv && this.tv.update(dt)) this.tvTex.needsUpdate = true;
    for (let f = 0; f < this.flags.length; f++) { const p = this.flags[f].geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(t * 3 + x * 6 + f) * 0.06 * x); } p.needsUpdate = true; }
  }
}
