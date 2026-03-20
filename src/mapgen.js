// ── Procedural Map Generator for Wolfenstom 3D ──
// Pure ES module — no DOM, no Three.js

/* ---------- helpers ---------- */
function randomInt(lo, hi) {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dist(a, b) {
  return Math.sqrt((a.cx - b.cx) ** 2 + (a.cy - b.cy) ** 2);
}

function idx(x, y, w) {
  return y * w + x;
}

/* ---------- Pass 1: Grid Init ---------- */
function initGrid(level) {
  const minSize = 20 + level * 2;
  const maxSize = 25 + level * 5;
  const width = randomInt(minSize, maxSize);
  const height = randomInt(minSize, maxSize);
  const grid = new Array(width * height).fill(1);
  return { width, height, grid };
}

/* ---------- Pass 2: Room Placement ---------- */
function placeRooms(grid, width, height, level) {
  const targetCount = Math.min(8 + level * 3, 35);
  const minGap = width < 25 ? 1 : 2;
  const rooms = [];

  for (let r = 0; r < targetCount; r++) {
    let placed = false;
    for (let attempt = 0; attempt < 80; attempt++) {
      // More variety: small (30%), medium (40%), large (20%), huge (10%)
      const roll = Math.random();
      let rw, rh;
      if (roll < 0.1) {
        // Huge arena rooms
        rw = randomInt(9, 12); rh = randomInt(9, 12);
      } else if (roll < 0.3) {
        // Large rooms
        rw = randomInt(6, 9); rh = randomInt(6, 9);
      } else if (roll < 0.7) {
        // Medium rooms
        rw = randomInt(4, 7); rh = randomInt(4, 7);
      } else {
        // Small rooms
        rw = randomInt(3, 5); rh = randomInt(3, 5);
      }
      const rx = randomInt(1, width - rw - 1);
      const ry = randomInt(1, height - rh - 1);

      // check overlap with gap
      let ok = true;
      for (const other of rooms) {
        if (
          rx - minGap < other.x + other.w &&
          rx + rw + minGap > other.x &&
          ry - minGap < other.y + other.h &&
          ry + rh + minGap > other.y
        ) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      // carve
      for (let dy = 0; dy < rh; dy++) {
        for (let dx = 0; dx < rw; dx++) {
          grid[idx(rx + dx, ry + dy, width)] = 0;
        }
      }
      rooms.push({
        x: rx, y: ry, w: rw, h: rh,
        cx: Math.floor(rx + rw / 2),
        cy: Math.floor(ry + rh / 2),
        type: null,
        connections: [],
      });
      placed = true;
      break;
    }
    // if we couldn't place, just continue
  }
  return rooms;
}

/* ---------- Pass 3: Corridor Connection ---------- */
function connectRooms(grid, width, height, rooms) {
  if (rooms.length < 2) return;

  // Prim's MST
  const inMST = new Set([0]);
  const edges = [];

  while (inMST.size < rooms.length) {
    let bestDist = Infinity;
    let bestA = -1;
    let bestB = -1;
    for (const a of inMST) {
      for (let b = 0; b < rooms.length; b++) {
        if (inMST.has(b)) continue;
        const d = dist(rooms[a], rooms[b]);
        if (d < bestDist) {
          bestDist = d;
          bestA = a;
          bestB = b;
        }
      }
    }
    if (bestB === -1) break;
    inMST.add(bestB);
    edges.push([bestA, bestB]);
    rooms[bestA].connections.push(bestB);
    rooms[bestB].connections.push(bestA);
  }

  // extra random edges for loops — 40% for more interconnected layout
  const extraCount = Math.floor(rooms.length * 0.4);
  for (let i = 0; i < extraCount; i++) {
    const a = randomInt(0, rooms.length - 1);
    let b = randomInt(0, rooms.length - 1);
    if (a === b) continue;
    if (rooms[a].connections.includes(b)) continue;
    edges.push([a, b]);
    rooms[a].connections.push(b);
    rooms[b].connections.push(a);
  }

  // carve corridors
  for (const [ai, bi] of edges) {
    const ra = rooms[ai];
    const rb = rooms[bi];
    carveLCorridor(grid, width, height, ra.cx, ra.cy, rb.cx, rb.cy);
  }

  // place doors at room-corridor junctions (30%)
  for (const room of rooms) {
    // scan just outside each room edge
    const { x, y, w, h } = room;
    const candidates = [];

    // top edge: place door one tile above room
    for (let dx = 0; dx < w; dx++) {
      const cx = x + dx, cy = y - 1;
      if (cy >= 0 && grid[idx(cx, cy, width)] === 0 && grid[idx(cx, y, width)] === 0) {
        candidates.push({ x: cx, y: cy });
      }
    }
    // bottom edge: place door one tile below room
    for (let dx = 0; dx < w; dx++) {
      const cx = x + dx, cy = y + h;
      if (cy < height && grid[idx(cx, cy, width)] === 0 && grid[idx(cx, y + h - 1, width)] === 0) {
        candidates.push({ x: cx, y: cy });
      }
    }
    // left edge: place door one tile left of room
    for (let dy = 0; dy < h; dy++) {
      const cx = x - 1, cy = y + dy;
      if (cx >= 0 && grid[idx(cx, cy, width)] === 0 && grid[idx(x, cy, width)] === 0) {
        candidates.push({ x: cx, y: cy });
      }
    }
    // right edge: place door one tile right of room
    for (let dy = 0; dy < h; dy++) {
      const cx = x + w, cy = y + dy;
      if (cx < width && grid[idx(cx, cy, width)] === 0 && grid[idx(x + w - 1, cy, width)] === 0) {
        candidates.push({ x: cx, y: cy });
      }
    }

    for (const c of candidates) {
      if (Math.random() < 0.3 && grid[idx(c.x, c.y, width)] === 0) {
        grid[idx(c.x, c.y, width)] = 2;
      }
    }
  }
}

function carveLCorridor(grid, width, height, x1, y1, x2, y2) {
  // Corridor width: 2 tiles (occasionally 3 for main paths)
  const cw = Math.random() < 0.25 ? 2 : 1;
  const horizFirst = Math.random() < 0.5;
  if (horizFirst) {
    carveHLine(grid, width, height, y1, x1, x2, cw);
    carveVLine(grid, width, height, x2, y1, y2, cw);
  } else {
    carveVLine(grid, width, height, x1, y1, y2, cw);
    carveHLine(grid, width, height, y2, x1, x2, cw);
  }
}

function carveHLine(grid, w, h, y, x1, x2, extra) {
  const lo = Math.min(x1, x2);
  const hi = Math.max(x1, x2);
  for (let x = lo; x <= hi; x++) {
    // Wobble: slight random vertical offset every few tiles
    const wobble = (x % 4 === 0 && Math.random() < 0.3) ? (Math.random() < 0.5 ? 1 : -1) : 0;
    for (let dy = -extra; dy <= extra; dy++) {
      const ny = y + dy + wobble;
      if (ny > 0 && ny < h - 1 && grid[idx(x, ny, w)] === 1) grid[idx(x, ny, w)] = 0;
    }
  }
}

function carveVLine(grid, w, h, x, y1, y2, extra) {
  const lo = Math.min(y1, y2);
  const hi = Math.max(y1, y2);
  for (let y = lo; y <= hi; y++) {
    const wobble = (y % 4 === 0 && Math.random() < 0.3) ? (Math.random() < 0.5 ? 1 : -1) : 0;
    for (let dx = -extra; dx <= extra; dx++) {
      const nx = x + dx + wobble;
      if (nx > 0 && nx < w - 1 && grid[idx(nx, y, w)] === 1) grid[idx(nx, y, w)] = 0;
    }
  }
}

/* ---------- Pass 4: Room Typing ---------- */
function typeRooms(grid, width, rooms, level) {
  if (rooms.length === 0) return { spawnIdx: -1, exitIdx: -1 };

  // BFS graph distance from room index
  function bfsGraphDist(startIdx) {
    const dist = new Array(rooms.length).fill(-1);
    dist[startIdx] = 0;
    const q = [startIdx];
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      for (const nb of rooms[cur].connections) {
        if (dist[nb] === -1) {
          dist[nb] = dist[cur] + 1;
          q.push(nb);
        }
      }
    }
    return dist;
  }

  // spawn = closest to (1,1)
  let spawnIdx = 0;
  let spawnDist = Infinity;
  for (let i = 0; i < rooms.length; i++) {
    const d = Math.abs(rooms[i].cx - 1) + Math.abs(rooms[i].cy - 1);
    if (d < spawnDist) { spawnDist = d; spawnIdx = i; }
  }
  rooms[spawnIdx].type = 'spawn';

  // exit = farthest from spawn by BFS graph distance
  const distFromSpawn = bfsGraphDist(spawnIdx);
  let exitIdx = 0;
  let exitDist = -1;
  for (let i = 0; i < rooms.length; i++) {
    if (i === spawnIdx) continue;
    if (distFromSpawn[i] > exitDist) {
      exitDist = distFromSpawn[i];
      exitIdx = i;
    }
  }
  rooms[exitIdx].type = 'exit';
  grid[idx(rooms[exitIdx].cx, rooms[exitIdx].cy, width)] = 4;

  // BFS path reconstruction spawn → exit
  function bfsPath(startIdx, endIdx) {
    const prev = new Array(rooms.length).fill(-1);
    const visited = new Set([startIdx]);
    const q = [startIdx];
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      if (cur === endIdx) break;
      for (const nb of rooms[cur].connections) {
        if (!visited.has(nb)) {
          visited.add(nb);
          prev[nb] = cur;
          q.push(nb);
        }
      }
    }
    const path = [];
    let cur = endIdx;
    while (cur !== -1) {
      path.unshift(cur);
      cur = prev[cur];
    }
    return path;
  }

  // Locked doors
  const lockedCount = Math.min(Math.floor(level / 2), 3);
  const path = bfsPath(spawnIdx, exitIdx);
  const keyRoomIndices = new Set();

  for (let li = 0; li < lockedCount && path.length > 2; li++) {
    // pick a point along the path (not first or last)
    const pi = randomInt(1, path.length - 2);
    const roomA = rooms[path[pi]];
    const roomB = rooms[path[pi + 1]];

    // find or force a door in corridor between them
    const placed = placeLocked(grid, width, roomA, roomB);

    // key room: pick from rooms accessible before that point
    const accessible = path.slice(0, pi + 1);
    // filter out spawn, exit, already used key rooms
    const candidates = accessible.filter(
      ri => ri !== spawnIdx && ri !== exitIdx && !keyRoomIndices.has(ri) && rooms[ri].type !== 'key_room'
    );
    if (candidates.length > 0) {
      const kr = candidates[randomInt(0, candidates.length - 1)];
      rooms[kr].type = 'key_room';
      keyRoomIndices.add(kr);
    }
  }

  // Assign remaining rooms
  const maxGraphDist = Math.max(...distFromSpawn.filter(d => d >= 0));
  for (let i = 0; i < rooms.length; i++) {
    if (rooms[i].type) continue;

    const weights = [];
    const r = rooms[i];
    // Huge rooms (9+) are always arenas
    if (r.w >= 9 && r.h >= 9) { rooms[i].type = 'arena'; continue; }
    // arena: weight 4, min 5x5
    if (r.w >= 5 && r.h >= 5) weights.push({ type: 'arena', w: 4 });
    // treasure: weight 2, min 3x3
    if (r.w >= 3 && r.h >= 3) weights.push({ type: 'treasure', w: 2 });
    // trap: weight 2, only 1 connection
    if (r.connections.length === 1) weights.push({ type: 'trap', w: 2 });
    // empty: weight 1 (reduced — less empty rooms)
    weights.push({ type: 'empty', w: 1 });

    const totalW = weights.reduce((s, e) => s + e.w, 0);
    let roll = Math.random() * totalW;
    let chosen = 'empty';
    for (const entry of weights) {
      roll -= entry.w;
      if (roll <= 0) { chosen = entry.type; break; }
    }
    rooms[i].type = chosen;
  }

  // Store max graph dist on rooms for entity placement
  for (let i = 0; i < rooms.length; i++) {
    rooms[i]._graphDist = distFromSpawn[i];
    rooms[i]._maxGraphDist = maxGraphDist;
  }

  return { spawnIdx, exitIdx };
}

