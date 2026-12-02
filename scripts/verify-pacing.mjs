// Temp yoxlaması (brauzersiz, sürətləndirilmiş 4 saat): trips.js planlayıcısı founder-in qaydalarına əməl edirmi?
//  • eyni anda mətbəx/WC-də ≤ MAX_AWAY; hər agent iki səfər arası ≥ TRIP_GAP[0]; WC mətbəxdən az;
//  • oyun guşəsində eyni anda ≤ 1 qrup, 2–3 nəfər, 5–10 dəq; yalnız boş agentlər; işə çağırılan dərhal qayıdır.
// node scripts/verify-pacing.mjs
import { buildLayout, PLACES } from '../public/js/layout.js';
import * as T from '../public/js/trips.js';

buildLayout({ games: { key: 'games', name: 'Games', color: '#f00', order: 1 }, research: { key: 'research', name: 'R', color: '#0f0', order: 0 }, product: { key: 'product', name: 'P', color: '#00f', order: 2 }, content: { key: 'content', name: 'C', color: '#ff0', order: 3 } });
const WALK = 14; // səfər başına təxmini yeriş (san)
const office = { stallDoor() {}, stallBusy() {}, flush() {}, tv: { start() {}, stop() {}, onGoal: null } };
const chars = new Map();
const mgr = { chars, office, clock: 0, plan: (c, room, pts) => pts, goSeat(c) { c.path = [{ x: 0, z: 0 }]; c.mode = 'walk'; c.walkLeft = WALK; } };
const trips = new T.Trips(mgr);
for (let i = 0; i < 26; i++) {
  const c = { id: 'a' + i, ready: true, npc: null, leaving: false, trip: null, mode: 'sit', path: [], waveT: -1, cheerT: -1, seat: { room: 'x' }, t: 0,
    agent: { kind: 'roster', status: 'idle' }, starts: [], sitDown() { this.mode = 'sit'; } };
  chars.set(c.id, c);
}
const errs = []; let maxAway = 0, maxGroups = 0; const kinds = {}; const sessions = [];
const DT = 0.5, END = 4 * 3600;
let lastSes = null;
for (let t = 0; t < END; t += DT) {
  mgr.clock = t;
  // təsadüfi iş: hər agent arada "working" olur (5–15 dəq), sonra yenə idle
  for (const c of chars.values()) {
    c.t = t;
    if (c.agent.status === 'idle' && Math.random() < DT / 1800) { c.agent.status = 'working'; c.workUntil = t + 300 + Math.random() * 600; if (c.trip) { trips.cancel(c); if (c.trip?.stage !== 'back') errs.push(`${c.id} işə çağırıldı, qayıtmadı`); } }
    else if (c.agent.status === 'working' && t > c.workUntil) c.agent.status = 'idle';
    if (c.path.length) { c.walkLeft = (c.walkLeft ?? WALK) - DT; if (c.walkLeft <= 0) { c.path = []; c.walkLeft = WALK; if (c.trip) trips.arrive(c); } }
  }
  const before = new Set([...chars.values()].filter((c) => c.trip).map((c) => c.id));
  trips.tick(DT, t);
  for (const c of chars.values()) if (c.trip && !before.has(c.id)) {
    if (c.agent.status !== 'idle') errs.push(`${c.id} ${c.agent.status} ikən səfərə çıxdı`);
    const last = c.starts[c.starts.length - 1];
    if (last != null && t - last < T.TRIP_GAP[0] - 1) errs.push(`${c.id}: iki səfər arası ${(t - last).toFixed(0)} san`);
    c.starts.push(t); kinds[c.trip.kind] = (kinds[c.trip.kind] || 0) + 1;
    if (c.trip.kind !== 'lounge' && c.trip.steps.length) for (const s of c.trip.steps) if (s.plan) { c.walkLeft = WALK; }
  }
  // sessiyalar
  if (trips.session && trips.session !== lastSes) { lastSes = trips.session; sessions.push({ start: t, n: lastSes.members.size, dur: lastSes.endAt - t }); }
  if (!trips.session && lastSes) { sessions[sessions.length - 1].ended = t; lastSes = null; }
  const away = [...chars.values()].filter((c) => c.trip && c.trip.kind !== 'lounge').length;
  maxAway = Math.max(maxAway, away); maxGroups = Math.max(maxGroups, trips.session ? 1 : 0);
  if (away > T.MAX_AWAY) errs.push(`t=${t}: eyni anda ${away} agent mətbəx/WC-də`);
}
const wc = (kinds.stall || 0) + (kinds.urinal || 0);
if (wc >= (kinds.kitchen || 0)) errs.push(`WC (${wc}) mətbəxdən (${kinds.kitchen}) az deyil`);
for (const s of sessions) { if (s.n < T.LOUNGE_SIZE[0] || s.n > T.LOUNGE_SIZE[1]) errs.push(`sessiya ölçüsü ${s.n}`); if (s.dur < T.LOUNGE_DUR[0] - 1 || s.dur > T.LOUNGE_DUR[1] + 1) errs.push(`sessiya müddəti ${s.dur}`); }
console.log(JSON.stringify({ hours: END / 3600, agents: chars.size, kinds, maxAway, maxGroups, sessions: sessions.length, sessionSizes: sessions.map((s) => s.n).join(','), avgSessionMin: +(sessions.reduce((a, s) => a + s.dur, 0) / Math.max(1, sessions.length) / 60).toFixed(1), tripsPerAgentHour: +(Object.values(kinds).reduce((a, b) => a + b, 0) / chars.size / (END / 3600)).toFixed(2), errors: errs.slice(0, 10), nerr: errs.length }));
process.exit(errs.length ? 1 : 0);
