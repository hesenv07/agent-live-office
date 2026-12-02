// Napoleon HQ server konfiqurasiyası. Bütün yollar və şəxsi ayarlar buradan.
// Ayarlar: office.config.json (git-ə düşmür) → yoxdursa default-lar. Nümunə: office.config.example.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = os.homedir();
const here = path.dirname(fileURLToPath(import.meta.url));

export const OFFICE_DIR = path.resolve(here, '..');

const CONFIG_FILE = process.env.OFFICE_CONFIG || path.join(OFFICE_DIR, 'office.config.json');
let user = {};
try { user = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (e) {
  if (e.code !== 'ENOENT') console.warn(`${CONFIG_FILE} oxunmadı:`, e.message);
}

// "~/x" və nisbi yollar (office qovluğuna görə) → mütləq yol
const resolvePath = (p) => (p ? path.resolve(OFFICE_DIR, String(p).replace(/^~(?=$|\/)/, HOME)) : null);

export const CONFIG_PATH = CONFIG_FILE;
export const NAME = user.name || 'Napoleon HQ';
export const TIMEZONE = user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

// Agent şirkətinin qovluğu (departments/, reports/, logs/, bin/schedule.sh). Yoxdursa ofis yalnız session-ları göstərir.
export const COMPANY = resolvePath(process.env.COMPANY_DIR || user.companyDir) || path.resolve(OFFICE_DIR, '..', 'agent-company');
export const PROJECTS = resolvePath(process.env.CLAUDE_PROJECTS_DIR) || path.join(HOME, '.claude', 'projects');
export const HOST = process.env.HOST || user.host || '127.0.0.1'; // default yalnız lokal
export const PORT = Number(process.env.PORT || user.port || 4242);

// Claude Code layihə qovluğu adı = cwd, "/" və "." "-" ilə əvəz olunur.
export const encodeCwd = (p) => p.replace(/[/.]/g, '-');

// Hansı Claude Code session-ları ofisdə görünür:
//   watchAll: true  → bütün session-lar (config yoxdursa default)
//   yoxsa yalnız companyDir (alt qovluqları ilə) + watchCwds (dəqiq) + watchPrefixes (alt qovluqları ilə)
export const WATCH_ALL = user.watchAll ?? !user.companyDir;
export const INCLUDE_CWDS = [COMPANY, ...(user.watchCwds || []).map(resolvePath)];
export const PREFIX_CWDS = [COMPANY, ...(user.watchPrefixes || []).map(resolvePath)];

// Şöbə qovluğu olmayan yolları şöbəyə bağlamaq: [{ "match": "regex", "dept": "games" }]
export const DEPT_RULES = (user.deptRules || []).map((r) => ({ re: new RegExp(r.match, 'i'), dept: r.dept }));

export const ACTIVE_MS = 2 * 60e3;   // aktiv: son 2 dəq
export const IDLE_MS = 30 * 60e3;    // boş: 2–30 dəq
export const WAIT_MS = 25e3;         // tool cavabsız > 25 san → icazə gözləyir (?)
export const LINGER_MS = 10 * 60e3;  // bitmiş agent 10 dəq masada qalır, sonra çıxır

// Rəhbərlik və lounge sabitdir; şöbələr departments/*-dən avtomatik tapılır (departments.js).
export const BOSS = { key: 'boss', name: 'Rəhbərlik', color: '#FFD36B' };
export const PALETTE = ['#35E0FF', '#FFB020', '#B6FF3B', '#FF5B8A', '#9D7BFF', '#3BE3C4', '#FF7A3B', '#5B9BFF'];
export const DEPARTMENTS_DIR = path.join(COMPANY, 'departments');
// launchd cədvəli: bin/schedule.sh status çıxışında bu prefix-li label-lar
export const SCHEDULE_PREFIX = user.scheduleLabelPrefix || 'com.agentcompany';
// İstəyə bağlı oyun layihəsi: KPI-da art sayı + son Playwright nəticəsi
export const GAME_DIR = resolvePath(process.env.GAME_DIR || user.gameDir);
export const ART_DIR = GAME_DIR ? path.join(GAME_DIR, 'public/assets/art') : null;
export const POLL_MS = 2000;   // fs.watch-a əlavə polling

// Brauzerə gedən ayarlar (/js/office-config.js)
export const CLIENT = {
  name: NAME,
  timezone: TIMEZONE,
  lat: Number.isFinite(user.location?.lat) ? user.location.lat : null,
  lon: Number.isFinite(user.location?.lon) ? user.location.lon : null,
  founder: { name: user.founder?.name || 'Founder', title: user.founder?.title || 'Founder · CEO' },
  secretary: { name: user.secretary?.name || 'Sofia' },
  flags: Array.isArray(user.decor?.flags) ? user.decor.flags : ['napoleon'],
  portrait: user.decor?.portrait || null,
};