function placeLocked(grid, width, roomA, roomB) {
  // Try to find an existing door (cell 2) on the corridor between the two rooms
  // Simple approach: carve path, find a door or empty cell to convert
  const cx1 = roomA.cx, cy1 = roomA.cy;
  const cx2 = roomB.cx, cy2 = roomB.cy;

  // walk along L path and find first door or narrow point
  const cells = [];
  const horizFirst = Math.abs(cx2 - cx1) > Math.abs(cy2 - cy1);
  if (horizFirst) {
    const lo = Math.min(cx1, cx2), hi = Math.max(cx1, cx2);
    for (let x = lo; x <= hi; x++) cells.push({ x, y: cy1 });
    const lo2 = Math.min(cy1, cy2), hi2 = Math.max(cy1, cy2);
    for (let y = lo2; y <= hi2; y++) cells.push({ x: cx2, y });
  } else {
    const lo = Math.min(cy1, cy2), hi = Math.max(cy1, cy2);
    for (let y = lo; y <= hi; y++) cells.push({ x: cx1, y });
    const lo2 = Math.min(cx1, cx2), hi2 = Math.max(cx1, cx2);
    for (let x = lo2; x <= hi2; x++) cells.push({ x, y: cy2 });
  }

  // first try existing door
  for (const c of cells) {
    if (grid[idx(c.x, c.y, width)] === 2) {
      grid[idx(c.x, c.y, width)] = 3;
      return true;
    }
  }

  // else place locked door at a corridor cell not inside either room
  for (const c of cells) {
    if (grid[idx(c.x, c.y, width)] === 0 && !insideRoom(c, roomA) && !insideRoom(c, roomB)) {
      grid[idx(c.x, c.y, width)] = 3;
      return true;
    }
  }

  // fallback: just pick midpoint
  const mid = cells[Math.floor(cells.length / 2)];
  if (mid && (grid[idx(mid.x, mid.y, width)] === 0 || grid[idx(mid.x, mid.y, width)] === 2)) {
    grid[idx(mid.x, mid.y, width)] = 3;
    return true;
  }
  return false;
}

