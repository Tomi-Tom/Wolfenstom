/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          core/runSave.ts   */
/*                                                                            */
/*   Sauvegarde de la partie en cours, pour survivre a un F5, une mise en     */
/*   veille ou un onglet ferme par erreur. Ecrite a intervalle regulier       */
/*   pendant la partie, jamais pendant les ecrans de menu ou de fin, et       */
/*   effacee au retour au menu ou a une nouvelle descente.                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { game, player } from './state';
import { getRunSeed } from './seed';

const KEY = 'wolfenstom3d.run';

export interface RunSave {
  v: 1;
  seed: number;
  level: number;
  score: number;
  totalKills: number;
  totalTimer: number;
  health: number;
  maxHealth: number;
  weapons: boolean[];
  ammo: number[];
  keys: number;
  currentWeapon: number;
  upgradeStacks: Record<string, number>;
  hasRegen: boolean;
  dashCdMult: number;
  headshotBonus: number;
  comboTimerBonus: number;
  staminaMult: number;
  moveSpeed: number;
}

function readRaw(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

function writeRaw(value: string): void {
  try { localStorage.setItem(KEY, value); } catch { /* stockage indisponible */ }
}

/** Ecrit un instantane de la partie en cours. A appeler uniquement pendant `playing`. */
export function saveRun(): void {
  const save: RunSave = {
    v: 1,
    seed: getRunSeed(),
    level: game.level,
    score: game.score,
    totalKills: game.totalKills,
    totalTimer: game.totalTimer,
    health: player.health,
    maxHealth: CFG.MAX_HEALTH,
    weapons: [...player.weapons],
    ammo: [...player.ammo],
    keys: player.keys,
    currentWeapon: player.currentWeapon,
    upgradeStacks: { ...game.upgradeStacks },
    hasRegen: game.hasRegen,
    dashCdMult: game.dashCdMult,
    headshotBonus: game.headshotBonus,
    comboTimerBonus: game.comboTimerBonus,
    staminaMult: game.staminaMult,
    moveSpeed: CFG.MOVE_SPEED,
  };
  writeRaw(JSON.stringify(save));
}

/** Sauvegarde presente, ou `null` si aucune partie n'a ete interrompue. */
export function loadRun(): RunSave | null {
  const raw = readRaw();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RunSave;
    return parsed?.v === 1 ? parsed : null;
  } catch {
    return null;
  }
}

/** Efface la sauvegarde : nouvelle descente, retour au menu, victoire, mort. */
export function clearRun(): void {
  try { localStorage.removeItem(KEY); } catch { /* rien a effacer */ }
}
