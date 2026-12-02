// Boş agentlərin masadan kənar səfərləri: mətbəx (çay/kofe), WC (kabin və ya pissuar + əl yuma), oyun guşəsi (futbol).
// Hər səfər "addımlar" ardıcıllığıdır: yeri → oraya yeri (yalnız qapılardan) → hərəkət (müddət, poza) → növbəti addım.
// İşləyən agent heç vaxt masadan qalxmır; səfərdə ikən işə çağırılsa dərhal (kabindən çıxıb) masasına qayıdır.
// three.js-dən asılı deyil: node-da planlayıcı testi üçün idxal oluna bilər (scripts/verify-pacing.mjs).
import { PLACES } from './layout.js';

// ---------- Temp (founder: "realist olsun") — bütün rəqəmlər saniyə ----------
export const MAX_AWAY = 2;                     // eyni anda mətbəx + WC-də ən çox 2 agent
export const TRIP_GAP = [8 * 60, 12 * 60];     // hər agent ən çox ~8–12 dəqiqədə bir (təsadüfi)
export const FIRST_TRIP = [30, 8 * 60];        // açılışdan sonra agentin ilk səfərinə qədər
export const START_GAP = [60, 150];            // ofis üzrə iki səfərin başlanğıcı arası ən az
export const WC_SHARE = 0.3;                   // səfərlərin ~30%-i WC (mətbəx daha tez-tez)
export const URINAL_SHARE = 0.45;              // WC səfərlərinin ~45%-i pissuar (qısa)
export const STALL_SIT = [25, 60];             // kabində oturma
export const URINAL_STAND = [10, 18];          // pissuarda
export const WASH = [4, 7];                    // əl yuma
export const BREW = [6, 9];                    // çay/kofe hazırlama
export const LOUNGE_GROUPS = 1;                // oyun guşəsində eyni anda ən çox 1 qrup
export const LOUNGE_SIZE = [2, 3];             // qrup: 2–3 boş agent
export const LOUNGE_DUR = [5 * 60, 10 * 60];   // sessiya 5–10 dəq
export const LOUNGE_GAP = [6 * 60, 15 * 60];   // sessiyalar arası fasilə
export const LOUNGE_FIRST = [40, 120];          // açılışdan sonra ilk sessiya
export const WATCH_CHANCE = 0.35;              // 3 nəfərlik qrupda 3-cü ayaq üstə baxır (oynamır)
export const CHECK_EVERY = [6, 12];            // planlayıcı yoxlama intervalı

const rnd = ([a, b]) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const cp = (p) => ({ x: p.x, z: p.z });
const N = Math.PI, S = 0, W = -Math.PI / 2;    // baxış istiqaməti: şimal (-z), cənub (+z), qərb (-x)

export class Trips {
  constructor(mgr) {
    this.mgr = mgr;
    this.busy = new Map();       // 'stall:0' | 'urinal:1' | 'sink:0' | 'spot:2' | 'sofa:1' | 'watch:0' → char id
    this.session = null;         // oyun guşəsi sessiyası
    this.checkT = 4; this.nextStart = 0; this.loungeNext = null; this.log = [];
  }
  get office() { return this.mgr.office; }

  // eyni anda mətbəx/WC-də olanlar (oyun guşəsi sayılmır)
  awayCount() { let n = 0; for (const c of this.mgr.chars.values()) if (c.trip && c.trip.kind !== 'lounge') n++; return n; }
  eligible(c, t) {
    if (c.nextTrip == null) c.nextTrip = t + rnd(FIRST_TRIP);
    return c.ready && !c.npc && !c.leaving && !c.trip && c.mode === 'sit' && !c.path.length && c.waveT < 0 && c.seat
      && c.agent.status === 'idle' && c.agent.kind !== 'human' && c.agent.role !== 'chief' && t >= c.nextTrip;
  }