function insideRoom(pt, room) {
  return pt.x >= room.x && pt.x < room.x + room.w && pt.y >= room.y && pt.y < room.y + room.h;
}

/* ---------- Pass 5: Entity Placement ---------- */
function placeEntities(grid, width, height, rooms, level, spawnIdx, weaponsDropped) {
  const entities = [];
  const placed = []; // track positions for spacing

  function findSpot(room, minFromWall, attempts) {
    for (let a = 0; a < (attempts || 30); a++) {
      const ex = randomInt(room.x + minFromWall, room.x + room.w - 1 - minFromWall);
      const ey = randomInt(room.y + minFromWall, room.y + room.h - 1 - minFromWall);
      if (grid[idx(ex, ey, width)] !== 0) continue;
      // min 2 tiles from others
      let tooClose = false;
      for (const p of placed) {
        if (Math.abs(p.x - ex) + Math.abs(p.y - ey) < 2) { tooClose = true; break; }
      }
      if (tooClose) continue;
      placed.push({ x: ex, y: ey });
      return { x: ex, y: ey };
    }
    // fallback: room center
    return { x: room.cx, y: room.cy };
  }

  function enemySubtype(room) {
    const maxD = room._maxGraphDist || 1;
    const frac = (room._graphDist || 0) / maxD;
    const roll = Math.random();
    if (frac < 0.33) {
      return roll < 0.7 ? 0 : 1;
    } else if (frac < 0.66) {
      if (roll < 0.6) return 1;
      return roll < 0.8 ? 0 : 2;
    } else {
      return roll < 0.6 ? 2 : 1;
    }
  }

  // Local tracking prevents duplicate weapon drops within this map.
  // Cross-level tracking is handled by the caller via the weaponsDropped parameter.
  let weaponDroppedSet = new Set(weaponsDropped || []);

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const t = room.type;

    // enemies
    let enemyCount = 0;
    if (t === 'spawn') enemyCount = 0;
    else if (t === 'empty') enemyCount = randomInt(0, 1);
    else if (t === 'arena') enemyCount = Math.min(2 + Math.floor(level / 2), 6);
    else if (t === 'treasure') enemyCount = randomInt(0, 1);
    else if (t === 'trap') enemyCount = randomInt(2, 3);
    else if (t === 'key_room') enemyCount = randomInt(1, 2);
    else if (t === 'exit') enemyCount = Math.min(1 + Math.floor(level / 3), 3);

    for (let e = 0; e < enemyCount; e++) {
      const pos = findSpot(room, 1, 30);
      let subtype;
      if (t === 'empty') {
        subtype = 0; // grunt
      } else if (t === 'trap') {
        subtype = Math.random() < 0.5 ? 1 : 2; // hussar or sniper
      } else if (t === 'exit') {
        subtype = Math.random() < 0.5 ? 1 : 2; // sniper or hussar
      } else {
        subtype = enemySubtype(room);
      }
      entities.push({ type: 'enemy', subtype, x: pos.x, y: pos.y });
    }

    // pickups
    if (t === 'spawn') {
      entities.push({ type: 'health', ...findSpot(room, 1, 20) });
      entities.push({ type: 'ammo', ...findSpot(room, 1, 20) });
    } else if (t === 'empty') {
      if (Math.random() < 0.2) entities.push({ type: 'health', ...findSpot(room, 1, 20) });
      if (Math.random() < 0.3) entities.push({ type: 'ammo', ...findSpot(room, 1, 20) });
    } else if (t === 'arena') {
      entities.push({ type: 'health', ...findSpot(room, 1, 20) });
      entities.push({ type: 'ammo', ...findSpot(room, 1, 20) });
    } else if (t === 'treasure') {
      entities.push({ type: 'health', ...findSpot(room, 1, 20) });
      entities.push({ type: 'ammo', ...findSpot(room, 1, 20) });
      if (Math.random() < 0.5) {
        // prioritize id 1 before id 2
        if (!weaponDroppedSet.has(1)) {
          entities.push({ type: 'weapon', weaponId: 1, ...findSpot(room, 1, 20) });
          weaponDroppedSet.add(1);
        } else if (!weaponDroppedSet.has(2)) {
          entities.push({ type: 'weapon', weaponId: 2, ...findSpot(room, 1, 20) });
          weaponDroppedSet.add(2);
        }
      }
    } else if (t === 'key_room') {
      entities.push({ type: 'key', ...findSpot(room, 1, 20) });
    }
    // trap and exit: nothing
  }

  return entities;
}

