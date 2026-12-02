// Napoleon HQ server: 127.0.0.1:4242. Statik fayllar + /api/state + /api/events (SSE).
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { HOST, PORT, OFFICE_DIR, COMPANY, PROJECTS, POLL_MS, NAME, TIMEZONE, CLIENT, CONFIG_PATH } from './config.js';
import { SessionTracker, setDeptKeys } from './sessions.js';
import { discoverDepartments } from './departments.js';
import { Company } from './company.js';

const PUBLIC = path.join(OFFICE_DIR, 'public');
const THREE = path.join(OFFICE_DIR, 'node_modules', 'three');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };

const sessions = new SessionTracker();
const company = new Company();
let state = null;
let version = 0;
const clients = new Set();
const todaySeen = new Set();

function buildFounder(founderLast, now) {
  const since = founderLast ? now - founderLast : Infinity;
  const h = Number(new Date().toLocaleString('en-GB', { timeZone: TIMEZONE, hour: '2-digit', hour12: false }));
  const status = since < 10 * 60e3 ? 'working' : (h >= 1 && h < 7 && since > 90 * 60e3) ? 'sleeping' : 'idle';
  return {
    id: 'founder', kind: 'human', role: 'founder', name: CLIENT.founder.name, dept: 'boss', status, model: 'insan (CEO)',
    activity: founderLast ? `Son mesaj: ${new Date(founderLast).toTimeString().slice(0, 5)}` : 'Bu gün mesaj yoxdur',
    lastAt: founderLast || null, tool: null,
  };
}

async function recompute() {
  const now = Date.now();
  setDeptKeys((await discoverDepartments()).map((d) => d.key));
  await sessions.update();
  const comp = await company.snapshot();
  const { agents, founderLast } = sessions.agents(now);

  // -p (runner) session-ları runner personajına birləşir
  const roster = comp.roster.map((r) => ({ ...r }));
  const list = [];
  const alias = new Map(); // session id → göstərilən personaj id (feed üçün)
  for (const a of agents) {
    if (a.kind === 'runner-session') {
      const r = roster.find((x) => x.kind === 'runner' && ((x.runnerPrompt && a.promptKey && a.promptKey.startsWith(x.runnerPrompt)) || (x.status === 'working' && x.lockDept)));
      if (r) {
        alias.set(a.id, r.id);
        if (a.status === 'working' || a.status === 'waiting') r.status = a.status;
        if (a.status === 'working' || r.status === 'working') Object.assign(r, { tool: a.tool, text: a.text, turns: a.turns, tokensIn: a.tokensIn, tokensOut: a.tokensOut, startedAt: a.startedAt, lastAt: a.lastAt, model: a.model || r.model, approx: a.approx });
      }
      continue;
    }
    if (a.status === 'gone') continue;
    list.push(a);
  }
  if (!list.some((a) => a.role === 'chief')) list.unshift({ id: 'chief', kind: 'session', role: 'chief', name: 'Baş agent', dept: 'boss', status: 'idle', activity: 'Bu gün session yoxdur' });
  const all = [buildFounder(founderLast, now), ...roster, ...list];
  for (const a of list) todaySeen.add(a.id);
  for (const r of roster) if (r.kind === 'runner' && r.status !== 'sleeping') todaySeen.add(r.id);

  // Canlı lent: son 50 hadisə, agent adı/otağı ilə
  const byId = new Map(all.map((a) => [a.id, a]));
  const feed = [];
  const evs = [...sessions.feed].sort((x, y) => y.t - x.t);
  for (const e of evs) {
    if (feed.length >= 50) break;
    const a = byId.get(alias.get(e.aid) || e.aid);
    if (!a) continue;
    const p = e.parent ? byId.get(e.parent) : null;
    feed.push({ t: e.t, aid: a.id, name: a.name, dept: a.dept, type: e.type, tool: e.tool || null, text: e.text || null, parent: p ? p.id : null, parentName: p ? p.name : null });
  }

  const working = all.filter((a) => a.kind !== 'human' && (a.status === 'working' || a.status === 'waiting'));
  const perRoom = {};
  for (const a of working) perRoom[a.dept] = (perRoom[a.dept] || 0) + 1;
  const next = {
    company: NAME,
    stop: comp.stop,
    rooms: comp.rooms,
    agents: all,
    feed,
    schedule: { checkedAt: company.schedule.checkedAt, raw: company.schedule.raw },
    kpi: { ...comp.kpi, activeNow: working.length, perRoom, agentsToday: todaySeen.size, waiting: all.filter((a) => a.status === 'waiting').length },
  };
  const sig = JSON.stringify(next);
  if (!state || sig !== state.sig) {
    version++;
    state = { sig, data: { ...next, version, generatedAt: now } };
    broadcast();
  }
}

