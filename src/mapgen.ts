/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                                mapgen.ts   */
/*                                                                            */
/*   Generateur procedural de niveaux : salles, couloirs, portes, escaliers,  */
/*   secrets et placement des entites.                                        */
/*                                                                            */
/*   Module pur — ni DOM ni Three.js — donc executable et testable hors du    */
/*   navigateur (npx vite-node).                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

// Seul import du module, et sans dependance graphique : la convention d'angle
// doit rester ecrite a un seul endroit, sans quoi le cap de depart du joueur
// pourrait deriver de celui du reste du jeu.
import { angleTo } from './core/angles';
import { createRng } from './core/rng';

/* ---------- Interfaces ---------- */
export interface Room {
  x: number; y: number; w: number; h: number;
  cx: number; cy: number;
  type: string | null;
  connections: number[];
  lockedArena?: boolean;
  _arenaCleared?: boolean;
  _graphDist?: number;
  _maxGraphDist?: number;
}

export interface MapEntity {
  type: string;
  x: number; y: number;
  subtype?: number;
  weaponId?: number;
}

export interface FloorData {
  width: number; height: number;
  grid: number[];
  playerStart: { x: number; y: number; angle: number };
  entities: MapEntity[];
  rooms: Room[];
  stairUp: { x: number; y: number } | null;
  stairDown: { x: number; y: number } | null;
}

export interface GeneratedMap {
  numFloors: number;
  currentFloor: number;
  floors: FloorData[];
  _levelIdx?: number;
}

interface InternalFloor {
  width: number; height: number;
  grid: number[];
  playerStart: { x: number; y: number; angle: number };
  entities: MapEntity[];
  rooms: Room[];
  spawnIdx: number;
}

/* ---------- Source d'aleatoire ---------- */

/**
 * Toute la generation passe par cette fonction plutot que par Math.random.
 * Fixer une graine rend une carte reproductible a l'identique : indispensable
 * pour rejouer un bug de generation, et pour ecrire des tests stables.
 */
let rng: () => number = Math.random;

/**
 * Fixe la graine du generateur, ou revient a l'aleatoire du systeme avec
 * `null`. Le generateur lui-meme vit dans core/rng.ts, partage avec
 * l'habillage des etages ; la suite tiree ici lui reste propre.
 */
export function setMapSeed(seed: number | null): void {
  rng = seed === null ? Math.random : createRng(seed);
}

