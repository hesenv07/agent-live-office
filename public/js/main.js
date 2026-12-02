// Napoleon HQ — entry point: scene + office + characters + feed + UI + SSE.
// Note: the browser only reads from the local server; no LLM is ever called.
import * as THREE from 'three';
import { Stage } from './scene.js';
import { preload } from './assets.js';
import { Office } from './rooms.js';
import { CharacterManager } from './characters.js';
import { Beams } from './beams.js';
import { UI } from './ui.js';
import { drawWallboard } from './wallboard.js';
import { ROOMS, DEPT, PLACES, FLOOR, LAYOUT, buildLayout, founderSeat } from './layout.js';
import { Pets } from './pets.js';
import { daylight } from './daylight.js';
import { OFFICE } from './office-config.js';
document.title = OFFICE.name;
for (const h of document.querySelectorAll('h1')) if (h.textContent.trim() === 'Napoleon HQ') h.textContent = OFFICE.name;

const stage = new Stage(document.getElementById('app'));
const office = new Office(stage.scene);
const beams = new Beams(stage.scene);
const mgr = new CharacterManager(stage.scene, office, beams);
mgr.camera = stage.camera;
const pets = new Pets(stage.scene);
let state = null, selected = null, hovered = null, layoutSig = '', rosterSig = '';
const params = new URLSearchParams(location.search);

const ui = new UI({
  home: () => stage.resetView(false, 'overview'),
  cinema: () => stage.resetView(false, 'cinema'),
  quality: () => { stage.setQuality(stage.quality === 'high' ? 'medium' : 'high'); return stage.quality; },
  selectAgent: (id, fly) => selectAgent(id, fly),
  selectRoom: (key, fly) => selectRoom(key, fly),
  personaOf: (id) => mgr.chars.get(id)?.persona,
  npc: (id) => mgr.npc(id),
  jump: (key) => jumpTo(key),
  nav: (a) => { if (a === 'in') stage.zoomBy(0.65); else if (a === 'out') stage.zoomBy(1.5); else if (a === 'left') stage.rotateBy(-Math.PI / 4); else if (a === 'right') stage.rotateBy(Math.PI / 4); else stage.resetView(false, 'overview'); },
  cleared: () => { if (selected) selected.selected = false; selected = null; },
});

// Room menu / keys 1–9: fly to any room, the CEO desk, the kitchen, the WC, the lobby
function jumpTo(key) {
  if (key === 'ceo') { const s = founderSeat(); stage.focus({ x: s.desk.x + 0.4, z: s.desk.z - 0.2 }, 11, 0.9); return; }
  const P = PLACES[key];
  if (P) { stage.focus({ x: (P.x0 + P.x1) / 2, z: P.z0 != null ? (P.z0 + P.z1) / 2 + (key === 'kitchen' ? -0.6 : 0) : 0 }, 15, key === 'kitchen' ? 0.55 : 0.8); return; }
  if (ROOMS[key]) selectRoom(key, true);
}
function refreshJump() {
  const order = Object.values(ROOMS).sort((a, b) => a.col - b.col || (a.row === 'back' ? -1 : 1));
  ui.setJumpItems([
    { key: 'ceo', name: `CEO throne (${OFFICE.founder.name})`, color: '#d9ad45' },
    ...order.map((r) => ({ key: r.key, name: DEPT[r.key]?.name || r.key, color: DEPT[r.key]?.color || '#fff' })),
    { key: 'kitchen', name: 'Kitchen', color: '#e9a23b' }, { key: 'gameroom', name: 'Game corner (TV)', color: '#9D7BFF' }, { key: 'wc', name: 'WC', color: '#5b9bff' }, { key: 'lobby', name: 'Lobby / entrance', color: '#c9b08a' },
  ]);
}

function selectAgent(id, fly = false) {
  if (selected) selected.selected = false;
  const c = mgr.chars.get(id);
  selected = c || null;
  if (c) { c.selected = true; c.greet(); if (fly) stage.focus(c.root.position, 11); }
  ui.open({ type: 'agent', id });
}
function selectRoom(key, fly = false) {
  if (selected) selected.selected = false; selected = null;
  ui.open({ type: 'room', id: key });
  if (fly && ROOMS[key]) stage.focus({ x: ROOMS[key].cx, z: ROOMS[key].cz }, 22);
}
mgr.onSelect = (c) => selectAgent(c.id);
mgr.onFly = (c) => { selectAgent(c.id); stage.focus(c.root.position, 8.5); };
mgr.onHover = (c, on) => setHover(on ? c : null);
function setHover(c) {
  if (hovered && hovered !== c) { hovered.hovered = false; hovered.el?.classList.remove('hover'); }
  hovered = c;
  if (c) { c.hovered = true; c.el.classList.add('hover'); }
  document.body.style.cursor = c ? 'pointer' : '';
}