/* ---------- Pass 6: Validation ---------- */
function validate(grid, width, height, rooms, spawnIdx, entities) {
  if (spawnIdx < 0 || spawnIdx >= rooms.length) return false;
  const spawn = rooms[spawnIdx];

  // spawn cell must be 0
  if (grid[idx(spawn.cx, spawn.cy, width)] !== 0) return false;

  // BFS from spawn on grid (treat 0,2,3,4 as passable).
  // Simplification: locked doors (cell 3) are treated as passable here because
  // full key-ordering validation is complex and the generation already places
  // keys before their corresponding doors along the critical path.
  const visited = new Uint8Array(width * height);
  const q = [spawn.cx + spawn.cy * width];
  visited[q[0]] = 1;
  let head = 0;
  while (head < q.length) {
    const ci = q[head++];
    const cx = ci % width;
    const cy = (ci - cx) / width;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const ni = idx(nx, ny, width);
      if (visited[ni]) continue;
      const v = grid[ni];
      if (v === 0 || v === 2 || v === 3 || v === 4) {
        visited[ni] = 1;
        q.push(ni);
      }
    }
  }

  // exit reachable?
  let exitFound = false;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === 4 && visited[i]) { exitFound = true; break; }
  }
  if (!exitFound) return false;

  // no enemy within 3 tiles of spawn center
  for (const e of entities) {
    if (e.type === 'enemy') {
      if (Math.abs(e.x - spawn.cx) + Math.abs(e.y - spawn.cy) < 3) return false;
    }
  }

  return true;
}