/* ---------- Helpers ---------- */
function randomInt(lo: number, hi: number): number {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function idx(x: number, y: number, w: number): number { return y * w + x; }

function dist(a: Room, b: Room): number {
  return Math.sqrt((a.cx - b.cx) ** 2 + (a.cy - b.cy) ** 2);
}

function inBounds(x: number, y: number, w: number, h: number): boolean {
  return x >= 0 && x < w && y >= 0 && y < h;
}

/* ---------- Pass 1: Grid Init ---------- */
/**
 * Le palier de taille plafonne au niveau 12 : au-dela, la carte cesse de
 * grandir. Mesure (scripts/check-pace.ts) : sans ce plafond, les niveaux
 * 20-29 pesaient a eux seuls 66% de la distance totale d'une descente et
 * portaient la duree moyenne a ~48 min, tres loin de la cible. Le rapport
 * d'audit relie deja ce grossissement sans fin aux couloirs qui s'allongent
 * pendant que le joueur devient plus fort (section B, "la courbe de
 * difficulte est a l'envers").
 */
const SIZE_LEVEL_CAP = 12;

function initGrid(level: number): { width: number; height: number; grid: number[] } {
  const sizeLevel = Math.min(level, SIZE_LEVEL_CAP);
  const minSize: number = 20 + sizeLevel * 2;
  const maxSize: number = 25 + sizeLevel * 5;
  const width: number = randomInt(minSize, maxSize);
  const height: number = randomInt(minSize, maxSize);
  const grid: number[] = new Array(width * height).fill(1);
  return { width, height, grid };
}

/* ---------- Pass 2: Room Placement ---------- */
function placeRooms(grid: number[], W: number, H: number, level: number): Room[] {
  const targetCount: number = Math.min(8 + Math.min(level, SIZE_LEVEL_CAP) * 3, 35);
  const minGap: number = W < 25 ? 1 : 2;
  const rooms: Room[] = [];

  for (let r = 0; r < targetCount; r++) {
    for (let attempt = 0; attempt < 80; attempt++) {
      const roll: number = rng();
      let rw: number, rh: number;
      if (roll < 0.08) { rw = randomInt(8, 10); rh = randomInt(8, 10); }       // big arena
      else if (roll < 0.25) { rw = randomInt(6, 8); rh = randomInt(6, 8); }     // large
      else if (roll < 0.65) { rw = randomInt(4, 6); rh = randomInt(4, 6); }     // medium
      else { rw = randomInt(3, 4); rh = randomInt(3, 4); }                       // small

      const rx: number = randomInt(2, W - rw - 2);
      const ry: number = randomInt(2, H - rh - 2);

      // Check overlap with gap
      let ok = true;
      for (const o of rooms) {
        if (rx - minGap < o.x + o.w && rx + rw + minGap > o.x &&
            ry - minGap < o.y + o.h && ry + rh + minGap > o.y) {
          ok = false; break;
        }
      }
      if (!ok) continue;

      // Carve room
      for (let dy = 0; dy < rh; dy++)
        for (let dx = 0; dx < rw; dx++)
          grid[idx(rx + dx, ry + dy, W)] = 0;

      rooms.push({
        x: rx, y: ry, w: rw, h: rh,
        cx: Math.floor(rx + rw / 2),
        cy: Math.floor(ry + rh / 2),
        type: null, connections: [],
      });
      break;
    }
  }
  return rooms;
}

/* ---------- Pass 3: Corridors + Doors ---------- */
function connectRooms(grid: number[], W: number, H: number, rooms: Room[]): void {
  if (rooms.length < 2) return;

  // Prim's MST on room centers
  const inMST = new Set<number>([0]);
  const edges: [number, number][] = [];
  while (inMST.size < rooms.length) {
    let bestD = Infinity, bestA = -1, bestB = -1;
    for (const a of inMST) {
      for (let b = 0; b < rooms.length; b++) {
        if (inMST.has(b)) continue;
        const d: number = dist(rooms[a], rooms[b]);
        if (d < bestD) { bestD = d; bestA = a; bestB = b; }
      }
    }
    if (bestB === -1) break;
    inMST.add(bestB);
    edges.push([bestA, bestB]);
    rooms[bestA].connections.push(bestB);
    rooms[bestB].connections.push(bestA);
  }

  // Extra edges for loops (~30%)
  const extraCount: number = Math.floor(rooms.length * 0.3);
  for (let i = 0; i < extraCount; i++) {
    const a: number = randomInt(0, rooms.length - 1);
    const b: number = randomInt(0, rooms.length - 1);
    if (a === b || rooms[a].connections.includes(b)) continue;
    edges.push([a, b]);
    rooms[a].connections.push(b);
    rooms[b].connections.push(a);
  }

  // Carve clean 1-tile corridors (L-shaped, no wobble)
  for (const [ai, bi] of edges) {
    carveCorridor(grid, W, H, rooms[ai].cx, rooms[ai].cy, rooms[bi].cx, rooms[bi].cy);
  }

  // Place doors only at real chokepoints
  placeDoors(grid, W, H, rooms);
}

function carveCorridor(grid: number[], W: number, _H: number, x1: number, y1: number, x2: number, y2: number): void {
  // L-shaped: randomly horizontal-first or vertical-first
  let cx: number = x1, cy: number = y1;
  if (rng() < 0.5) {
    // Horizontal then vertical
    const dx: number = x2 > x1 ? 1 : -1;
    while (cx !== x2) { if (grid[idx(cx, cy, W)] === 1) grid[idx(cx, cy, W)] = 0; cx += dx; }
    const dy: number = y2 > y1 ? 1 : -1;
    while (cy !== y2) { if (grid[idx(cx, cy, W)] === 1) grid[idx(cx, cy, W)] = 0; cy += dy; }
    if (grid[idx(cx, cy, W)] === 1) grid[idx(cx, cy, W)] = 0;
  } else {
    // Vertical then horizontal
    const dy: number = y2 > y1 ? 1 : -1;
    while (cy !== y2) { if (grid[idx(cx, cy, W)] === 1) grid[idx(cx, cy, W)] = 0; cy += dy; }
    const dx: number = x2 > x1 ? 1 : -1;
    while (cx !== x2) { if (grid[idx(cx, cy, W)] === 1) grid[idx(cx, cy, W)] = 0; cx += dx; }
    if (grid[idx(cx, cy, W)] === 1) grid[idx(cx, cy, W)] = 0;
  }
}

function isChokepoint(grid: number[], W: number, H: number, x: number, y: number): boolean {
  // A chokepoint is a walkable cell with walls on exactly 2 opposite sides
  // This means it's a narrow passage that a door can actually block
  if (!inBounds(x, y, W, H) || grid[idx(x, y, W)] !== 0) return false;
  const n: number = inBounds(x, y - 1, W, H) ? grid[idx(x, y - 1, W)] : 1;
  const s: number = inBounds(x, y + 1, W, H) ? grid[idx(x, y + 1, W)] : 1;
  const e: number = inBounds(x + 1, y, W, H) ? grid[idx(x + 1, y, W)] : 1;
  const w: number = inBounds(x - 1, y, W, H) ? grid[idx(x - 1, y, W)] : 1;
  // Wall on north+south (horizontal passage) or wall on east+west (vertical passage)
  return (n === 1 && s === 1 && e !== 1 && w !== 1) ||
         (e === 1 && w === 1 && n !== 1 && s !== 1);
}

function insideAnyRoom(x: number, y: number, rooms: Room[]): boolean {
  for (const r of rooms) {
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true;
  }
  return false;
}

function placeDoors(grid: number[], W: number, H: number, rooms: Room[]): void {
  // Scan the entire grid for chokepoints that are NOT inside any room
  // Place a door at ~25% of them
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!isChokepoint(grid, W, H, x, y)) continue;
      if (insideAnyRoom(x, y, rooms)) continue;
      if (rng() < 0.25) {
        grid[idx(x, y, W)] = 2;
      }
    }
  }
}