  // ---------- planlayıcı ----------
  tick(dt, t) {
    for (const c of this.mgr.chars.values()) {
      const tr = c.trip; if (!tr || !c.ready) continue;
      if (tr.stage === 'act' && t > c.actUntil && c.waveT < 0 && c.cheerT < 0) this.advance(c, t);
    }
    if (this.session && !this.session.members.size) this.endSession(t);
    this.checkT -= dt; if (this.checkT > 0) return;
    this.checkT = rnd(CHECK_EVERY);
    if (!PLACES.kitchen) return;
    const cands = []; for (const c of this.mgr.chars.values()) if (this.eligible(c, t)) cands.push(c);
    if (this.loungeNext == null) this.loungeNext = t + rnd(LOUNGE_FIRST);
    // oyun guşəsi: ən çox 1 qrup, yalnız boş agentlər
    if (!this.session && t >= this.loungeNext && cands.length >= LOUNGE_SIZE[0]) {
      const n = Math.min(cands.length, Math.round(rnd([LOUNGE_SIZE[0], LOUNGE_SIZE[1] + 0.49])));
      const group = []; const pool = [...cands];
      while (group.length < n) group.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      this.startLounge(group, t);
      for (const g of group) cands.splice(cands.indexOf(g), 1);
    }
    // mətbəx / WC
    if (t < this.nextStart || this.awayCount() >= MAX_AWAY || !cands.length) return;
    const c = pick(cands);
    const kind = Math.random() < WC_SHARE ? (Math.random() < URINAL_SHARE ? 'urinal' : 'stall') : 'kitchen';
    if (this.start(c, kind, t)) this.nextStart = t + rnd(START_GAP);
  }

  // ---------- səfər qurmaq ----------
  claim(prefix, n, c) {
    const free = []; for (let i = 0; i < n; i++) if (!this.busy.has(prefix + i)) free.push(i);
    if (!free.length) return -1;
    const i = pick(free); this.busy.set(prefix + i, c.id); return i;
  }
  release(c) { for (const [k, v] of this.busy) if (v === c.id) this.busy.delete(k); }

  // kind: 'kitchen' | 'stall' | 'urinal' | 'wc' (təsadüfi) ; t – indiki vaxt
  start(c, kind, t = c.t) {
    if (kind === 'wc') kind = Math.random() < URINAL_SHARE ? 'urinal' : 'stall';
    const steps = kind === 'kitchen' ? this.kitchenSteps(c) : kind === 'stall' ? this.stallSteps(c) : kind === 'urinal' ? this.urinalSteps(c) : null;
    if (!steps) return false;
    this.begin(c, { kind, place: kind === 'kitchen' ? 'kitchen' : 'wc', steps }, t);
    this.log.push({ t, id: c.id, kind });
    return true;
  }
  begin(c, trip, t) {
    c.trip = { ...trip, i: -1, stage: 'go', pose: null };
    c.lastTrip = t; c.nextTrip = t + rnd(TRIP_GAP);
    this.go(c, 0, true);
  }

  kitchenSteps(c) {
    const K = PLACES.kitchen; if (!K) return null;
    const i = this.claim('spot:', K.spots.length, c); if (i < 0) return null;
    const s = K.spots[i];
    return [{ plan: true, pts: [{ x: K.doorX, z: K.lane }, cp(s)], heading: s.heading, pose: 'brew', dur: BREW,
      done: (c) => { c.hold = true; this.busy.delete('spot:' + i); }, exit: [{ x: K.doorX, z: K.lane }] }];
  }