// --- Raycast ---
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
function pick(ev) {
  const r = stage.renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, stage.camera);
  const hitC = ray.intersectObjects(mgr.pickables(), false)[0];
  if (hitC) return { char: hitC.object.userData.character };
  const hitR = ray.intersectObjects(office.pickables, false)[0];
  if (hitR) return hitR.object.userData.wallboard ? { kpi: true, point: hitR.point } : { room: hitR.object.userData.room, point: hitR.point };
  return null;
}
// double-click / double-tap: fly to a person or room; on empty floor, zoom towards that point
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const gp = new THREE.Vector3();
function flyAt(ev) {
  const p = pick(ev);
  if (p?.char) { mgr.onFly(p.char); return; }
  if (p?.room && ROOMS[p.room]) { selectRoom(p.room, true); return; }
  if (p?.room && PLACES[p.room]) { jumpTo(p.room); return; }
  if (ray.ray.intersectPlane(ground, gp)) stage.focus({ x: gp.x, z: gp.z }, Math.max(8, stage.camera.position.distanceTo(stage.controls.target) * 0.55));
}
const canvas = stage.renderer.domElement;
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || e.buttons) return;
  const p = pick(e); setHover(p?.char || null);
  if (!p?.char) document.body.style.cursor = p?.room || p?.kpi ? 'pointer' : '';
});
let lastTap = null;
canvas.addEventListener('dblclick', (e) => { if (e.pointerType !== 'touch') flyAt(e); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
  if (moved > 6 || e.button > 0) return;
  if (e.pointerType === 'touch') { // mobile: double-tap = fly
    const now = performance.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap = null; flyAt(e); return; }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
  const p = pick(e);
  if (p?.char) selectAgent(p.char.id);
  else if (p?.kpi) ui.open({ type: 'kpi' });
  else if (p?.room) selectRoom(p.room);
  else ui.close();
});

// --- Day / night (office time zone) ---
function applyDaylight() {
  const d = daylight(new Date(), params.has('hour') ? Number(params.get('hour')) : null);
  stage.setDaylight(d.k); office.setDaylight(d.k, d.hour);
  document.body.classList.toggle('night', d.k < 0.3);
}

// --- Data ---
function rebuildIfNeeded(s) {
  const sig = buildLayout(s.rooms);
  const roster = s.agents.filter((a) => a.kind === 'roster' || a.kind === 'runner');
  const rs = roster.map((a) => `${a.id}:${a.seatIndex}:${(a.desk || []).join('+')}`).join('|');
  if (sig === layoutSig && rs === rosterSig) return;
  const first = !layoutSig;
  layoutSig = sig; rosterSig = rs;
  office.build(roster);
  stage.span = FLOOR.maxX - FLOOR.minX; stage.spanCx = (FLOOR.maxX + FLOOR.minX) / 2;
  stage.bounds = { minX: FLOOR.minX, maxX: FLOOR.maxX, minZ: FLOOR.minZ, maxZ: FLOOR.maxZ };
  stage.resize();
  if (first) stage.resetView(true); else { mgr.relayout(); pets.relayout(); }
  pets.ensure(); refreshJump();
  applyDaylight();
}
function apply(s) {
  state = s;
  rebuildIfNeeded(s);
  ui.update(s);
  office.setCounts(s.kpi?.perRoom);
  if (office.wallCanvas) { drawWallboard(office.wallCanvas, s); office.wallTex.needsUpdate = true; }
  mgr.sync(s.agents);
  window.__state = s;
}
function connect() {
  const es = new EventSource('/api/events');
  es.addEventListener('state', (e) => { ui.setConn(true); if (!window.__sim) apply(JSON.parse(e.data)); });
  es.onopen = () => ui.setConn(true);
  es.onerror = () => ui.setConn(false);
}
ui.onFeedClick = (aid) => { const c = mgr.chars.get(aid); if (c) selectAgent(aid, true); };