/* ---------- Pass 4: Room Typing ---------- */
function typeRooms(grid: number[], W: number, H: number, rooms: Room[], level: number): { spawnIdx: number; exitIdx: number } {
  if (rooms.length === 0) return { spawnIdx: -1, exitIdx: -1 };

  // BFS graph distance
  function bfsGraphDist(startIdx: number): number[] {
    const d: number[] = new Array(rooms.length).fill(-1);
    d[startIdx] = 0;
    const q: number[] = [startIdx];
    let head = 0;
    while (head < q.length) {
      const cur: number = q[head++];
      for (const nb of rooms[cur].connections) {
        if (d[nb] === -1) { d[nb] = d[cur] + 1; q.push(nb); }
      }
    }
    return d;
  }

  // Spawn = closest room to (1,1)
  let spawnIdx = 0, spawnBest = Infinity;
  for (let i = 0; i < rooms.length; i++) {
    const d: number = Math.abs(rooms[i].cx - 1) + Math.abs(rooms[i].cy - 1);
    if (d < spawnBest) { spawnBest = d; spawnIdx = i; }
  }
  rooms[spawnIdx].type = 'spawn';

  // Exit = farthest from spawn by graph BFS
  const distFromSpawn: number[] = bfsGraphDist(spawnIdx);
  let exitIdx = 0, exitBest = -1;
  for (let i = 0; i < rooms.length; i++) {
    if (i !== spawnIdx && distFromSpawn[i] > exitBest) { exitBest = distFromSpawn[i]; exitIdx = i; }
  }
  rooms[exitIdx].type = 'exit';
  grid[idx(rooms[exitIdx].cx, rooms[exitIdx].cy, W)] = 4;

  // Locked doors along spawn→exit path
  const path: number[] = bfsPath(rooms, spawnIdx, exitIdx);
  const lockedCount: number = Math.min(Math.floor(level / 2), 3);

  for (let li = 0; li < lockedCount && path.length > 3; li++) {
    // Pick a point along the path (not first 2 or last)
    const pi: number = randomInt(2, path.length - 2);
    const roomA: Room = rooms[path[pi - 1]];
    const roomB: Room = rooms[path[pi]];

    // Find a chokepoint between these rooms to place locked door
    const locked: { x: number; y: number } | null = findChokepointBetween(grid, W, H, roomA, roomB, rooms);
    if (!locked) continue;

    // Key room: pick from rooms before this point on path
    const candidates: number[] = path.slice(1, pi)
      .filter((ri: number) => ri !== spawnIdx && ri !== exitIdx && rooms[ri].type === null);
    // M-2: only place the locked door if we can also place a key room BEFORE it
    // on the path. Without a key, the door would be an impassable wall on the
    // spawn→exit path — a guaranteed soft-lock. Previously the door was placed
    // regardless, and validate() didn't catch it (it walks through cell 3).
    if (candidates.length === 0) continue;
    rooms[candidates[randomInt(0, candidates.length - 1)]].type = 'key_room';

    grid[idx(locked.x, locked.y, W)] = 3;
  }

  // Type remaining rooms
  const maxGraphDist: number = Math.max(...distFromSpawn.filter((d: number) => d >= 0));
  for (let i = 0; i < rooms.length; i++) {
    if (rooms[i].type) continue;
    const r: Room = rooms[i];

    // Big rooms = arena
    if (r.w >= 7 && r.h >= 7) { r.type = 'arena'; r.lockedArena = true; continue; }

    const weights: { type: string; w: number }[] = [];
    if (r.w >= 5 && r.h >= 5) weights.push({ type: 'arena', w: 4 });
    if (r.w >= 3 && r.h >= 3) weights.push({ type: 'treasure', w: 2 });
    if (r.connections.length === 1) weights.push({ type: 'trap', w: 2 });
    weights.push({ type: 'empty', w: 1 });

    const totalW: number = weights.reduce((s, e) => s + e.w, 0);
    let roll: number = rng() * totalW;
    r.type = 'empty';
    for (const entry of weights) {
      roll -= entry.w;
      if (roll <= 0) { r.type = entry.type; break; }
    }
  }

  // Store distances for entity placement
  for (let i = 0; i < rooms.length; i++) {
    rooms[i]._graphDist = distFromSpawn[i];
    rooms[i]._maxGraphDist = maxGraphDist;
  }

  return { spawnIdx, exitIdx };
}