  // kabin: qapını aç → içəri gir → dön, qapı bağlanır (qırmızı) → otur 25–60 san → qalx, yuyulma → qapı açılır → çıx, qapı bağlanır → əl yu
  stallSteps(c) {
    const P = PLACES.wc; if (!P) return null;
    const i = this.claim('stall:', P.stalls.length, c); if (i < 0) return this.urinalSteps(c);
    const s = P.stalls[i], O = () => this.office;
    const esc = [cp(s.in), cp(s.out)];
    const leave = (c) => { O().stallDoor(i, true); O().stallBusy(i, false); setTimeout(() => { if (this.busy.get('stall:' + i) == null) O().stallDoor(i, false); }, 2500); };
    return [
      { plan: true, pts: [{ x: P.doorX, z: P.lane }, { x: s.out.x, z: P.lane }, cp(s.out)], heading: N, dur: [0.7, 0.9], arrive: () => O().stallDoor(i, true), cancel: () => O().stallDoor(i, false) },
      { pts: [cp(s.in), cp(s.stand)], heading: S, dur: [0.7, 0.9], esc, cancel: leave },
      { pts: [], seat: { ...cp(s.seat), h: 0.47 }, heading: S, dur: STALL_SIT, arrive: () => { O().stallDoor(i, false); O().stallBusy(i, true); }, esc, cancel: leave },
      { pts: [], heading: S, dur: [1.3, 1.6], arrive: () => O().flush(i), done: () => O().stallDoor(i, true), esc, cancel: leave },
      { pts: [cp(s.in), cp(s.out)], heading: N, dur: [0.6, 0.8], cancel: leave,
        done: () => { O().stallDoor(i, false); O().stallBusy(i, false); this.busy.delete('stall:' + i); } },
      this.washStep(c),
    ];
  }
  urinalSteps(c) {
    const P = PLACES.wc; if (!P) return null;
    const i = this.claim('urinal:', P.urinals.length, c); if (i < 0) return null;
    const u = P.urinals[i];
    return [
      { plan: true, pts: [cp(u)], heading: N, dur: URINAL_STAND, done: () => this.busy.delete('urinal:' + i) },
      this.washStep(c),
    ];
  }
  washStep() {
    const P = PLACES.wc;
    let k = -1;
    return {
      pts: (c) => { k = this.claim('sink:', P.sinks.length, c); const s = P.sinks[Math.max(0, k)]; return [cp(s)]; },
      heading: W, pose: 'wash', dur: WASH, done: () => { if (k >= 0) this.busy.delete('sink:' + k); }, exit: [],
    };
  }

  // ---------- oyun guşəsi ----------
  startLounge(group, t = this.mgr.clock || 0, opts = {}) {
    const G = PLACES.gameroom; if (!G || this.session || !group.length) return false;
    const watchers = opts.watchers ?? (group.length === 3 && Math.random() < WATCH_CHANCE ? 1 : 0);
    const ses = this.session = { members: new Set(), endAt: t + rnd(LOUNGE_DUR), tvOn: false, startedAt: t };
    group.forEach((c, n) => {
      ses.members.add(c);
      let steps;
      const until = () => Math.max(1, ses.endAt - (c.t || t));
      if (n >= group.length - watchers) {
        const w = this.claim('watch:', G.watch.length, c), sp = G.watch[Math.max(0, w)];
        steps = [{ plan: true, pts: [cp(sp)], heading: sp.heading, dur: until, exit: [] }];
        c.team = Math.random() < 0.5 ? 0 : 1; c.watcher = true;
      } else {
        const k = this.claim('sofa:', G.seats.length, c), st = G.seats[Math.max(0, k)];
        const back = [cp(st.front), cp(G.around[1]), cp(G.around[0])];
        steps = [
          { plan: true, pts: [cp(G.around[0]), cp(G.around[1]), cp(st.front)], heading: N, dur: [0.2, 0.3] },
          { pts: [], seat: { x: st.x, z: st.z, h: 0.44 }, heading: N, pose: 'pad', dur: until, esc: back, exit: back,
            arrive: () => { if (!ses.tvOn) { ses.tvOn = true; this.office.tv?.start(); } } },
        ];
        c.team = n % 2; c.watcher = false;
      }
      this.begin(c, { kind: 'lounge', place: 'gameroom', steps }, t);
      c.nextTrip = Math.max(c.nextTrip, ses.endAt + rnd(TRIP_GAP) * 0.5);
    });
    if (this.office.tv) this.office.tv.onGoal = (team) => this.goal(team);
    this.log.push({ t, kind: 'lounge', n: group.length });
    return true;
  }
  // TV-də qol: həmin komandanın oyunçuları ayağa qalxıb sevinir, digərləri başını tutur
  goal(team) {
    const ses = this.session; if (!ses) return;
    for (const c of ses.members) {
      if (c.trip?.stage !== 'act') continue;
      if (c.team === team) c.cheerT = 0; else if (!c.watcher) c.groanT = 0;
    }
  }
  endSession(t) {
    if (!this.session) return;
    this.session = null; this.office.tv?.stop();
    this.loungeNext = t + rnd(LOUNGE_GAP);
  }

