// Oyun guşəsindəki TV: sadə futbol video oyunu (yaşıl meydança, 5×5 nöqtə-oyunçu, top, küncdə hesab).
// Simulyasiya three.js-dən asılı deyil (node-da test olunur); çəkiliş kiçik canvas-a, ~10 fps (TV_FPS).
// Oyun yalnız oyun guşəsində sessiya olanda gedir; boşda "PRESS START" menyusu (1 fps).

export const TV_FPS = 10;            // oyun gedəndə kadr tezliyi (CanvasTexture yenilənməsi)
export const TV_IDLE_FPS = 1;        // boşda menyu
const W = 320, H = 180;
const F = { x0: 14, x1: W - 14, y0: 26, y1: H - 10 };   // meydança
const CY = (F.y0 + F.y1) / 2, MOUTH = 17;               // qapı ağzının yarısı

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; }

// formasiya (0..1, öz yarısında): GK + 4
const FORM = [[0.03, 0.5], [0.22, 0.28], [0.22, 0.72], [0.42, 0.38], [0.45, 0.66]];

export class FootballSim {
  constructor(seed = 7) { this.r = rng(seed); this.reset(); }
  reset() {
    this.score = [0, 0]; this.clock = 0; this.banner = 0; this.lastGoal = -1; this.kickoffT = 0;
    this.p = [];
    for (let team = 0; team < 2; team++) for (let i = 0; i < 5; i++) this.p.push({ team, gk: i === 0, x: 0, y: 0, hx: 0, hy: 0, cd: 0 });
    this.kickoff(this.r() < 0.5 ? 0 : 1);
  }
  home(pl, i) {
    const [fx, fy] = FORM[i % 5];
    const w = F.x1 - F.x0;
    pl.hx = pl.team === 0 ? F.x0 + fx * w : F.x1 - fx * w;
    pl.hy = F.y0 + fy * (F.y1 - F.y0);
  }
  kickoff(team) {
    this.p.forEach((pl, i) => { this.home(pl, i); pl.x = pl.hx; pl.y = pl.hy; pl.cd = 0; });
    this.ball = { x: (F.x0 + F.x1) / 2, y: CY, vx: (team === 0 ? 1 : -1) * 22, vy: (this.r() - 0.5) * 20 };
    this.kickoffT = 1.2;
  }
  // dt sabit 0.1 san addımlarla çağırılır. Qol olanda komandanın nömrəsini qaytarır (0 = qırmızı, 1 = göy), yoxsa -1.
  step(dt = 0.1) {
    const b = this.ball, r = this.r;
    this.clock += dt;
    if (this.banner > 0) { this.banner -= dt; if (this.banner <= 0) this.kickoff(this.lastGoal === 0 ? 1 : 0); return -1; }
    if (this.kickoffT > 0) this.kickoffT -= dt;
    // hər komandadan topa ən yaxın sahə oyunçusu topa qaçır; digərləri formasiyada topa doğru sürüşür
    const order = r() < 0.5 ? [0, 1] : [1, 0];
    for (const team of order) {
      let best = null, bd = 1e9;
      for (const pl of this.p) if (pl.team === team && !pl.gk) { const d = Math.hypot(pl.x - b.x, pl.y - b.y); if (d < bd) { bd = d; best = pl; } }
      for (let i = 0; i < 5; i++) {
        const pl = this.p[team * 5 + i];
        let tx, ty, sp;
        if (pl.gk) { tx = pl.hx; ty = Math.max(CY - MOUTH, Math.min(CY + MOUTH, b.y)); sp = 30; }
        else if (pl === best) { tx = b.x; ty = b.y; sp = 34; }
        else { tx = pl.hx + (b.x - (F.x0 + F.x1) / 2) * 0.55; ty = pl.hy + (b.y - CY) * 0.3; sp = 20; }
        const dx = tx - pl.x, dy = ty - pl.y, d = Math.hypot(dx, dy);
        if (d > 0.5) { const s = Math.min(d, sp * dt); pl.x += (dx / d) * s; pl.y += (dy / d) * s; }
        pl.cd = Math.max(0, pl.cd - dt);
        // vuruş
        if (Math.hypot(pl.x - b.x, pl.y - b.y) < 4.5 && pl.cd <= 0 && this.kickoffT <= 0) {
          const goalX = team === 0 ? F.x1 : F.x0, dirX = team === 0 ? 1 : -1;
          const dg = Math.abs(goalX - pl.x);
          let ax, ay, v;
          if (pl.gk) { ax = dirX * 1; ay = (r() - 0.5) * 1.2; v = 95; }
          else if (dg < 80 && r() < 0.5) { ax = goalX - pl.x; ay = CY + (r() - 0.5) * MOUTH * 3.4 - pl.y; v = 120 + r() * 40; } // zərbə
          else { ax = dirX * (0.6 + r() * 0.6); ay = (r() - 0.5) * 1.4; v = 55 + r() * 35; }              // ötürmə / dribl
          const n = Math.hypot(ax, ay) || 1;
          b.vx = (ax / n) * v; b.vy = (ay / n) * v; pl.cd = 0.6;
        }
      }
    }
    // top
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.vx *= 0.93; b.vy *= 0.93;
    if (b.y < F.y0 + 2) { b.y = F.y0 + 2; b.vy = Math.abs(b.vy); }
    if (b.y > F.y1 - 2) { b.y = F.y1 - 2; b.vy = -Math.abs(b.vy); }
    const inMouth = Math.abs(b.y - CY) < MOUTH;
    // qapıçı xilası
    for (const pl of this.p) if (pl.gk && Math.hypot(pl.x - b.x, pl.y - b.y) < 7 && r() < 0.8) { b.vx = (pl.team === 0 ? 1 : -1) * Math.abs(b.vx) * 0.8 + (pl.team === 0 ? 30 : -30); b.vy += (r() - 0.5) * 40; }
    if (b.x < F.x0 || b.x > F.x1) {
      if (inMouth) { const team = b.x > F.x1 ? 0 : 1; this.score[team]++; this.lastGoal = team; this.banner = 2.4; return team; }
      b.x = Math.max(F.x0 + 3, Math.min(F.x1 - 3, b.x)); b.vx = -b.vx * 0.4; // qapı zərbəsi kimi geri
    }
    return -1;
  }
}