function bfsPath(rooms: Room[], startIdx: number, endIdx: number): number[] {
  const prev: number[] = new Array(rooms.length).fill(-1);
  const visited = new Set<number>([startIdx]);
  const q: number[] = [startIdx];
  let head = 0;
  while (head < q.length) {
    const cur: number = q[head++];
    if (cur === endIdx) break;
    for (const nb of rooms[cur].connections) {
      if (!visited.has(nb)) { visited.add(nb); prev[nb] = cur; q.push(nb); }
    }
  }
  const path: number[] = [];
  let cur: number = endIdx;
  while (cur !== -1) { path.unshift(cur); cur = prev[cur]; }
  return path;
}

function findChokepointBetween(grid: number[], W: number, H: number, roomA: Room, roomB: Room, rooms: Room[]): { x: number; y: number } | null {
  // BFS on grid from roomA center, stop when we reach roomB area
  // Track the path and find a chokepoint on it
  const visited = new Uint8Array(W * H);
  const from = new Int32Array(W * H).fill(-1);
  const start: number = idx(roomA.cx, roomA.cy, W);
  const q: number[] = [start];
  visited[start] = 1;
  let head = 0, target = -1;

  while (head < q.length) {
    const ci: number = q[head++];
    const cx: number = ci % W, cy: number = (ci - cx) / W;
    // Reached roomB?
    if (cx >= roomB.x && cx < roomB.x + roomB.w && cy >= roomB.y && cy < roomB.y + roomB.h) {
      target = ci; break;
    }
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx: number = cx + dx, ny: number = cy + dy;
      if (!inBounds(nx, ny, W, H)) continue;
      const ni: number = idx(nx, ny, W);
      if (visited[ni]) continue;
      const v: number = grid[ni];
      if (v === 0 || v === 2 || v === 4) {
        visited[ni] = 1; from[ni] = ci; q.push(ni);
      }
    }
  }

  if (target === -1) return null;

  // Trace back path and find a chokepoint NOT inside any room
  let cur: number = target;
  while (cur !== -1 && cur !== start) {
    const cx: number = cur % W, cy: number = (cur - cx) / W;
    if (isChokepoint(grid, W, H, cx, cy) && !insideAnyRoom(cx, cy, rooms)) {
      return { x: cx, y: cy };
    }
    cur = from[cur];
  }
  return null;
}

