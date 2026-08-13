/* Mesure hors navigateur : presence du butin garanti, ancien vs nouveau mapgen. */
import { generateMap as genNew, setMapSeed as seedNew } from './src/mapgen';
import { generateMap as genOld, setMapSeed as seedOld } from './src/_old_mapgen_tmp';

interface Stats {
  levels: number;
  floors: number;
  spawnRooms: number;
  spawnNoAmmo: number;
  spawnNoHealth: number;
  spawnRoom3x3: number;
  treasureRooms: number;
  treasureNoHealth: number;
  treasureNoAmmo: number;
  ammo: number;
  health: number;
  barrel: number;
  key: number;
  floorsNoAmmoAtAll: number;
  floorsAmmoCount: number[];
  stacked: number; // entites partageant une case avec une autre
  maxStack: number;
}

function blank(): Stats {
  return {
    levels: 0, floors: 0, spawnRooms: 0, spawnNoAmmo: 0, spawnNoHealth: 0, spawnRoom3x3: 0,
    treasureRooms: 0, treasureNoHealth: 0, treasureNoAmmo: 0,
    ammo: 0, health: 0, barrel: 0, key: 0, floorsNoAmmoAtAll: 0, floorsAmmoCount: [], stacked: 0, maxStack: 0,
  };
}

function run(gen: typeof genNew, setSeed: typeof seedNew, seeds: number[], levels: number[]): Stats {
  const s = blank();
  for (const seed of seeds) {
    for (const level of levels) {
      setSeed(seed * 1000 + level);
      const map = gen(level, []);
      s.levels++;
      for (const floor of map.floors) {
        s.floors++;
        const ents = floor.entities;
        const rooms = floor.rooms || [];
        const cellCount = new Map<string, number>();
        for (const e of ents) {
          const k = `${e.x},${e.y}`;
          cellCount.set(k, (cellCount.get(k) || 0) + 1);
          if (e.type === 'ammo') s.ammo++;
          if (e.type === 'health') s.health++;
          if (e.type === 'barrel') s.barrel++;
          if (e.type === 'key') s.key++;
        }
        for (const [, n] of cellCount) {
          if (n > 1) s.stacked += n;
          if (n > s.maxStack) s.maxStack = n;
        }
        const nAmmo = ents.filter((e) => e.type === 'ammo').length;
        s.floorsAmmoCount.push(nAmmo);
        if (nAmmo === 0) s.floorsNoAmmoAtAll++;
        const inRoom = (e: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }) =>
          e.x >= r.x && e.x < r.x + r.w && e.y >= r.y && e.y < r.y + r.h;
        for (const r of rooms) {
          if (r.type === 'spawn') {
            s.spawnRooms++;
            if (r.w <= 3 && r.h <= 3) s.spawnRoom3x3++;
            if (!ents.some((e) => e.type === 'ammo' && inRoom(e, r))) s.spawnNoAmmo++;
            if (!ents.some((e) => e.type === 'health' && inRoom(e, r))) s.spawnNoHealth++;
          } else if (r.type === 'treasure') {
            s.treasureRooms++;
            if (!ents.some((e) => e.type === 'health' && inRoom(e, r))) s.treasureNoHealth++;
            if (!ents.some((e) => e.type === 'ammo' && inRoom(e, r))) s.treasureNoAmmo++;
          }
        }
      }
    }
  }
  return s;
}

const seeds = Array.from({ length: 400 }, (_, i) => i + 1);
const levels = Array.from({ length: 30 }, (_, i) => i);

const oldS = run(genOld as typeof genNew, seedOld, seeds, levels);
const newS = run(genNew, seedNew, seeds, levels);

function report(name: string, s: Stats): void {
  console.log(`\n== ${name} ==`);
  console.log(`niveaux ${s.levels} etages ${s.floors}`);
  console.log(`salles de depart ${s.spawnRooms} (dont 3x3 : ${s.spawnRoom3x3})`);
  console.log(`  sans munitions dans la salle : ${s.spawnNoAmmo} (${(100 * s.spawnNoAmmo / s.spawnRooms).toFixed(1)}%)`);
  console.log(`  sans soin dans la salle      : ${s.spawnNoHealth} (${(100 * s.spawnNoHealth / s.spawnRooms).toFixed(1)}%)`);
  console.log(`salles tresor ${s.treasureRooms}`);
  console.log(`  sans soin : ${s.treasureNoHealth} (${(100 * s.treasureNoHealth / s.treasureRooms).toFixed(1)}%)`);
  console.log(`  sans muni : ${s.treasureNoAmmo} (${(100 * s.treasureNoAmmo / s.treasureRooms).toFixed(1)}%)`);
  console.log(`totaux : ammo ${s.ammo} health ${s.health} barrel ${s.barrel} key ${s.key}`);
  const avgAmmo = s.ammo / s.floors;
  console.log(`munitions par etage : ${avgAmmo.toFixed(2)} ; etages sans la moindre munition : ${s.floorsNoAmmoAtAll}`);
  const min = Math.min(...s.floorsAmmoCount);
  console.log(`minimum de munitions sur un etage : ${min}`);
  console.log(`entites empilees (cases partagees) : ${s.stacked} ; pile max : ${s.maxStack}`);
}

report('ancien (400f40a)', oldS);
report('nouveau (HEAD)', newS);
