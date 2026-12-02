# Napoleon HQ — Agent Live Office

A live 3D office for your [Claude Code](https://claude.com/claude-code) agents. Every Claude Code session and subagent becomes a person in the office: they type at a desk while working (the current tool floats above their head), wander to the lounge or kitchen when idle, show `?` when waiting for permission and `zzz` at night. A live feed lists every tool call as it happens.

![Napoleon HQ](docs/screenshot.png)

- **Zero tokens.** The office never calls Claude or any LLM. It only reads local files: Claude Code transcripts (`~/.claude/projects/**/*.jsonl`) and, optionally, your agent company's folder.
- **Read-only and local.** The server binds to `127.0.0.1`, never writes to `~/.claude`, and only sends short summaries to the browser (tool name, ≤80-char description, file name). Strings that look like tokens or keys are masked.
- **No build step.** Plain ES modules + three.js, served by a tiny Node server.

> The in-app UI text is in Azerbaijani.

## Quick start

Requires **Node 22+**.

```bash
git clone https://github.com/hesenv07/agent-live-office.git
cd agent-live-office
npm install
npm start            # → http://127.0.0.1:4242
```

With no config, the office shows **all** your Claude Code sessions in the executive suite. That's it — open the page and start a Claude Code session anywhere.

### Run it in the background on macOS

```bash
./install.sh           # LaunchAgent: starts at login, restarts if it crashes
./install.sh status
./install.sh remove
```

Logs go to `logs/launchd-office.log`. On Linux, run `npm start` under systemd, pm2 or similar.

> **macOS privacy:** background processes can't read `~/Desktop`, `~/Documents` or `~/Downloads` without Full Disk Access. Keep the office and your agent company folder outside those folders (e.g. `~/Company/...`).

## Configuration

Copy the example and edit it. `office.config.json` is git-ignored, so your personal settings never get committed.

```bash
cp office.config.example.json office.config.json
```

| Key | Default | What it does |
|---|---|---|
| `name` | `"Napoleon HQ"` | Title in the header, tab and wallboard |
| `companyDir` | `../agent-company` | Your agent company folder (see below). Relative paths are resolved from the office folder; `~` works |
| `watchAll` | `true` without `companyDir`, else `false` | Show every Claude Code session, not just the ones below |
| `watchCwds` | `[]` | Extra session working directories to show (exact match) |
| `watchPrefixes` | `[]` | Extra working directories to show, including subfolders |
| `deptRules` | `[]` | Map paths/prompts to a department: `[{ "match": "regex", "dept": "games" }]` |
| `timezone` | system timezone | Drives day/night lighting and the founder's sleep hours |
| `location` | from timezone | `{ "lat", "lon" }` for more accurate sunrise/sunset |
| `founder` | `{ "name": "Founder", "title": "Founder · CEO" }` | You, sitting on the throne. Active when you type in a Claude Code session |
| `secretary` | `{ "name": "Sofia" }` | The NPC at the front desk |
| `gameDir` | `null` | Optional project for KPIs: counts PNGs in `public/assets/art`, reads the last Playwright result |
| `decor.flags` | `["napoleon"]` | Up to two flags behind the throne: `"napoleon"`, `"az"` |
| `decor.portrait` | `null` | Portrait above the throne, e.g. `"/img/local/me.jpg"` (put files in `public/img/local/`, which is git-ignored) |
| `host` / `port` | `127.0.0.1` / `4242` | Also via `HOST` / `PORT` env vars |
| `scheduleLabelPrefix` | `"com.agentcompany"` | launchd labels to treat as scheduled agent runs |

Environment overrides: `OFFICE_CONFIG` (config path), `COMPANY_DIR`, `GAME_DIR`, `CLAUDE_PROJECTS_DIR`, `HOST`, `PORT`.

## Agent company folder (optional)

Point `companyDir` at a folder with this layout and the office grows a room per department, with permanent staff and scheduled runners. Everything is optional; missing files are skipped.

```
my-agent-company/
├── departments/
│   └── <dept>/                 # one folder = one room (folders starting with _ are ignored)
│       ├── office.json         # room name, color, staff, schedule
│       └── state/
│           ├── STATE.md        # "**Missiya:** …" line + current-work section shown in the room panel
│           └── INBOX.md        # list items are counted as inbox
├── reports/*.md                # newest report shown on the wallboard / room panels
├── logs/runs.log               # "YYYY-MM-DD HH:MM <job> exit=0 error=False turns=12"
├── bin/schedule.sh             # `status` prints `launchctl list` lines for scheduled runs
└── STOP                        # if present, the office shows a stop banner
```

Sessions whose working directory (or touched files) is under `departments/<dept>/` sit in that room. Add a department folder and its room appears within ~2 seconds.

`departments/<dept>/office.json`:

```json
{
  "name": "Marketing", "color": "#9D7BFF", "order": 5,
  "roster": [
    { "id": "smm", "name": "Nihad", "role": "SMM", "persona": "punk-man",
      "props": ["headphones"], "desk": ["laptop"], "model": "sonnet",
      "schedule": { "time": "06:45", "label": "com.agentcompany.marketing", "lock": "/tmp/company-marketing.lock", "match": "marketing/task", "prompt": "/marketing" } }
  ]
}
```

- `persona`: `suit-man`, `hoodie-man`, `casual-man`, `punk-man`, `beard-man`
- `props`: `glasses`, `headset`, `headphones`
- `desk`: `monitor`, `dual`, `wide`, `laptop`, `papers`, `drawpad`, `controller`, `mic`, `tablet`
- `schedule` (optional) turns a staff member into a scheduled runner that sleeps until its run time and wakes up while the job runs.

## Controls

Drag to pan, right-drag or two fingers to rotate, wheel or pinch to zoom. WASD / arrows, Q/E, +/−, R to reset, 1–9 to jump to rooms, Esc. Double-click a person or room to fly there; click a person to say hi. `?hour=13` forces daytime.

## API

- `GET /api/state` — full office state as JSON
- `GET /api/events` — Server-Sent Events, pushed on change (~1 s debounce)
- `GET /api/health` — memory, files tracked, bytes read

## Project layout

`server/` (config, sessions, company, departments, redact) · `public/js/` (scene, rooms, characters, trips, layout, ui, wallboard, …) · `public/models/` (CC0 3D models, see [LICENSES.md](public/models/LICENSES.md)) · `scripts/` (Playwright screenshots and checks; `npm install` with dev deps first) · [docs/NOTES.az.md](docs/NOTES.az.md) (design notes, Azerbaijani).

## License

Code: [MIT](LICENSE). 3D models and HDRIs: CC0, see [public/models/LICENSES.md](public/models/LICENSES.md).