/* ---------- Pass 5: Entity Placement ---------- */
function placeEntities(grid: number[], W: number, H: number, rooms: Room[], level: number, _spawnIdx: number, weaponsDropped: number[]): MapEntity[] {
  const entities: MapEntity[] = [];
  const placed: { x: number; y: number }[] = [];

  /**
   * Cherche une case libre dans une salle, ou `null` s'il n'en reste pas.
   *
   * Le repli sur le centre de la salle empilait jusqu'a onze entites sur la
   * meme case dans un reduit de trois sur trois — un tas d'objets superposes,
   * dont un seul se ramasse a la fois. Mieux vaut ne rien poser. La contrainte
   * d'ecart est relachee avant de renoncer : une salle serree merite encore
   * son butin, simplement plus serre.
   */
  function findSpot(room: Room, minWall: number): { x: number; y: number } | null {
    for (let pass = 0; pass < 2; pass++) {
      const minGap = pass === 0 ? 2 : 1;
      for (let a = 0; a < 30; a++) {
        const ex: number = randomInt(room.x + minWall, room.x + room.w - 1 - minWall);
        const ey: number = randomInt(room.y + minWall, room.y + room.h - 1 - minWall);
        if (grid[idx(ex, ey, W)] !== 0) continue;
        let tooClose = false;
        for (const p of placed) {
          if (Math.abs(p.x - ex) + Math.abs(p.y - ey) < minGap) { tooClose = true; break; }
        }
        if (tooClose) continue;
        placed.push({ x: ex, y: ey });
        return { x: ex, y: ey };
      }
    }
    return null;
  }

  /** Pose une entite sur une case libre de la salle, si elle en trouve une. */
  function place(room: Room, type: MapEntity['type'], extra?: Partial<MapEntity>): void {
    const spot = findSpot(room, 1);
    if (!spot) return;
    entities.push({ type, x: spot.x, y: spot.y, ...extra } as MapEntity);
  }

  /**
   * Pose une entite dont l'absence rendrait le niveau infranchissable.
   *
   * Renoncer est bon pour du butin, jamais pour une cle : une salle a cle de
   * trois sur trois n'offre qu'une case interieure, souvent deja prise par
   * l'automate pose juste avant, et la grille verrouillee restait alors fermee
   * pour toujours. On balaie donc la salle entiere, sans contrainte d'ecart,
   * avant d'abandonner.
   */
  function placeEssential(room: Room, type: MapEntity['type']): boolean {
    const spot = findSpot(room, 1);
    if (spot) {
      entities.push({ type, x: spot.x, y: spot.y } as MapEntity);
      return true;
    }
    for (let ey = room.y; ey < room.y + room.h; ey++) {
      for (let ex = room.x; ex < room.x + room.w; ex++) {
        if (grid[idx(ex, ey, W)] !== 0) continue;
        placed.push({ x: ex, y: ey });
        entities.push({ type, x: ex, y: ey } as MapEntity);
        return true;
      }
    }
    return false;
  }

  function enemySubtype(room: Room): number {
    const frac: number = (room._graphDist || 0) / (room._maxGraphDist || 1);
    const r: number = rng();
    if (frac < 0.33) return r < 0.7 ? 0 : 1;
    if (frac < 0.66) return r < 0.6 ? 1 : r < 0.8 ? 0 : 2;
    return r < 0.6 ? 2 : 1;
  }

  const weaponSet = new Set<number>(weaponsDropped || []);

  for (const room of rooms) {
    const t: string | null = room.type;

    // Enemies
    let count = 0;
    if (t === 'empty') count = randomInt(0, 1);
    else if (t === 'arena') count = Math.min(2 + Math.floor(level / 2), 6);
    else if (t === 'treasure') count = randomInt(0, 1);
    else if (t === 'trap') count = randomInt(2, 3);
    else if (t === 'key_room') count = randomInt(1, 2);
    else if (t === 'exit') count = Math.min(1 + Math.floor(level / 3), 3);

    for (let e = 0; e < count; e++) {
      const pos = findSpot(room, 1);
      if (!pos) continue;
      let subtype: number;
      if (t === 'empty') subtype = 0;
      else if (t === 'trap' || t === 'exit') subtype = rng() < 0.5 ? 1 : 2;
      else subtype = enemySubtype(room);
      entities.push({ type: 'enemy', subtype, x: pos.x, y: pos.y });
    }

    // Pickups
    if (t === 'spawn') {
      place(room, 'health');
      place(room, 'ammo');
    } else if (t === 'empty') {
      if (rng() < 0.2) place(room, 'health');
      if (rng() < 0.3) place(room, 'ammo');
    } else if (t === 'arena') {
      place(room, 'health');
      place(room, 'ammo');
    } else if (t === 'treasure') {
      place(room, 'health');
      place(room, 'ammo');
      if (rng() < 0.5) {
        // findSpot consomme du rng ET remplit `placed` : le tirage doit avoir
        // lieu meme quand aucune arme n'est a poser, sinon l'inventaire du
        // joueur decale tout le flux aval — jusqu'a la boucle de salles
        // secretes, qui ecrit dans la grille. A graine egale, le plan serait
        // alors different d'une partie a l'autre.
        const spot = findSpot(room, 1);
        const weaponId = !weaponSet.has(1) ? 1 : !weaponSet.has(2) ? 2 : 0;
        if (weaponId !== 0 && spot) {
          entities.push({ type: 'weapon', weaponId, x: spot.x, y: spot.y });
          weaponSet.add(weaponId);
        }
      }
    } else if (t === 'key_room') {
      placeEssential(room, 'key');
    }

    // Explosive barrels — 30% chance in arena/trap rooms, 10% elsewhere (not spawn)
    if (t !== 'spawn') {
      const barrelChance: number = (t === 'arena' || t === 'trap') ? 0.3 : 0.1;
      if (rng() < barrelChance) {
        const barrelCount: number = t === 'arena' ? randomInt(1, 3) : 1;
        for (let b = 0; b < barrelCount; b++) {
          place(room, 'barrel');
        }
      }
    }
  }
  // Secret rooms — carve small hidden rooms off existing rooms (15% chance per room)
  let secretCount = 0;
  for (const room of rooms) {
    if (room.type === 'spawn' || room.type === 'exit' || secretCount >= 3) continue;
    if (rng() > 0.15) continue;
    // Try to carve a 3x3 secret room off one wall.
    //
    // Deux reperes distincts, qu'il ne faut jamais additionner : dx/dy place la
    // poche par rapport au coin de la salle sur l'axe du creusement, ox/oy place
    // la porte dans le mur et centre la poche sur l'axe transverse. Les cumuler
    // creusait la poche a deux fois la distance voulue, derriere une epaisseur
    // de roche pleine : le mur secret s'ouvrait sur rien et le butin restait
    // enferme dans une piece que personne ne pouvait atteindre.
    const dirs: { dx: number; dy: number; ox: number; oy: number }[] = [
      { dx: -4, dy: 0, ox: -1, oy: Math.floor(room.h / 2) - 1 },
      { dx: room.w + 1, dy: 0, ox: room.w, oy: Math.floor(room.h / 2) - 1 },
      { dx: 0, dy: -4, ox: Math.floor(room.w / 2) - 1, oy: -1 },
      { dx: 0, dy: room.h + 1, ox: Math.floor(room.w / 2) - 1, oy: room.h },
    ];
    for (const d of dirs) {
      // Sur l'axe creuse, dx (ou dy) fait foi ; sur l'autre, ox (ou oy) centre.
      const sx: number = room.x + (d.dx !== 0 ? d.dx : d.ox);
      const sy: number = room.y + (d.dy !== 0 ? d.dy : d.oy);
      if (sx < 1 || sx + 3 >= W - 1 || sy < 1 || sy + 3 >= H - 1) continue;

      const doorX: number = room.x + d.ox, doorY: number = room.y + d.oy;
      if (doorX < 1 || doorX >= W - 1 || doorY < 1 || doorY >= H - 1) continue;
      // La porte doit remplacer un mur, jamais un couloir : ecrire un passage
      // secret par-dessus une case ouverte la bouche, et la carte entiere finit
      // rejetee par validate() sans que la cause soit visible.
      if (grid[idx(doorX, doorY, W)] !== 1) continue;

      // Check area is all walls
      let canCarve = true;
      for (let cy = sy; cy < sy + 3 && canCarve; cy++)
        for (let cx = sx; cx < sx + 3 && canCarve; cx++)
          if (grid[idx(cx, cy, W)] !== 1) canCarve = false;
      if (!canCarve) continue;
      // Carve secret room
      for (let cy = sy; cy < sy + 3; cy++)
        for (let cx = sx; cx < sx + 3; cx++)
          grid[idx(cx, cy, W)] = 0;
      grid[idx(doorX, doorY, W)] = 7; // secret wall
      // Loot inside
      entities.push({ type: 'health', x: sx + 1, y: sy + 1 });
      entities.push({ type: 'ammo', x: sx + 1, y: sy + 2 });
      secretCount++;
      break;
    }
  }

  return entities;
}