// --- Keep labels from overlapping ---
// v4 fix: previously only the name "pill" was measured; a working agent's tool bubble covered the name of
// the label above it → live agents' names were hidden. Now the whole label (bubble + name) is one box.
const _items = [];
const MAX_LIFT = 110; // px: never push higher than this (so the label stays attached to the character)
function declutter() {
  const items = _items; items.length = 0;
  for (const c of mgr.chars.values()) {
    if (!c.ready || !c.el.isConnected || c.el.style.display === 'none' || c.fade < 0.15) continue;
    const n = c.nameBox.getBoundingClientRect();
    if (!n.width) continue;
    const dy0 = c._dy || 0;
    const it = { c, x: n.left - 3, y: n.top - dy0 - 2, w: n.width + 6, h: n.height + 4, by: 0 };
    if (c.bubbleEl.classList.contains('show')) { // the bubble sits above the name: full box
      const b = c.bubbleEl.getBoundingClientRect();
      if (b.width) { const x0 = Math.min(it.x, b.left - 3), x1 = Math.max(it.x + it.w, b.right + 3); it.by = it.y - (b.top - dy0 - 2); it.x = x0; it.w = x1 - x0; }
    }
    items.push(it);
  }
  items.sort((a, b) => b.y - a.y);
  const placed = [];
  const hitAt = (x, y, w, h) => { for (const p of placed) if (x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y) return p; return null; };
  for (const it of items) {
    // 1) if the full label (bubble + name) fits in place — leave it; 2) otherwise hide the bubble (name stays) and lift it if needed
    let compact = false, dy = 0;
    if (it.by && hitAt(it.x, it.y - it.by, it.w, it.h + it.by)) compact = true;
    const top = compact || !it.by ? it.y : it.y - it.by, hh = compact || !it.by ? it.h : it.h + it.by;
    for (let k = 0; k < 10; k++) {
      const hit = hitAt(it.x, top + dy, it.w, hh);
      if (!hit) break;
      const ndy = hit.y - hh - top;
      if (ndy < -MAX_LIFT) break;
      dy = ndy;
    }
    placed.push({ x: it.x, y: top + dy, w: it.w, h: hh });
    dy = Math.round(dy);
    if (dy !== (it.c._dy || 0)) { it.c._dy = dy; it.c.el.style.setProperty('--dy', `${dy}px`); }
    if (compact !== !!it.c._compact) { it.c._compact = compact; it.c.el.classList.toggle('compact', compact); }
  }
}
setInterval(declutter, 200);

// --- Loading ---
const bar = document.querySelector('#loader .bar i');
await preload((p) => { bar.style.width = `${Math.round(p * 100)}%`; });
try { apply(await (await fetch('/api/state')).json()); } catch (e) { console.warn('failed to fetch state', e); }
connect();
setInterval(() => { if (state && office.wallCanvas) { drawWallboard(office.wallCanvas, state); office.wallTex.needsUpdate = true; } }, 30000);
setInterval(applyDaylight, 60000);
document.getElementById('loader').classList.add('done');

// --- Loop ---
const timer = new THREE.Timer();
let fpsAcc = 0, fpsN = 0, frameMs = 0;
function loop() {
  timer.update();
  const dt = Math.min(0.05, timer.getDelta()), t = timer.getElapsed();
  const t0 = performance.now();
  office.update(dt, t); mgr.update(dt, t); pets.update(dt, t); beams.update(dt);
  stage.render(dt);
  frameMs += performance.now() - t0; fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) { window.__fps = Math.round(fpsN / fpsAcc); window.__frameMs = +(frameMs / fpsN).toFixed(2); fpsAcc = 0; fpsN = 0; frameMs = 0; }
  requestAnimationFrame(loop);
}
loop();
ui.setQualityLabel(stage.quality);
const focusRoom = (key, dist = 22) => { const r = ROOMS[key]; if (r) stage.focus({ x: r.cx, z: r.cz }, dist); };
const focusAgent = (id, dist = 12) => { const c = mgr.chars.get(id); if (!c) return; const p = c.seat ? c.seat.seat : c.root.position; stage.focus({ x: p.x, z: p.z }, dist); };
window.__hq = { stage, office, mgr, ui, beams, pets, apply, LAYOUT, ROOMS, PLACES, focusRoom, focusAgent, jumpTo };
