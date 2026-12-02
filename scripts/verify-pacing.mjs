// Pacing check (no browser, 4 accelerated hours): does the trips.js scheduler follow the founder's rules?
//  • ≤ MAX_AWAY in the kitchen/WC at once; ≥ TRIP_GAP[0] between two trips per agent; fewer WC than kitchen trips;
//  • ≤ 1 group in the game corner at once, 2–3 people, 5–10 min; idle agents only; an agent called to work returns immediately.
// node scripts/verify-pacing.mjs
import { buildLayout, PLACES } from '../public/js/layout.js';
import * as T from '../public/js/trips.js';

buildLayout({ games: { key: 'games', name: 'Games', color: '#f00', order: 1 }, research: { key: 'research', name: 'R', color: '#0f0', order: 0 }, product: { key: 'product', name: 'P', color: '#00f', order: 2 }, content: { key: 'content', name: 'C', color: '#ff0', order: 3 } });
const WALK = 14; // approximate walk per trip (s)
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
  // random work: each agent occasionally becomes "working" (5–15 min), then idle again
  for (const c of chars.values()) {
    c.t = t;
    if (c.agent.status === 'idle' && Math.random() < DT / 1800) { c.agent.status = 'working'; c.workUntil = t + 300 + Math.random() * 600; if (c.trip) { trips.cancel(c); if (c.trip?.stage !== 'back') errs.push(`${c.id} was called to work but did not return`); } }
    else if (c.agent.status === 'working' && t > c.workUntil) c.agent.status = 'idle';
    if (c.path.length) { c.walkLeft = (c.walkLeft ?? WALK) - DT; if (c.walkLeft <= 0) { c.path = []; c.walkLeft = WALK; if (c.trip) trips.arrive(c); } }
  }
  const before = new Set([...chars.values()].filter((c) => c.trip).map((c) => c.id));
  trips.tick(DT, t);
  for (const c of chars.values()) if (c.trip && !before.has(c.id)) {
    if (c.agent.status !== 'idle') errs.push(`${c.id} went on a trip while ${c.agent.status}`);
    const last = c.starts[c.starts.length - 1];
    if (last != null && t - last < T.TRIP_GAP[0] - 1) errs.push(`${c.id}: ${(t - last).toFixed(0)} s between two trips`);
    c.starts.push(t); kinds[c.trip.kind] = (kinds[c.trip.kind] || 0) + 1;
    if (c.trip.kind !== 'lounge' && c.trip.steps.length) for (const s of c.trip.steps) if (s.plan) { c.walkLeft = WALK; }
  }
  // sessions
  if (trips.session && trips.session !== lastSes) { lastSes = trips.session; sessions.push({ start: t, n: lastSes.members.size, dur: lastSes.endAt - t }); }
  if (!trips.session && lastSes) { sessions[sessions.length - 1].ended = t; lastSes = null; }
  const away = [...chars.values()].filter((c) => c.trip && c.trip.kind !== 'lounge').length;
  maxAway = Math.max(maxAway, away); maxGroups = Math.max(maxGroups, trips.session ? 1 : 0);
  if (away > T.MAX_AWAY) errs.push(`t=${t}: ${away} agents in the kitchen/WC at once`);
}
const wc = (kinds.stall || 0) + (kinds.urinal || 0);
if (wc >= (kinds.kitchen || 0)) errs.push(`WC (${wc}) is not less than kitchen (${kinds.kitchen})`);
for (const s of sessions) { if (s.n < T.LOUNGE_SIZE[0] || s.n > T.LOUNGE_SIZE[1]) errs.push(`session size ${s.n}`); if (s.dur < T.LOUNGE_DUR[0] - 1 || s.dur > T.LOUNGE_DUR[1] + 1) errs.push(`session duration ${s.dur}`); }
console.log(JSON.stringify({ hours: END / 3600, agents: chars.size, kinds, maxAway, maxGroups, sessions: sessions.length, sessionSizes: sessions.map((s) => s.n).join(','), avgSessionMin: +(sessions.reduce((a, s) => a + s.dur, 0) / Math.max(1, sessions.length) / 60).toFixed(1), tripsPerAgentHour: +(Object.values(kinds).reduce((a, b) => a + b, 0) / chars.size / (END / 3600)).toFixed(2), errors: errs.slice(0, 10), nerr: errs.length }));
process.exit(errs.length ? 1 : 0);