/* ---------- Pass 6: Validation ---------- */
function validate(grid: number[], W: number, H: number, rooms: Room[], spawnIdx: number, entities: MapEntity[], requireExit = true): boolean {
  if (spawnIdx < 0 || spawnIdx >= rooms.length) return false;
  const spawn: Room = rooms[spawnIdx];
  if (grid[idx(spawn.cx, spawn.cy, W)] !== 0) return false;

  // M-1: BFS reachability from spawn that respects locked doors (cell 3).
  // A locked door blocks passage UNTIL the player has collected a brass key
  // from a key_room. We model this by iterating: BFS without crossing cell 3,
  // and whenever a key_room tile is reached, "unlock" (allow crossing cell 3)
  // and restart the BFS frontier. With ≤3 locked doors this converges fast.
  // Without this, validate() walked through locked doors and could accept a
  // map whose exit sits behind a locked door the player can't open — a
  // guaranteed soft-lock.
  // Une grille verrouillee n'a de sens que si une cle existe reellement. Le
  // parcours ci-dessous modelise la cle par « avoir foule la salle a cle » et
  // ne regarde jamais les entites : sans ce garde, une carte dont la cle n'a
  // pas pu etre posee etait acceptee, et sa grille ne s'ouvrait jamais.
  if (grid.includes(3) && !entities.some((e) => e.type === 'key')) return false;

  const keyRoomCells = new Set<number>();
  for (const r of rooms) if (r.type === 'key_room') keyRoomCells.add(idx(r.cx, r.cy, W));

  const visited = new Uint8Array(W * H);
  let unlocked = false;
  const q: number[] = [idx(spawn.cx, spawn.cy, W)];
  visited[q[0]] = 1;
  let head = 0;
  let progressed = true;
  while (progressed) {
    progressed = false;
    while (head < q.length) {
      const ci: number = q[head++];
      const cx: number = ci % W, cy: number = (ci - cx) / W;
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx: number = cx + dx, ny: number = cy + dy;
        if (!inBounds(nx, ny, W, H)) continue;
        const ni: number = idx(nx, ny, W);
        if (visited[ni]) continue;
        const v: number = grid[ni];
        // Walls (1) and secret walls (7) always block — a secret wall only
        // opens when interacted with, so it isn't a valid path for validate.
        // Locked doors (3) block unless unlocked.
        if (v === 1 || v === 7) continue;
        if (v === 3 && !unlocked) continue;
        visited[ni] = 1; q.push(ni);
        // Stepping onto a key_room tile grants a key → unlock locked doors.
        if (!unlocked && keyRoomCells.has(ni)) { unlocked = true; progressed = true; }
      }
    }
    // If we just unlocked, re-expand the frontier from every visited cell so
    // doors we previously skipped become reachable.
    if (progressed) {
      head = 0;
      // Re-seed the queue with all visited cells so the BFS re-checks their
      // locked-door neighbours now that `unlocked` is true.
      const visitedCells: number[] = [];
      for (let i = 0; i < visited.length; i++) if (visited[i]) visitedCells.push(i);
      q.length = 0; q.push(...visitedCells); head = 0;
    }
  }

  // Exit reachable? (Only required on the last floor — non-top floors are
  // exited via stairs, not an exit tile, so there's no cell 4 to find.)
  if (requireExit) {
    let exitOk = false;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] === 4 && visited[i]) { exitOk = true; break; }
    }
    if (!exitOk) return false;
  }

  // No enemy within 3 tiles of spawn
  for (const e of entities) {
    if (e.type === 'enemy' && Math.abs(e.x - spawn.cx) + Math.abs(e.y - spawn.cy) < 3) return false;
  }
  return true;
}