// TV: canvas + sim. three.js teksturu kənardan (rooms.js) bu canvas-dan yaradılır.
export class FootballTV {
  constructor(seed = 7) {
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H;
    this.g = this.canvas.getContext('2d');
    this.sim = new FootballSim(seed);
    this.on = false; this.acc = 0; this.frame = 0; this.dirty = true; this.onGoal = null;
    this.draw();
  }
  start() { this.sim.reset(); this.on = true; this.acc = 0; this.dirty = true; }
  stop() { this.on = false; this.dirty = true; }
  get score() { return this.sim.score; }
  // test / demo: dərhal qol (skrinşot skriptləri üçün)
  forceGoal(team) { const s = this.sim; if (!this.on) return; s.score[team]++; s.lastGoal = team; s.banner = 2.4; this.dirty = true; this.onGoal?.(team); }
  // kadr başına çağırılır; teksturu yalnız TV_FPS tezliyində yeniləmək lazımdırsa true qaytarır
  update(dt) {
    this.acc += dt;
    const step = 1 / (this.on ? TV_FPS : TV_IDLE_FPS);
    if (this.acc < step && !this.dirty) return false;
    this.acc = Math.min(this.acc - step, step); if (this.acc < 0) this.acc = 0;
    this.dirty = false; this.frame++;
    if (this.on) { const g = this.sim.step(0.1); if (g >= 0) this.onGoal?.(g); }
    this.draw();
    return true;
  }
  draw() {
    const g = this.g, s = this.sim;
    if (!this.on) { // menyu
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0d2a4a'); gr.addColorStop(1, '#06121f'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1e7a3a'; g.fillRect(40, 96, W - 80, 52); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.strokeRect(40, 96, W - 80, 52); g.beginPath(); g.moveTo(W / 2, 96); g.lineTo(W / 2, 148); g.stroke();
      g.fillStyle = '#ffd36b'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('NAPOLEON CUP 27', W / 2, 52);
      g.fillStyle = '#9fc4ff'; g.font = '12px sans-serif'; g.fillText('FOOTBALL', W / 2, 72);
      if (this.frame % 2) { g.fillStyle = '#ffffff'; g.font = 'bold 14px sans-serif'; g.fillText('PRESS START', W / 2, 168); }
      return;
    }
    // meydança: zolaqlı yaşıl
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#2f8f3e' : '#36a046'; g.fillRect(F.x0 + ((F.x1 - F.x0) / 10) * i, F.y0, (F.x1 - F.x0) / 10 + 1, F.y1 - F.y0); }
    g.fillStyle = '#0b1a10'; g.fillRect(0, 0, W, F.y0); g.fillRect(0, F.y1, W, H - F.y1); g.fillRect(0, F.y0, F.x0, F.y1 - F.y0); g.fillRect(F.x1, F.y0, W - F.x1, F.y1 - F.y0);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.2;
    g.strokeRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
    g.beginPath(); g.moveTo(W / 2, F.y0); g.lineTo(W / 2, F.y1); g.stroke();
    g.beginPath(); g.arc(W / 2, CY, 18, 0, Math.PI * 2); g.stroke();
    g.strokeRect(F.x0, CY - 36, 34, 72); g.strokeRect(F.x1 - 34, CY - 36, 34, 72);
    g.fillStyle = '#f4f4f4'; g.fillRect(F.x0 - 5, CY - MOUTH, 5, MOUTH * 2); g.fillRect(F.x1, CY - MOUTH, 5, MOUTH * 2);
    // oyunçular
    for (const pl of s.p) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(pl.x + 1, pl.y + 3, 4, 2, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = pl.gk ? (pl.team ? '#ffe14d' : '#c6ff4d') : pl.team ? '#2f7bff' : '#ff3b3b';
      g.beginPath(); g.arc(pl.x, pl.y, 4.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(s.ball.x + 1, s.ball.y + 2, 2.6, 1.4, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(s.ball.x, s.ball.y, 2.6, 0, Math.PI * 2); g.fill();
    // hesab (sol yuxarı künc) + saat
    g.fillStyle = 'rgba(8,12,20,0.88)'; g.fillRect(6, 4, 124, 18);
    g.fillStyle = '#ff3b3b'; g.fillRect(8, 6, 6, 14); g.fillStyle = '#2f7bff'; g.fillRect(122, 6, 6, 14);
    g.font = 'bold 12px sans-serif'; g.textAlign = 'left'; g.fillStyle = '#fff';
    g.fillText(`NAP  ${s.score[0]} - ${s.score[1]}  AZE`, 18, 17);
    const m = Math.floor(s.clock / 6) % 90; // 1 oyun dəqiqəsi ≈ 6 san
    g.fillStyle = 'rgba(8,12,20,0.88)'; g.fillRect(W - 44, 4, 38, 18); g.fillStyle = '#b6ff3b'; g.textAlign = 'center'; g.fillText(`${String(m).padStart(2, '0')}'`, W - 25, 17);
    if (s.banner > 0) {
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, CY - 22, W, 44);
      g.font = 'bold 34px sans-serif'; g.fillStyle = s.lastGoal ? '#7fb2ff' : '#ff6b6b'; g.fillText('GOAL!', W / 2, CY + 12);
    }
  }
}