function broadcast() {
  const msg = `event: state\ndata: ${JSON.stringify(state.data)}\n\n`;
  for (const res of clients) res.write(msg);
}

let timer = null; let running = false; let pending = false;
function schedule(delay = 1000) { // debounce ~1 san
  if (timer) return;
  timer = setTimeout(async () => {
    timer = null;
    if (running) { pending = true; return; }
    running = true;
    try { await recompute(); } catch (e) { console.error('recompute xətası:', e.message); }
    running = false;
    if (pending) { pending = false; schedule(200); }
  }, delay);
}

// Watcher-lər (macOS FSEvents recursive)
function watch(dir, filter) {
  if (!fs.existsSync(dir)) return; // companyDir olmaya bilər
  try {
    fs.watch(dir, { recursive: true, persistent: true }, (_ev, f) => { if (!filter || (f && filter(String(f)))) schedule(); });
  } catch (e) { console.warn('watch alınmadı:', dir, e.message); }
}
watch(PROJECTS, (f) => f.endsWith('.jsonl'));
watch(path.join(COMPANY, 'departments'), (f) => (/state\/|\.md$|office\.json$|\.png$|test-results/.test(f) || !f.includes('/')) && !f.includes('node_modules'));
watch(path.join(COMPANY, 'reports'));
watch(path.join(COMPANY, 'logs'), (f) => f.endsWith('runs.log') || f.startsWith('collect-'));
setInterval(() => schedule(0), POLL_MS);                    // polling fallback + vaxta bağlı keçidlər
setInterval(() => company.refreshSchedule().then(() => schedule()), 60e3);

// HTTP
async function serveFile(res, file) {
  try {
    const st = await fsp.stat(file);
    if (!st.isFile()) throw new Error('not file');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': file.startsWith(THREE) || file.endsWith('.glb') ? 'public, max-age=86400' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end('404'); }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}`);
  const p = decodeURIComponent(url.pathname);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (p === '/api/state') {
    if (!state) await recompute();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(state.data));
  }
  if (p === '/api/health') {
    const m = process.memoryUsage();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ rssMB: +(m.rss / 1048576).toFixed(1), heapMB: +(m.heapUsed / 1048576).toFixed(1), files: sessions.files.size, bytesRead: sessions.bytesRead, clients: clients.size, version, uptimeS: Math.round(process.uptime()), cpu: process.cpuUsage() }));
  }
  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('retry: 2000\n\n');
    clients.add(res);
    if (state) res.write(`event: state\ndata: ${JSON.stringify(state.data)}\n\n`);
    const ping = setInterval(() => res.write(': ping\n\n'), 20e3);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }
  if (p === '/js/office-config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(`export const OFFICE = ${JSON.stringify(CLIENT)};\n`);
  }
  if (p.startsWith('/vendor/three/')) {
    const f = path.normalize(path.join(THREE, p.slice('/vendor/three/'.length)));
    if (!f.startsWith(THREE + path.sep) || !/\.(js|json)$/.test(f)) { res.writeHead(403); return res.end(); }
    return serveFile(res, f);
  }
  const f = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : p));
  if (!f.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  return serveFile(res, f);
});

await company.refreshSchedule();
await recompute();
server.listen(PORT, HOST, () => {
  console.log(`${NAME} → http://${HOST}:${PORT}  (agent: ${state.data.agents.length}, aktiv: ${state.data.kpi.activeNow})`);
  console.log(`  config: ${fs.existsSync(CONFIG_PATH) ? CONFIG_PATH : 'yoxdur (default-lar)'} · company: ${fs.existsSync(COMPANY) ? COMPANY : 'yoxdur (yalnız session-lar)'}`);
});