/* ---------- Player Angle ---------- */
function computePlayerAngle(grid: number[], W: number, H: number, room: Room): number {
  const { x, y, w, h, cx, cy } = room;
  // Scan just outside room edges for a corridor opening
  const checks: { px: number; py: number }[] = [];
  for (let dx = 0; dx < w; dx++) {
    if (y - 1 >= 0) checks.push({ px: x + dx, py: y - 1 });
    if (y + h < H) checks.push({ px: x + dx, py: y + h });
  }
  for (let dy = 0; dy < h; dy++) {
    if (x - 1 >= 0) checks.push({ px: x - 1, py: y + dy });
    if (x + w < W) checks.push({ px: x + w, py: y + dy });
  }
  for (const c of checks) {
    const v: number = grid[idx(c.px, c.py, W)];
    if (v === 0 || v === 2) {
      return angleTo(c.px - cx, c.py - cy);
    }
  }
  return 0;
}

/* ---------- Fallback ---------- */
function fallbackMap(): { width: number; height: number; grid: number[]; playerStart: { x: number; y: number; angle: number }; entities: MapEntity[]; rooms: Room[] } {
  const W = 20, H = 20;
  const grid: number[] = new Array(W * H).fill(1);
  for (let y = 2; y <= 17; y++)
    for (let x = 2; x <= 17; x++)
      grid[idx(x, y, W)] = 0;
  grid[idx(17, 17, W)] = 4;
  return {
    width: W, height: H, grid,
    playerStart: { x: 2, y: 2, angle: Math.PI * 0.75 },
    entities: [
      { type: 'enemy', subtype: 0, x: 8, y: 8 },
      { type: 'enemy', subtype: 0, x: 12, y: 8 },
      { type: 'enemy', subtype: 0, x: 10, y: 12 },
      { type: 'health', x: 3, y: 3 },
      { type: 'ammo', x: 4, y: 3 },
    ],
    rooms: [],
  };
}

/* ---------- Single Floor ---------- */
function generateFloor(level: number, weaponsDropped: number[], placeExit: boolean): InternalFloor | null {
  for (let attempt = 0; attempt < 10; attempt++) {
    const { width: W, height: H, grid } = initGrid(level);
    const rooms: Room[] = placeRooms(grid, W, H, level);
    if (rooms.length < 3) continue;

    connectRooms(grid, W, H, rooms);
    const { spawnIdx, exitIdx } = typeRooms(grid, W, H, rooms, level);
    if (spawnIdx < 0) continue;

    if (!placeExit && exitIdx >= 0) {
      grid[idx(rooms[exitIdx].cx, rooms[exitIdx].cy, W)] = 0;
      rooms[exitIdx].type = 'arena';
    }

    const entities: MapEntity[] = placeEntities(grid, W, H, rooms, level, spawnIdx, weaponsDropped);
    if (!validate(grid, W, H, rooms, spawnIdx, entities, placeExit)) continue;

    const spawnRoom: Room = rooms[spawnIdx];
    return {
      width: W, height: H, grid,
      playerStart: { x: spawnRoom.cx, y: spawnRoom.cy, angle: computePlayerAngle(grid, W, H, spawnRoom) },
      entities, rooms, spawnIdx,
    };
  }
  return null;
}

