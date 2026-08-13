/* Mesure 2 : ou sont les munitions, et les echecs sont-ils geometriques ? */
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
      if (seen[ni]) continue;
      const v = grid[ni];
      // On traverse tout ce qui se franchit, y compris grilles et murs secrets.
      if (v === 1) continue;
      seen[ni] = 1;
      q.push(ni);
    }
    if (head === endOfLayer) { depth++; endOfLayer = q.length; }
  }
  return -1;
}

function run(gen: typeof genNew, setSeed: typeof seedNew, label: string): void {
  const dists: number[] = [];
  let unreachable = 0;
  let failGeom = 0, failRandom = 0;
  const failByCapacity = new Map<number, number>();
  for (const seed of seeds) {
    for (const level of levels) {
      setSeed(seed * 1000 + level);
      const map = gen(level, []);
      for (const floor of map.floors) {
        const { width: W, height: H, grid, entities } = floor;
        const targets = new Set<number>();
        for (const e of entities) if (e.type === 'ammo') targets.add(e.y * W + e.x);
        const d = bfsNearest(grid, W, H, floor.playerStart.x, floor.playerStart.y, targets);
        if (d < 0) unreachable++; else dists.push(d);

        // Echecs : salle de depart sans munitions -> capacite interieure libre ?
        for (const r of floor.rooms || []) {
          const guaranteed = r.type === 'spawn' || r.type === 'arena' || r.type === 'treasure';
          if (!guaranteed) continue;
          const has = entities.some((e) => e.type === 'ammo' && e.x >= r.x && e.x < r.x + r.w && e.y >= r.y && e.y < r.y + r.h);
          if (has) continue;
          // Cases interieures libres non occupees par une autre entite de la salle
          const occupied = new Set<string>();
          for (const e of entities) occupied.add(`${e.x},${e.y}`);
          let free = 0;
          for (let ey = r.y + 1; ey <= r.y + r.h - 2; ey++)
            for (let ex = r.x + 1; ex <= r.x + r.w - 2; ex++) {
              if (grid[ey * W + ex] !== 0) continue;
              if (occupied.has(`${ex},${ey}`)) continue;
              free++;
            }
          failByCapacity.set(free, (failByCapacity.get(free) || 0) + 1);
          if (free === 0) failGeom++; else failRandom++;
        }
      }
    }
  }
  dists.sort((a, b) => a - b);
  const pct = (p: number) => dists[Math.floor(dists.length * p)];
  console.log(`\n== ${label} ==`);
  console.log(`distance (cases) du depart a la munition la plus proche : median ${pct(0.5)}, p90 ${pct(0.9)}, p99 ${pct(0.99)}, max ${dists[dists.length - 1]}`);
  console.log(`etages sans munition atteignable : ${unreachable}`);
  console.log(`salles a butin garanti sans munition : geometriquement impossibles ${failGeom}, encore de la place ${failRandom}`);
  console.log(`  repartition par nombre de cases interieures encore libres : ${[...failByCapacity.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}->${v}`).join(' ')}`);
}

run(genOld as typeof genNew, seedOld, 'ancien (400f40a)');
run(genNew, seedNew, 'nouveau (HEAD)');
