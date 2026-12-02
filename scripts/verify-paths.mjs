// Path check: kitchen / WC (stall + urinal + sink) / game corner trips + cleaner + cats never walk through walls.
// Every 100 ms the position of each moving character is checked:
//  • if inside a room/kitchen/WC/game corner rectangle, it must have "entered" that place (c.room) or be next to the doorway
//    (the game corner has no wall — its south side is open, but crossing the kitchen partition / north wall is not allowed);
//  • the WC stall front line may only be crossed through the doorway while the door is OPEN; never through stall partitions;
//  • no walking through the sofa (only a player standing straight up from their own seat);
//  • nobody disappears in the WC (v4.1: "vanishing" at the door was removed).
// node scripts/verify-paths.mjs [seconds]  → JSON + exit 0/1
import { chromium } from 'playwright';
const secs = Number(process.argv[2] || 120);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto((process.env.HQ_URL || 'http://127.0.0.1:4242/')); await p.waitForSelector('#loader.done', { timeout: 60000 }); await p.waitForTimeout(2000);
const res = await p.evaluate(async (secs) => {
  const { mgr, ROOMS, PLACES, pets, office } = window.__hq;
  // send idle permanent staff from different rooms: kitchen, stall, urinal (+ sink), 2 people to the game corner
  const idle = [...mgr.chars.values()].filter((c) => c.agent.kind === 'roster' && c.mode === 'sit' && !c.trip && c.agent.status === 'idle');
  const byRoom = {}; for (const c of idle) (byRoom[c.seat.room] ||= []).push(c);
  const order = Object.values(byRoom).flatMap((l, i) => l.map((c, j) => ({ c, k: j * 10 + i }))).sort((a, b) => a.k - b.k).map((x) => x.c);
  const sent = [];
  const kinds = ['kitchen', 'stall', 'urinal', 'kitchen', 'stall', 'stall', 'urinal'];
  for (const [i, kind] of kinds.entries()) { const c = order[i]; if (c && mgr.startTrip(c, kind)) sent.push({ id: c.id, kind }); }
  const group = order.slice(kinds.length, kinds.length + 3);
  if (mgr.trips.startLounge(group, undefined, { watchers: 1 })) { for (const c of group) sent.push({ id: c.id, kind: 'lounge' }); mgr.trips.session.endAt = mgr.clock + Math.min(70, secs * 0.5); } // short session: the way out is checked too
  const rects = [];
  const HW = 5.25, HD = 4.5;
  for (const r of Object.values(ROOMS)) rects.push({ key: r.key, x0: r.cx - HW + 0.12, x1: r.cx + HW - 0.12, z0: r.cz - HD + 0.12, z1: r.cz + HD - 0.12, doors: [{ x: r.cx + r.door, z: r.cz + r.doorSide * HD }] });
  for (const k2 of ['kitchen', 'wc']) { const P = PLACES[k2]; rects.push({ key: k2, x0: P.x0 + 0.15, x1: P.x1 - 0.15, z0: Math.min(P.z0, P.z1) + 0.12, z1: Math.max(P.z0, P.z1) - 0.12, doors: [{ x: P.doorX, z: k2 === 'kitchen' ? P.z1 : P.z0 }] }); }
  const G = PLACES.gameroom;
  rects.push({ key: 'gameroom', x0: G.x0 + 0.15, x1: G.x1 - 0.15, z0: G.z0 + 0.12, z1: G.z1, open: G.z1 - 1.0, doors: [] });
  const W = PLACES.wc, S = office.stalls; // door angle (ang) lives on the office object
  const sofa = { x0: G.sofa.x - 1.15, x1: G.sofa.x + 1.15, z0: G.sofa.z - 0.55, z1: G.sofa.z + 0.55 };
  const bad = []; const seen = new Set(); const prev = new Map();
  const stats = { samples: 0, brewed: 0, carried: 0, stallSat: 0, doorClosedWhileSat: 0, urinal: 0, washed: 0, loungeSeated: 0, watching: 0, vanished: 0, doorCrossings: 0 };
  const flag = (key, o) => { if (!seen.has(key)) { seen.add(key); bad.push(o); } };
  const t0 = performance.now();
  while (performance.now() - t0 < secs * 1000) {
    for (const c of mgr.chars.values()) {
      if (!c.ready || c.leaving) continue;
      stats.samples++;
      const tr = c.trip, st = tr?.steps?.[tr.i];
      if (tr && tr.stage === 'act') {
        if (tr.pose === 'brew') stats.brewed++;
        if (tr.pose === 'wash') stats.washed++;
        if (tr.kind === 'stall' && c.perch) { stats.stallSat++; const s = S.find((s) => Math.abs(s.x - c.perch.x) < 0.01); if (s && s.ang > -0.1) stats.doorClosedWhileSat++; }
        if (tr.kind === 'urinal' && tr.i === 0) stats.urinal++;
        if (tr.kind === 'lounge' && c.perch) stats.loungeSeated++;
        if (tr.kind === 'lounge' && c.watcher) stats.watching++;
      }
      if (c.hold && c.mode !== 'sit') stats.carried++;
      if (tr && (c.hidden || !c.root.visible)) { stats.vanished++; flag(c.id + 'vanish', { id: c.id, name: c.agent.name, vanished: tr.kind }); }
      const x = c.root.position.x, z = c.root.position.z;
      const pv = prev.get(c.id); prev.set(c.id, { x, z });
      const walking = c.path.length || c.mode === 'walk';
      if (!walking) continue;
      for (const R of rects) {
        if (x < R.x0 || x > R.x1 || z < R.z0 || z > R.z1) continue;
        const nearDoor = R.doors.some((d) => Math.abs(x - d.x) < 1.0 && Math.abs(z - d.z) < 1.2) || (R.open != null && z > R.open);
        if (c.room !== R.key && !nearDoor) flag(c.id + R.key, { id: c.id, name: c.agent.name, in: R.key, room: c.room, x: +x.toFixed(2), z: +z.toFixed(2) });
      }
      // sofa
      if (x > sofa.x0 && x < sofa.x1 && z > sofa.z0 && z < sofa.z1) {
        const ok = tr?.kind === 'lounge' && G.seats.some((s) => Math.abs(s.x - x) < 0.12);
        if (!ok) flag(c.id + 'sofa', { id: c.id, name: c.agent.name, through: 'sofa', x: +x.toFixed(2), z: +z.toFixed(2) });
      }
      // WC stalls: front line only through an open door; never through partitions
      if (pv) for (const s of S) {
        const crossF = (pv.z - s.front) * (z - s.front) < 0 && x > s.left && x < s.right;
        if (crossF) {
          stats.doorCrossings++;
          const inGap = x > s.doorX0 + 0.05 && x < s.doorX0 + s.doorW - 0.05;
          if (!inGap || s.ang > -1.0) flag(c.id + 'stall' + s.x, { id: c.id, name: c.agent.name, stall: S.indexOf(s), x: +x.toFixed(2), z: +z.toFixed(2), doorAng: +s.ang.toFixed(2), inGap });
        }
        for (const e of [s.left, s.right]) if ((pv.x - e) * (x - e) < 0 && z < s.front && z > W.z0) flag(c.id + 'part' + e, { id: c.id, name: c.agent.name, through: 'stall partition', x: +x.toFixed(2), z: +z.toFixed(2) });
      }
    }
    // cats: the CEO cat never leaves the executive room, the hallway cat never enters any room
    for (const cat of pets.cats) {
      const x = cat.root.position.x, z = cat.root.position.z;
      const inR = rects.find((R) => x >= R.x0 && x <= R.x1 && z >= R.z0 && z <= R.z1);
      if (cat.opts.zone === 'ceo' && inR?.key !== 'boss') flag('cat' + cat.opts.name + (inR?.key || 'c'), { cat: cat.opts.name, x, z, in: inR?.key || 'corridor' });
      if (cat.opts.zone === 'hall' && inR) flag('cat' + cat.opts.name + inR.key, { cat: cat.opts.name, x, z, in: inR.key });
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  const back = sent.map(({ id, kind }) => { const c = mgr.chars.get(id); return { kind, name: c.agent.name, trip: c.trip ? `${c.trip.kind}#${c.trip.i}:${c.trip.stage}` : null, seated: c.mode === 'sit' && !c.path.length }; });
  return { sent: sent.length, bad: bad.slice(0, 20), nbad: bad.length, stats, back, tv: office.tv?.score };
}, secs);
console.log(JSON.stringify(res, null, 1));
await b.close();
const S = res.stats;
const ok = res.nbad === 0 && res.sent > 0 && S.vanished === 0 && S.stallSat > 0 && S.doorClosedWhileSat > 0 && S.urinal > 0 && S.washed > 0 && S.loungeSeated > 0 && S.brewed > 0;
console.log(ok ? 'OK: 0 wall crossings, visible in the WC, stall door opens and closes' : 'FAIL');
process.exit(ok ? 0 : 1);