/* ---------- Stairs ---------- */
function placeStairs(floorData: InternalFloor, cellValue: number, exclude?: { x: number; y: number } | null): { x: number; y: number } | null {
  const { grid, width: W, rooms, spawnIdx } = floorData;
  const byDist = (a: { r: Room }, b: { r: Room }) => {
    const da: number = Math.abs(a.r.cx - rooms[spawnIdx].cx) + Math.abs(a.r.cy - rooms[spawnIdx].cy);
    const db: number = Math.abs(b.r.cx - rooms[spawnIdx].cx) + Math.abs(b.r.cy - rooms[spawnIdx].cy);
    return db - da;
  };
  const excludeMatch = ({ r }: { r: Room; i: number }) => !exclude || r.cx !== exclude.x || r.cy !== exclude.y;

  // Preferred: the farthest non-special rooms from spawn (top-3).
  let candidates = rooms
    .map((r: Room, i: number) => ({ r, i }))
    .filter(({ r, i }: { r: Room; i: number }) => i !== spawnIdx && r.type !== 'exit' && r.type !== 'key_room' && r.type !== 'spawn')
    // N10: exclude the room already chosen for the other stair so stairUp
    // (cell 5) and stairDown (cell 6) can't land on the same tile — that
    // overwrote one stair with the other, leaving a floor with a missing
    // stair and a soft-lock when changing floors.
    .filter(excludeMatch)
    .sort(byDist);

  // M-3: if no non-special room is available (e.g. a small map where every
  // room is spawn/exit/key_room), fall back to any non-spawn room rather than
  // returning null — a null stair on a non-top floor is a guaranteed
  // soft-lock (the player can never change floors).
  if (candidates.length === 0) {
    candidates = rooms
      .map((r: Room, i: number) => ({ r, i }))
      .filter(({ r, i }: { r: Room; i: number }) => i !== spawnIdx && r.type !== 'spawn')
      .filter(excludeMatch)
      .sort(byDist);
  }
  if (candidates.length === 0) return null;
  const pick = candidates[randomInt(0, Math.min(2, candidates.length - 1))];
  const ci = idx(pick.r.cx, pick.r.cy, W);
  // Don't overwrite an exit tile (cell 4): nudge the stair to a non-exit cell
  // inside the room so the exit stays reachable. V4-6: the random nudge could
  // land on the room center (the exit tile itself), re-overwriting the exit it
  // was meant to protect. Scan the room for a guaranteed non-exit cell.
  if (grid[ci] === 4) {
    for (let attempt = 0; attempt < pick.r.w * pick.r.h; attempt++) {
      const tryX = pick.r.x + randomInt(0, pick.r.w - 1);
      const tryY = pick.r.y + randomInt(0, pick.r.h - 1);
      const ti = idx(tryX, tryY, W);
      if (grid[ti] !== 4) { grid[ti] = cellValue; return { x: tryX, y: tryY }; }
    }
    // Fallback: place at the center anyway (exit already there is worse than a
    // stair sharing the center, but this is extremely unlikely — the loop above
    // exhausts every room cell before reaching here).
    grid[ci] = cellValue;
    return { x: pick.r.cx, y: pick.r.cy };
  }
  grid[ci] = cellValue;
  return { x: pick.r.cx, y: pick.r.cy };
}

/* ---------- Main Export ---------- */
export function generateMap(level: number, weaponsDropped: number[]): GeneratedMap {
  const numFloors: number = 1 + Math.floor(level / 10);

  if (numFloors === 1) {
    const floor: InternalFloor | null = generateFloor(level, weaponsDropped, true);
    if (floor) {
      return {
        numFloors: 1, currentFloor: 0,
        floors: [{ width: floor.width, height: floor.height, grid: floor.grid,
                    playerStart: floor.playerStart, entities: floor.entities, rooms: floor.rooms,
                    stairUp: null, stairDown: null }],
      };
    }
    const fb = fallbackMap();
    return { numFloors: 1, currentFloor: 0, floors: [{ ...fb, stairUp: null, stairDown: null }] };
  }

  const floors: FloorData[] = [];
  for (let f = 0; f < numFloors; f++) {
    const isLast: boolean = f === numFloors - 1;
    const floor: InternalFloor | null = generateFloor(level, weaponsDropped, isLast);
    if (!floor) {
      floors.push({ ...fallbackMap(), stairUp: null, stairDown: null });
      continue;
    }
    let stairUp: { x: number; y: number } | null = null, stairDown: { x: number; y: number } | null = null;
    if (f < numFloors - 1) stairUp = placeStairs(floor, 5);
    // N10: exclude the stairUp room so the two stairs don't collide.
    if (f > 0) stairDown = placeStairs(floor, 6, stairUp);
    floors.push({
      width: floor.width, height: floor.height, grid: floor.grid,
      playerStart: floor.playerStart, entities: floor.entities, rooms: floor.rooms,
      stairUp, stairDown,
    });
  }
  return { numFloors, currentFloor: 0, floors };
}