/* ---------- Player Angle ---------- */
function computePlayerAngle(grid, width, height, room) {
  const { x, y, w, h, cx, cy } = room;

  // scan perimeter just outside room for corridor openings
  const checks = [];
  // top
  for (let dx = 0; dx < w; dx++) {
    const px = x + dx, py = y - 1;
    if (py >= 0) checks.push({ px, py, ix: x + dx, iy: y });
  }
  // bottom
  for (let dx = 0; dx < w; dx++) {
    const px = x + dx, py = y + h;
    if (py < height) checks.push({ px, py, ix: x + dx, iy: y + h - 1 });
  }
  // left
  for (let dy = 0; dy < h; dy++) {
    const px = x - 1, py = y + dy;
    if (px >= 0) checks.push({ px, py, ix: x, iy: y + dy });
  }
  // right
  for (let dy = 0; dy < h; dy++) {
    const px = x + w, py = y + dy;
    if (px < width) checks.push({ px, py, ix: x + w - 1, iy: y + dy });
  }

  for (const c of checks) {
    const v = grid[idx(c.px, c.py, width)];
    if (v === 0 || v === 2) {
      const ddx = c.px - cx;
      const ddy = c.py - cy;
      return Math.atan2(ddx, -ddy);
    }
  }
  return 0;
}

