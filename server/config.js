// Napoleon HQ server configuration. All paths and personal settings live here.
// Settings: office.config.json (git-ignored) → defaults if missing. Example: office.config.example.json.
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
  if (e.code !== 'ENOENT') console.warn(`could not read ${CONFIG_FILE}:`, e.message);
}

// "~/x" and relative paths (relative to the office folder) → absolute path
const resolvePath = (p) => (p ? path.resolve(OFFICE_DIR, String(p).replace(/^~(?=$|\/)/, HOME)) : null);

export const CONFIG_PATH = CONFIG_FILE;
export const NAME = user.name || 'Napoleon HQ';
export const TIMEZONE = user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

// Agent company folder (departments/, reports/, logs/, bin/schedule.sh). Without it the office shows sessions only.
export const COMPANY = resolvePath(process.env.COMPANY_DIR || user.companyDir) || path.resolve(OFFICE_DIR, '..', 'agent-company');
export const PROJECTS = resolvePath(process.env.CLAUDE_PROJECTS_DIR) || path.join(HOME, '.claude', 'projects');
export const HOST = process.env.HOST || user.host || '127.0.0.1'; // local-only by default
export const PORT = Number(process.env.PORT || user.port || 4242);

// Claude Code project folder name = cwd with "/" and "." replaced by "-".
export const encodeCwd = (p) => p.replace(/[/.]/g, '-');

// Which Claude Code sessions appear in the office:
//   watchAll: true  → all sessions (default when there is no config)
//   otherwise only companyDir (with subfolders) + watchCwds (exact) + watchPrefixes (with subfolders)
export const WATCH_ALL = user.watchAll ?? !user.companyDir;
export const INCLUDE_CWDS = [COMPANY, ...(user.watchCwds || []).map(resolvePath)];
export const PREFIX_CWDS = [COMPANY, ...(user.watchPrefixes || []).map(resolvePath)];

// Map paths outside department folders to a department: [{ "match": "regex", "dept": "games" }]
export const DEPT_RULES = (user.deptRules || []).map((r) => ({ re: new RegExp(r.match, 'i'), dept: r.dept }));

export const ACTIVE_MS = 2 * 60e3;   // active: last 2 min
export const IDLE_MS = 30 * 60e3;    // idle: 2–30 min
export const WAIT_MS = 25e3;         // tool unanswered > 25 s → waiting for permission (?)
export const LINGER_MS = 10 * 60e3;  // a finished agent stays at the desk 10 min, then leaves

// Executive and lounge are fixed; departments are discovered from departments/* (departments.js).
export const BOSS = { key: 'boss', name: 'Executive', color: '#FFD36B' };
export const PALETTE = ['#35E0FF', '#FFB020', '#B6FF3B', '#FF5B8A', '#9D7BFF', '#3BE3C4', '#FF7A3B', '#5B9BFF'];
export const DEPARTMENTS_DIR = path.join(COMPANY, 'departments');
// launchd schedule: labels with this prefix in the `bin/schedule.sh status` output
export const SCHEDULE_PREFIX = user.scheduleLabelPrefix || 'com.agentcompany';
// Optional game project: art count + last Playwright result in the KPIs
export const GAME_DIR = resolvePath(process.env.GAME_DIR || user.gameDir);
export const ART_DIR = GAME_DIR ? path.join(GAME_DIR, 'public/assets/art') : null;
export const POLL_MS = 2000;   // polling on top of fs.watch

// Settings sent to the browser (/js/office-config.js)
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
