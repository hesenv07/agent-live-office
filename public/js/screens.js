// Realistic-looking UIs on the monitors (canvas): code editor, terminal, browser, dashboard.
// While working, picked by tool: Bash → terminal, Web* → browser, others → editor. Dashboard when idle.
import * as THREE from 'three';

const W = 512, H = 640;
const CODE = [
  'import { Scene } from "phaser";', '', 'export class BossWave extends Scene {', '  private hp = 20 * 0.96;', '  private readonly spawn = new Timer(1200);', '',
  '  create() {', '    this.grid = buildGrid(8, 5);', '    this.ui = new Hud(this, { pill: true });', '    this.events.on("merge", this.onMerge, this);', '  }', '',
  '  update(t: number, dt: number) {', '    for (const e of this.enemies) e.step(dt);', '    if (this.hp <= 0) this.win();', '  }', '',
  '  onMerge(a: Turret, b: Turret) {', '    const tier = Math.min(a.tier + 1, 8);', '    return spawnTurret(a.family, tier);', '  }', '}', '',
  'export function scoreBrief(items: Item[]) {', '  return items', '    .filter((i) => i.score >= 7)', '    .sort((a, b) => b.score - a.score)', '    .slice(0, 6);', '}', '',
  'const config = {', '  width: 1280, height: 720,', '  physics: { default: "arcade" },', '};',
];
const TERM = [
  '$ npm test', '', '> scrapyard-siege@1.4.0 test', '> playwright test', '', 'Running 10 tests using 4 workers', '',
  '  ✓ desktop › menu loads (1.2s)', '  ✓ desktop › gameplay wave 1-10 (8.4s)', '  ✓ desktop › merge + circuit bonus (2.1s)', '  ✓ mobile › portrait HUD (1.9s)',
  '  ✓ mobile › cards fan-in (1.1s)', '  ✓ boss 10 › bot clears (12.3s)', '', '  10 passed (31.6s)', '', '$ git status --short', ' M src/game/balance.ts', ' M state/STATE.md',
  '', '$ python3 collector/collect.py', 'fetched 214 items · 38 new · 6 ≥ 7', '', '$ npm run build', 'vite v8.4.0 building for production...', '✓ 412 modules transformed.', 'dist/index.html   1.2 kB', 'dist/assets/index.js  2.31 MB', '✓ built in 3.8s', '$ ',
];

function base(g, dark) {
  g.fillStyle = dark ? '#1b1d23' : '#f5f6f8'; g.fillRect(0, 0, W, H);
}
function chrome(g, dark, title) {
  g.fillStyle = dark ? '#2a2d35' : '#e3e6eb'; g.fillRect(0, 0, W, 26);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(14 + i * 16, 13, 5, 0, Math.PI * 2); g.fill(); });
  g.fillStyle = dark ? '#9aa3b5' : '#5a6270'; g.font = '12px -apple-system, sans-serif'; g.fillText(title, 70, 17);
}