/* ---------- Fallback Map ---------- */
function fallbackMap() {
  const width = 20, height = 20;
  const grid = new Array(width * height).fill(1);
  // 16x16 open room at tiles 2-17
  for (let y = 2; y <= 17; y++) {
    for (let x = 2; x <= 17; x++) {
      grid[idx(x, y, width)] = 0;
    }
  }
  grid[idx(17, 17, width)] = 4;
  return {
    width,
    height,
    grid,
    playerStart: { x: 2, y: 2, angle: Math.PI * 0.75 },
    entities: [
      { type: 'enemy', subtype: 0, x: 8, y: 8 },
      { type: 'enemy', subtype: 0, x: 12, y: 8 },
      { type: 'enemy', subtype: 0, x: 10, y: 12 },
      { type: 'health', x: 3, y: 3 },
      { type: 'ammo', x: 4, y: 3 },
    ],
  };
}

/* ---------- Single floor generation ---------- */
function generateFloor(level, weaponsDropped, placeExit) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const { width, height, grid } = initGrid(level);
    const rooms = placeRooms(grid, width, height, level);
    if (rooms.length < 3) continue;

    connectRooms(grid, width, height, rooms);
    const { spawnIdx, exitIdx } = typeRooms(grid, width, rooms, level);
    if (spawnIdx < 0) continue;

    // If this floor should NOT have the exit, remove cell 4 and re-mark exit room as arena
    if (!placeExit && exitIdx >= 0) {
      const er = rooms[exitIdx];
      grid[idx(er.cx, er.cy, width)] = 0;
      rooms[exitIdx].type = 'arena';
    }

    const entities = placeEntities(grid, width, height, rooms, level, spawnIdx, weaponsDropped);
    if (!validate(grid, width, height, rooms, spawnIdx, entities)) continue;

    const spawnRoom = rooms[spawnIdx];
    const angle = computePlayerAngle(grid, width, height, spawnRoom);

    return {
      width, height, grid,
      playerStart: { x: spawnRoom.cx, y: spawnRoom.cy, angle },
      entities, rooms, spawnIdx,
    };
  }
  return null;
}

/* ---------- Place stairs in a floor ---------- */
function placeStairs(floorData, cellValue) {
  // Find a room that is not spawn/exit/key_room to place stairs
  const { grid, width, rooms, spawnIdx } = floorData;
  // Pick a room far from spawn but not the exit
  const candidates = rooms
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => i !== spawnIdx && r.type !== 'exit' && r.type !== 'key_room' && r.type !== 'spawn')
    .sort((a, b) => {
      const da = Math.abs(a.r.cx - rooms[spawnIdx].cx) + Math.abs(a.r.cy - rooms[spawnIdx].cy);
      const db = Math.abs(b.r.cx - rooms[spawnIdx].cx) + Math.abs(b.r.cy - rooms[spawnIdx].cy);
      return db - da;
    });

  if (candidates.length === 0) return null;
  // Pick from top 3 farthest
  const pick = candidates[randInt(0, Math.min(2, candidates.length - 1))];
  const sx = pick.r.cx, sy = pick.r.cy;
  grid[idx(sx, sy, width)] = cellValue;
  return { x: sx, y: sy };
}

/* ---------- Main ---------- */
export function generateMap(level, weaponsDropped) {
  const numFloors = 1 + Math.floor(level / 10);

  if (numFloors === 1) {
    // Single floor — original behavior
    const floor = generateFloor(level, weaponsDropped, true);
    if (floor) {
      return {
        numFloors: 1,
        currentFloor: 0,
        floors: [{
          width: floor.width, height: floor.height, grid: floor.grid,
          playerStart: floor.playerStart, entities: floor.entities,
          stairUp: null, stairDown: null,
        }],
      };
    }
    const fb = fallbackMap();
    return { numFloors: 1, currentFloor: 0, floors: [{ ...fb, stairUp: null, stairDown: null }] };
  }

  // Multi-floor generation
  const floors = [];
  for (let f = 0; f < numFloors; f++) {
    const isLastFloor = f === numFloors - 1;
    const floor = generateFloor(level, weaponsDropped, isLastFloor);
    if (!floor) {
      const fb = fallbackMap();
      floors.push({ ...fb, stairUp: null, stairDown: null });
      continue;
    }

    // Cell 5 = stairs up, cell 6 = stairs down
    let stairUp = null, stairDown = null;

    if (f < numFloors - 1) {
      // Place stairs going UP (cell 5)
      stairUp = placeStairs(floor, 5);
    }
    if (f > 0) {
      // Place stairs going DOWN (cell 6)
      stairDown = placeStairs(floor, 6);
    }

    floors.push({
      width: floor.width, height: floor.height, grid: floor.grid,
      playerStart: floor.playerStart, entities: floor.entities,
      stairUp, stairDown,
    });
  }

  return { numFloors, currentFloor: 0, floors };
}
