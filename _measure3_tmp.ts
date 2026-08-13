/* Mesure 3 : ce que l'ancien repli empilait, et la distance conditionnelle. */
import { generateMap as genNew, setMapSeed as seedNew } from './src/mapgen';
import { generateMap as genOld, setMapSeed as seedOld } from './src/_old_mapgen_tmp';

const seeds = Array.from({ length: 200 }, (_, i) => i + 1);
const levels = Array.from({ length: 30 }, (_, i) => i);

function bfsNearest(grid: number[], W: number, H: number, sx: number, sy: number, targets: Set<number>): number {
  const seen = new Uint8Array(W * H);
  const q: number[] = [sy * W + sx];
  seen[sy * W + sx] = 1;
  let head = 0, depth = 0, endOfLayer = q.length;
  while (head < q.length) {
    const ci = q[head++];
    if (targets.has(ci)) return depth;
    const cx = ci % W, cy = (ci - cx) / W;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (seen[ni] || grid[ni] === 1) continue;
      seen[ni] = 1; q.push(ni);
    }
    if (head === endOfLayer) { depth++; endOfLayer = q.length; }
  }
  return -1;
}

function run(gen: typeof genNew, setSeed: typeof seedNew, label: string): void {
  let floors = 0;
  const pairs = new Map<string, number>();
  let keyBuried = 0, enemyOnEnemy = 0, stackedCells = 0;
  const distSmallSpawn: number[] = [];
  const distOther: number[] = [];
  for (const seed of seeds) {
    for (const level of levels) {
      setSeed(seed * 1000 + level);
      const map = gen(level, []);
      for (const floor of map.floors) {
        floors++;
        const { width: W, grid, entities } = floor;
        const byCell = new Map<number, string[]>();
        for (const e of entities) {
          const k = e.y * W + e.x;
          const arr = byCell.get(k);
          if (arr) arr.push(e.type); else byCell.set(k, [e.type]);
        }
        for (const [, types] of byCell) {
          if (types.length < 2) continue;
          stackedCells++;
          const sorted = [...types].sort();
          pairs.set(sorted.join('+'), (pairs.get(sorted.join('+')) || 0) + 1);
          if (types.includes('key') && types.length > 1) keyBuried++;
          const nEnemy = types.filter((t) => t === 'enemy').length;
          if (nEnemy > 1) enemyOnEnemy++;
        }
        const targets = new Set<number>();
        for (const e of entities) if (e.type === 'ammo') targets.add(e.y * W + e.x);
        const d = bfsNearest(grid, W, floor.height, floor.playerStart.x, floor.playerStart.y, targets);
        const spawnRoom = (floor.rooms || []).find((r) => r.type === 'spawn');
        const small = !!spawnRoom && spawnRoom.w <= 3 && spawnRoom.h <= 3;
        if (small) distSmallSpawn.push(d); else distOther.push(d);
      }
    }
  }
  const stat = (a: number[]) => {
    if (!a.length) return 'n/a';
    const s = [...a].sort((x, y) => x - y);
    return `n=${s.length} median ${s[Math.floor(s.length / 2)]} p90 ${s[Math.floor(s.length * 0.9)]} max ${s[s.length - 1]}`;
  };
  console.log(`\n== ${label} == (${floors} etages)`);
  console.log(`cases portant plusieurs entites : ${stackedCells} (${(stackedCells / floors).toFixed(1)} par etage)`);
  console.log(`  dont cle enfouie sous autre chose : ${keyBuried} ; automates superposes : ${enemyOnEnemy}`);
  const top = [...pairs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  for (const [k, v] of top) console.log(`  ${k} : ${v}`);
  console.log(`distance depart -> munition, salle de depart 3x3 : ${stat(distSmallSpawn)}`);
  console.log(`distance depart -> munition, salle plus grande   : ${stat(distOther)}`);
}

run(genOld as typeof genNew, seedOld, 'ancien (400f40a)');
run(genNew, seedNew, 'nouveau (HEAD)');