function editor(color) {
  return make((g) => {
    base(g, true);
    g.fillStyle = '#22252c'; g.fillRect(0, 0, 120, H);
    g.font = '11px -apple-system, sans-serif';
    ['src', '  game', '    balance.ts', '    boss.ts', '    fx.ts', '  ui', '    hud.ts', 'state', '  STATE.md', 'package.json'].forEach((t, i) => {
      g.fillStyle = i === 2 ? color : '#8e97a8'; g.fillText(t, 10, 42 + i * 17);
    });
    g.font = '12.5px Menlo, ui-monospace, monospace';
    const kw = /\b(import|export|class|const|private|readonly|return|for|if|new|function|extends|from)\b/;
    for (let i = 0; i < 44; i++) {
      const line = CODE[i % CODE.length]; const y = 40 + i * 14.2;
      g.fillStyle = '#4b5263'; g.fillText(String(i + 1).padStart(3), 126, y);
      let x = 160;
      for (const tok of line.split(/(\s+|[(){}.,;:"])/)) {
        if (!tok) continue;
        g.fillStyle = kw.test(tok) ? '#c792ea' : /^".*"?$/.test(tok) ? '#c3e88d' : /^\d/.test(tok) ? '#f78c6c' : /^[A-Z]/.test(tok) ? '#ffcb6b' : '#d6deeb';
        g.fillText(tok, x, y); x += g.measureText(tok).width;
      }
    }
    g.fillStyle = color; g.fillRect(0, H - 18, W, 18);
    g.fillStyle = '#10131a'; g.font = '11px -apple-system, sans-serif'; g.fillText('main  ✓ 0 problems   TypeScript   UTF-8', 10, H - 5);
  });
}
function terminal(color) {
  return make((g) => {
    g.fillStyle = '#0d0f14'; g.fillRect(0, 0, W, H);
    g.font = '13px Menlo, ui-monospace, monospace';
    for (let i = 0; i < 44; i++) {
      const line = TERM[i % TERM.length]; const y = 20 + i * 14.3;
      g.fillStyle = line.startsWith('$') ? color : line.includes('✓') ? '#5af78e' : line.includes(' M ') ? '#f3f99d' : '#c7ccd6';
      g.fillText(line, 12, y);
    }
  });
}
function browser(color) {
  return make((g) => {
    base(g, false); chrome(g, false, 'poki.com · CrazyGames · news');
    g.fillStyle = '#fff'; g.fillRect(80, 32, 360, 18); g.fillStyle = '#8a93a3'; g.font = '11px -apple-system'; g.fillText('https://news.ycombinator.com/item?id=4211', 88, 45);
    g.fillStyle = '#1d2433'; g.font = '700 22px -apple-system'; g.fillText('AI agents ship games', 24, 92);
    const grd = g.createLinearGradient(24, 110, 488, 260); grd.addColorStop(0, color); grd.addColorStop(1, '#2b3a6b'); g.fillStyle = grd; g.fillRect(24, 108, 464, 150);
    g.fillStyle = '#c9ced8';
    for (let i = 0; i < 22; i++) g.fillRect(24, 280 + i * 15, 200 + ((i * 97) % 260), 7);
  });
}
function dashboard(color) {
  return make((g) => {
    base(g, false); chrome(g, false, 'Napoleon · Dashboard');
    g.fillStyle = '#1d2433'; g.font = '700 16px -apple-system'; g.fillText('This week', 20, 52);
    [['Players', '12.4K'], ['Revenue', '$842'], ['Videos', '7']].forEach(([t, v], i) => {
      g.fillStyle = '#fff'; g.fillRect(20 + i * 162, 64, 150, 64);
      g.fillStyle = '#7a8394'; g.font = '11px -apple-system'; g.fillText(t, 30 + i * 162, 82);
      g.fillStyle = '#1d2433'; g.font = '700 22px -apple-system'; g.fillText(v, 30 + i * 162, 112);
    });
    g.fillStyle = '#fff'; g.fillRect(20, 140, 472, 200);
    g.strokeStyle = color; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i < 12; i++) { const x = 36 + i * 40, y = 310 - Math.sin(i * 0.7) * 40 - i * 9; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#cfd6e2' : color; g.fillRect(36 + i * 56, 560 - (40 + (i * 37) % 120), 30, 40 + (i * 37) % 120); }
    g.fillStyle = '#c9ced8'; for (let i = 0; i < 6; i++) g.fillRect(20, 360 + i * 14, 180 + ((i * 53) % 200), 7);
  });
}

function make(draw) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 0.5);
  return t;
}

const cache = {};
export function screenTex(kind, color) {
  const k = kind + color;
  if (!cache[k]) cache[k] = ({ editor, terminal, browser, dashboard }[kind] || editor)(color);
  return cache[k];
}
export function allScrolling() { return Object.entries(cache).filter(([k]) => k.startsWith('editor') || k.startsWith('terminal')).map(([, t]) => t); }
export function kindFor(agent) {
  const n = agent?.tool?.name || '';
  if (n === 'Bash') return 'terminal';
  if (/^Web/.test(n)) return 'browser';
  return 'editor';
}
