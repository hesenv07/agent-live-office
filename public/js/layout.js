// Office floor plan (metres). Rooms are built AUTOMATICALLY from the department list sent by the server:
// back row: [dept0, Executive, dept1, dept4, dept6…]; front row: [dept2, Lounge, dept3, dept5, …].
// All objects are mutated in place (importing modules see the same reference).

export const ROOM_HW = 5.25, ROOM_HD = 4.5, COL_W = 11.5, ROW_Z = 6.5;
export const WALL_H = 2.7;
export const DEPT = {};
export const ROOMS = {};
export const FLOOR = { minX: -17.6, maxX: 19.6, minZ: -11.8, maxZ: 11.8 };
export const ENTRANCE = { x: 19.2, z: 0 };
export const LOBBY = { x0: 17, x1: 25 };
export const LAYOUT = { cols: 3, sig: '' };
// Non-room places (kitchen, WC): inside/outside door points for plan() + interior points
export const PLACES = {};

const FIXED = {
  boss: { name: 'Executive', short: 'HQ', color: '#FFD36B', floor: '#dccbaa' },
  lounge: { name: 'Meeting room', short: 'LOUNGE', color: '#C9A8FF', floor: '#d3cadb' },
};

// soft floor colour derived from the department colour
function floorTint(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = (c) => Math.round(c * 0.28 + 222 * 0.72);
  return '#' + [mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

const SLOTS_BACK = [0, 2, 3, 4, 5, 6, 7, 8];
export function buildLayout(rooms) {
  const depts = Object.values(rooms).filter((r) => r.key !== 'boss').sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.key.localeCompare(b.key));
  for (const k of Object.keys(ROOMS)) delete ROOMS[k];
  for (const k of Object.keys(DEPT)) delete DEPT[k];
  Object.assign(DEPT, FIXED);
  ROOMS.boss = { col: 1, row: 'back', door: 3.4 }; // door opens into the front room (secretary)
  ROOMS.lounge = { col: 1, row: 'front', door: -3.4 };
  // placement: 0→back0, 1→back2, 2→front0, 3→front2, then pairwise to the right
  depts.forEach((d, i) => {
    let col, row;
    if (i === 0) { col = 0; row = 'back'; } else if (i === 1) { col = 2; row = 'back'; }
    else if (i === 2) { col = 0; row = 'front'; } else if (i === 3) { col = 2; row = 'front'; }
    else { col = 3 + Math.floor((i - 4) / 2); row = (i - 4) % 2 === 0 ? 'back' : 'front'; }
    ROOMS[d.key] = { col, row, door: 0 };
    DEPT[d.key] = { name: d.name, color: d.color, floor: floorTint(d.color), folder: d.folder };
  });
  let maxCol = 2;
  for (const [k, r] of Object.entries(ROOMS)) {
    maxCol = Math.max(maxCol, r.col);
    r.key = k;
    r.cx = (r.col - 1) * COL_W; r.cz = r.row === 'back' ? -ROW_Z : ROW_Z;
    const s = r.row === 'back' ? 1 : -1;
    r.doorSide = s;
    r.inside = { x: r.cx + r.door, z: r.cz + s * (ROOM_HD - 0.7) };
    r.outside = { x: r.cx + r.door, z: -s * 1.1 }; // in the corridor, on the door's own side
  }
  LAYOUT.cols = maxCol + 1;
  FLOOR.minX = -COL_W - ROOM_HW - 0.85;
  const edge = (maxCol - 1) * COL_W + ROOM_HW;
  LOBBY.x0 = edge + 0.7; LOBBY.x1 = edge + 0.7 + PLACE_W + GAME_W;   // reception / lobby + game corner
  FLOOR.maxX = LOBBY.x1;
  ENTRANCE.x = FLOOR.maxX - 0.4; ENTRANCE.z = 0;
  buildPlaces();
  LAYOUT.sig = Object.entries(ROOMS).map(([k, r]) => `${k}@${r.col}${r.row}${DEPT[k].color}${DEPT[k].name}`).join('|');
  return LAYOUT.sig;
}

// Seating: 4×2 = 8 desks per department. The character sits in the chair, facing -z (the monitor).
const STAFF = [-3.75, -1.25, 1.25, 3.75].flatMap((x) => [{ x, z: -2.5 }, { x, z: 1.0 }])
  .sort((a, b) => a.z - b.z || a.x - b.x);

// Executive (boss) room: ONLY the founder (throne desk) + the Chief of Staff. Secretary in the front room.
// Plan (relative to the room centre): door x=+3.4 → front room (x>1.7, z>-0.9+cz) → gap in the glass partition at x=2.45.
export const BOSS_PLAN = { gateX: 2.45, partX: 1.7, partZ: 0.9 /* cz + partZ = partition */, deskX: -1.7, deskZ: -1.4, chiefX: 3.6, chiefZ: -2.7 };

function bossSeats(r) {
  const B = BOSS_PLAN, cx = r.cx, cz = r.cz;
  const gate = [{ x: cx + B.gateX, z: r.inside.z - 0.2 }, { x: cx + B.gateX, z: cz + B.partZ - 0.7 }];
  return [{
    id: 'boss-0', room: 'boss', index: 0, chief: true, wide: false,
    desk: { x: cx + B.chiefX, z: cz + B.chiefZ }, seat: { x: cx + B.chiefX, z: cz + B.chiefZ + 0.8 }, heading: Math.PI,
    approach: [...gate, { x: cx + B.gateX, z: cz + B.chiefZ + 1.7 }, { x: cx + B.chiefX, z: cz + B.chiefZ + 1.7 }],
  }];
}

// Meeting room: the Chief of Staff's temporary helpers (sessions/subagents that land in the boss department)
// sit at the round table with laptops — nobody enters the leadership room.
export const LOUNGE_TABLE = { dx: -0.6, dz: 1.0, r: 1.45, n: 6 };
function loungeSeats(r) {
  const T = LOUNGE_TABLE, c = { x: r.cx + T.dx, z: r.cz + T.dz };
  const door = Math.atan2(r.inside.z - c.z, r.inside.x - c.x);
  const ring = (a, rad = 2.45) => ({ x: c.x + Math.cos(a) * rad, z: c.z + Math.sin(a) * rad });
  return Array.from({ length: T.n }, (_, i) => {
    const a = (i / T.n) * Math.PI * 2 + 0.3;
    // from the door around the table (the short way) to the chair
    let d = ((a - door + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const steps = Math.max(1, Math.ceil(Math.abs(d) / 0.55));
    const arc = Array.from({ length: steps + 1 }, (_, k) => ring(door + (d * k) / steps));
    return {
      id: `lounge-${i}`, room: 'lounge', index: i, chief: false, wide: false, round: true, angle: a,
      desk: { x: c.x + Math.cos(a) * 0.72, z: c.z + Math.sin(a) * 0.72 },
      seat: { x: c.x + Math.cos(a) * (T.r + 0.05), z: c.z + Math.sin(a) * (T.r + 0.05) },
      heading: Math.atan2(-Math.cos(a), -Math.sin(a)),
      approach: [...arc, ring(a, 2.15)],
    };
  });
}
// When rooms are full: standing spots on the east side of the meeting room (no overlap)
export function overflowSpots() {
  const r = ROOMS.lounge; if (!r) return [];
  const out = [];
  for (const dz of [-2.6, -1.4, -0.2, 1.0]) for (const dx of [2.7, 3.9]) out.push({ x: r.cx + dx, z: r.cz + dz });
  return out;
}

export function seatsFor(key) {
  const r = ROOMS[key];
  if (!r) return [];
  if (key === 'lounge') return loungeSeats(r);
  if (key === 'boss') return bossSeats(r);
  return STAFF.map((s, i) => {
    const x = r.cx + s.x, deskZ = r.cz + s.z;
    const chairZ = deskZ + 0.8;
    const gaps = [-4.85, -2.5, 0, 2.5, 4.85];
    const gx = gaps.reduce((best, g) => (Math.abs(g - s.x) < Math.abs(best - s.x) ? g : best), gaps[0]);
    const gapx = r.cx + gx;
    const aisle = chairZ + 0.85;
    return {
      id: `${key}-${i}`, room: key, index: i, chief: false, wide: true,
      desk: { x, z: deskZ }, seat: { x, z: chairZ }, heading: Math.PI,
      approach: [{ x: gapx, z: r.inside.z }, { x: gapx, z: aisle }, { x, z: aisle }],
    };
  });
}

// Founder: big throne desk, facing the door (camera).
export function founderSeat() {
  const r = ROOMS.boss, B = BOSS_PLAN;
  const x = r.cx + B.deskX, deskZ = r.cz + B.deskZ;
  return {
    id: 'founder', room: 'boss', index: 0, throne: true, desk: { x, z: deskZ }, seat: { x, z: deskZ - 1.12 }, heading: 0,
    approach: [{ x: r.cx + B.gateX, z: r.inside.z - 0.2 }, { x: r.cx + B.gateX, z: r.cz + B.partZ - 0.7 }, { x: r.cx + 1.0, z: deskZ - 2.0 }, { x, z: deskZ - 2.0 }],
  };
}
// Secretary: in the front room, next to the CEO office door
export function secretarySeat() {
  const r = ROOMS.boss;
  const x = r.cx + 4.25, deskZ = r.cz + 2.45;
  return { id: 'secretary', room: 'boss', index: 0, desk: { x, z: deskZ }, seat: { x, z: deskZ - 0.78 }, heading: 0, approach: [{ x: r.cx + 3.4, z: r.inside.z }, { x, z: r.inside.z }] };
}

// Kitchen (north of the lobby, behind the logo wall), WC (south of the lobby) and the open game corner (east of the kitchen).
// Kitchen/WC doors are on the west side; the game corner has no walls (its south side opens onto the lobby).
export const PLACE_W = 8.8;     // kitchen / WC width
export const GAME_W = 7.0;      // game corner width
function buildPlaces() {
  for (const k of Object.keys(PLACES)) delete PLACES[k];
  const x0 = LOBBY.x0, x1 = x0 + PLACE_W, kx = x0 + 1.05;
  const north = -ROW_Z - ROOM_HD;              // -11
  PLACES.kitchen = {
    key: 'kitchen', name: 'Kitchen', x0, x1, z0: north, z1: -5.3, doorX: kx,
    outside: { x: kx, z: -0.8 }, inside: { x: kx, z: -6.3 },
    // standing spots in front of the counter (facing north)
    spots: [{ x: x0 + 2.9, z: north + 1.35, heading: Math.PI, what: 'coffee' }, { x: x0 + 4.25, z: north + 1.35, heading: Math.PI, what: 'tea' },
      { x: x0 + 5.6, z: north + 1.35, heading: Math.PI, what: 'tea' }, { x: x0 + 6.9, z: north + 1.35, heading: Math.PI, what: 'coffee' }],
    lane: north + 1.35,
    table: { x: x0 + 4.9, z: -7.75 },
  };
  // WC: stalls along the north wall (doors face south — towards the camera), 2 urinals by the door, sinks on the west wall.
  const zN = 5.3, south = ROW_Z + ROOM_HD;     // 11
  const STALL_D = 1.8, front = zN + STALL_D;   // line of the stall doors
  const edges = [4.2, 5.7, 7.2, PLACE_W - 0.06].map((v) => x0 + v);
  const stalls = edges.slice(1).map((e, i) => {
    const sx = (edges[i] + e) / 2;
    return {
      x: sx, left: edges[i], right: e, front,
      doorX0: sx - 0.36, doorW: 0.72,                // hinge on the west, door opens outward (south)
      out: { x: sx, z: front + 0.65 },               // in front of the door (aisle)
      in: { x: sx, z: front - 0.45 },                // inside the stall, behind the door
      stand: { x: sx, z: zN + 1.05 },                // in front of the toilet (turns around and sits)
      seat: { x: sx, z: zN + 0.6 },                  // sitting point (facing south)
      toilet: { x: sx, z: zN + 0.42 },
    };
  });
  const urinals = [2.55, 3.4].map((v) => ({ x: x0 + v, z: zN + 0.62, wall: zN }));
  const sinks = [8.25, 9.3].map((z) => ({ x: x0 + 1.0, z, basinX: x0 + 0.42 }));
  PLACES.wc = {
    key: 'wc', name: 'WC', x0, x1, z0: zN, z1: south, doorX: kx,
    outside: { x: kx, z: 0.8 }, inside: { x: kx, z: 6.3 },
    lane: front + 0.65, stalls, urinals, sinks, stallD: STALL_D,
  };
  // Game corner (open): TV on the north wall (facing south, towards the camera), sofa in front of it facing north
  const gx0 = x1, gx1 = gx0 + GAME_W, gc = (gx0 + gx1) / 2;
  const sofaZ = -7.05;
  PLACES.gameroom = {
    key: 'gameroom', name: 'Game corner', open: true, x0: gx0, x1: gx1, z0: north, z1: -3.2, cx: gc,
    outside: { x: gc - 1.9, z: -0.9 }, inside: { x: gc - 1.9, z: -3.7 },
    tv: { x: gc, z: north + 0.16, w: 2.5, y: 1.0 },
    sofa: { x: gc, z: sofaZ, w: 2.3 },
    // walks round to the front of the sofa via its west end
    around: [{ x: gc - 1.9, z: sofaZ + 1.1 }, { x: gc - 1.9, z: sofaZ - 0.95 }],
    seats: [-0.66, 0, 0.66].map((dx) => ({ x: gc + dx, z: sofaZ + 0.05, front: { x: gc + dx, z: sofaZ - 0.95 }, heading: Math.PI })),
    watch: [{ x: gc - 0.45, z: sofaZ + 1.35, heading: Math.PI }, { x: gc + 0.55, z: sofaZ + 1.45, heading: Math.PI + 0.12 }],
  };
  PLACES.lobby = { key: 'lobby', name: 'Lobby', x0, x1: LOBBY.x1, outside: { x: x0 + 1.6, z: 0 }, inside: { x: x0 + 1.6, z: 0 } };
}

// Personas. All staff (permanent crew + live agents) are MEN. There are only two women in the office:
// the cleaner and the founder's secretary — they are NPCs, not agents.
export const MALE_MODELS = ['suit-man', 'hoodie-man', 'casual-man', 'punk-man', 'beard-man'];
const TO_MALE = { 'casual-woman': 'casual-man', 'dress-woman': 'suit-man', 'punk-woman': 'punk-man', 'field-woman': 'beard-man' };
export const maleModel = (m, h = 0) => (MALE_MODELS.includes(m) ? m : TO_MALE[m] || MALE_MODELS[h % MALE_MODELS.length]);
export const EPHEMERAL = [
  { title: 'Claude agent', model: 'casual-man', props: [], desk: ['monitor'] },
  { title: 'Claude agent', model: 'suit-man', props: ['glasses'], desk: ['dual'] },
  { title: 'Claude agent', model: 'hoodie-man', props: ['headphones'], desk: ['monitor', 'papers'] },
  { title: 'Claude agent', model: 'beard-man', props: [], desk: ['laptop'] },
  { title: 'Claude agent', model: 'casual-man', props: ['glasses'], desk: ['dual'] },
  { title: 'Claude agent', model: 'punk-man', props: ['headset'], desk: ['monitor', 'papers'] },
  { title: 'Claude agent', model: 'beard-man', props: ['headphones'], desk: ['monitor'] },
];
export const SPECIAL_PERSONAS = {
  founder: { title: 'Founder · CEO', model: 'suit-man', props: [], desk: ['dual'], cloth: { Suit: '#141a2e', Tie: '#c9a032', White: '#f4f1ea' }, skin: 2, hair: 0 },
  chief: { title: 'Chief of staff', model: 'casual-man', props: ['headset'], hand: 'tablet', desk: ['dual', 'tablet'], cloth: { White: '#dfe8f5', LightBlue: '#2c3446' }, skin: 1, hair: 4 },
  // Secretary: elegant foreign woman — dark navy fitted business dress, golden blonde hair, black heels
  secretary: { title: "Founder's secretary", model: 'dress-woman', props: [], desk: ['monitor'], cloth: { LimeGreen: '#1c2338', Brown: '#121212', Gold: '#d8b25a' }, skin: 0, hairColor: '#e2c27e' },
  // Cleaner: turquoise uniform, grey trousers
  cleaner: { title: 'Cleaner', model: 'casual-woman', props: [], cloth: { White: '#2f8f88', Orange: '#3d4452', Grey: '#e6e6e6', Brown: '#2f8f88' }, skin: 1, hairColor: '#2a1b12' },
};
export const PEOPLE_MODELS = ['suit-man', 'hoodie-man', 'casual-man', 'casual-woman', 'dress-woman', 'punk-woman', 'punk-man', 'beard-man', 'field-woman'];
export const DEFAULT_DESKS = [['monitor'], ['dual'], ['laptop', 'papers'], ['monitor', 'papers'], ['dual'], ['monitor'], ['laptop'], ['dual', 'papers']];
export const SKIN = ['#f3cfb3', '#e2b08b', '#c98d63', '#9a6340', '#6b4128'];
export const HAIR = ['#2a1b12', '#4b2e1c', '#7a4a2a', '#c99a5b', '#141414', '#8c3b22', '#8d8d8d', '#3b3027'];

// Business-casual outfits: model → material roles (plus top/bottom/shoes/hair)
export const OUTFIT_ROLES = {
  'suit-man': { top: ['Suit'], shirt: ['White'], shoes: ['Black'], tie: ['Tie'] },
  'hoodie-man': { top: ['Purple'], bottom: ['LightBlue'], shirt: ['White'] },
  'casual-man': { shirt: ['White'], bottom: ['LightBlue'], shoes: ['Red_Dark'], acc: ['LightBrown'] },
  'casual-woman': { shirt: ['White'], bottom: ['Orange'], shoes: ['Grey'], acc: ['Brown'] },
  'dress-woman': { top: ['LimeGreen'], hair: ['Red'], shoes: ['Brown'], acc: ['Gold'] },
  'punk-woman': { hair: ['Pink'], top: ['Black'], bottom: ['Grey'], shoes: ['Brown'] },
  'punk-man': { hair: ['Red'], top: ['Black'], shirt: ['White'], bottom: ['LightBlue'], shoes: ['Red_Dark'] },
  'beard-man': { top: ['Green', 'LightGreen'], bottom: ['Brown2'], shoes: ['Black'], acc: ['Grey', 'Brown', 'Gold'] },
  'field-woman': { top: ['LightGreen', 'Green'], shirt: ['White'], bottom: ['Brown2', 'Brown_02'], shoes: ['Brown'], acc: ['Gold'] },
};
export const OUTFIT = {
  top: ['#1f2a44', '#3a3f47', '#55606e', '#6b4f3a', '#7a2e3a', '#46553a', '#2e4a5c', '#8a7a64', '#24272d'],
  shirt: ['#eef1f4', '#cfdcec', '#f2ede4', '#dfe6dc', '#e8e2ef'],
  bottom: ['#23262c', '#2f3a52', '#4a4a4a', '#5a4a3a', '#1b1b1b', '#3d4654', '#6a6156'],
  shoes: ['#1a1a1a', '#3a2a20', '#2b2b2b', '#4a3526'],
  tie: ['#7a2e3a', '#1f2a44', '#b8862b'],
  acc: ['#2b2b2b', '#4a3526', '#6d6d6d'],
};