  // ---------- addım mexanikası ----------
  go(c, i, first = false) {
    const tr = c.trip, st = tr.steps[i];
    tr.i = i; tr.stage = 'go'; tr.pose = null; c.perch = null;
    const pts = typeof st.pts === 'function' ? st.pts(c) : st.pts;
    if (st.plan) c.path = this.mgr.plan(c, tr.place, pts.map(cp));
    else c.path = pts.map(cp);
    c.mode = 'walk';
    if (!c.path.length) this.arrive(c);
  }
  arrive(c) {
    const tr = c.trip;
    if (tr.stage === 'back') { // masaya çatdı
      c.trip = null; c.sitDown();
      if (c.hold) c.sipT = 0; // çaydan bir qurtum, fincan masaya
      return;
    }
    const st = tr.steps[tr.i];
    tr.stage = 'act'; c.mode = 'act'; c.goalHeading = st.heading;
    tr.pose = st.pose || null;
    c.perch = st.seat ? { ...st.seat } : null;
    st.arrive?.(c);
    c.actUntil = c.t + (typeof st.dur === 'function' ? st.dur() : rnd(st.dur));
  }
  advance(c, t) {
    const tr = c.trip, st = tr.steps[tr.i];
    st.done?.(c);
    if (tr.i + 1 < tr.steps.length) { this.go(c, tr.i + 1); return; }
    this.home(c, st.exit || [], t);
  }
  // masaya qayıt: yerdən otaq qapısına exitVia ilə, sonra dəhliz → öz otağı
  home(c, via, t) {
    const tr = c.trip;
    if (tr.kind === 'lounge') this.leaveSession(c, t);
    this.release(c);
    tr.stage = 'back'; tr.pose = null; c.perch = null; c.cheerT = -1; c.groanT = -1;
    c.exitVia = via.map(cp);
    c.mode = 'stand';
    this.mgr.goSeat(c, false);
    if (!c.path.length) this.arrive(c);
  }
  leaveSession(c, t) {
    const ses = this.session; if (!ses) return;
    ses.members.delete(c);
    if (!ses.members.size) this.endSession(t);
  }
  // işə çağırıldı: harada olursa olsun ən qısa təhlükəsiz yolla (kabindən qapıdan) masaya
  cancel(c) {
    const tr = c.trip; if (!tr || tr.stage === 'back') return;
    const st = tr.steps[Math.max(0, tr.i)];
    st.cancel?.(c);
    c.hold = false;
    // oyun guşəsində oturubsa divanın qabağından, kabindədirsə qapıdan çıxır
    const via = tr.stage === 'act' || tr.i > 0 ? (st.esc || st.exit || []) : [];
    this.home(c, via, c.t);
  }
  // sxem yenidən quruldu / agent getdi: səfəri iz qoymadan sil
  drop(c) {
    if (!c.trip) return;
    if (c.trip.kind === 'lounge') this.leaveSession(c, c.t);
    const st = c.trip.steps?.[Math.max(0, c.trip.i)];
    if (c.trip.stage !== 'back') st?.cancel?.(c);
    this.release(c);
    c.trip = null; c.perch = null; c.cheerT = -1; c.groanT = -1; c.hold = false;
  }
}
