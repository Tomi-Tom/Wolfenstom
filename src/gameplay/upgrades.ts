/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                      gameplay/upgrades.ts  */
/*                                                                            */
/*   Ameliorations proposees entre deux niveaux. Trois cartes tirees au sort  */
/*   parmi le catalogue ; ajouter une amelioration = ajouter une entree.      */
/*                                                                            */
/*   Attention : celles qui modifient WEAPONS ou CFG le font en place. Ces    */
/*   valeurs sont restaurees en debut de partie depuis ORIG_WEAPONS/ORIG_CFG. */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG, WEAPONS } from '../config/constants';
import { DOM } from '../core/dom';
import { game, player } from '../core/state';
import { playSound } from '../engine/audio/sfx';
import { showMessage } from '../ui/messages';
import { eligibleIds } from './upgradeStacks';

export interface UpgradeDef {
  id: string;
  icon: string;
  name: string;
  desc: string;
  apply: () => void;
}

/** Nombre de cartes proposees a chaque palier. */
const CHOICES = 3;

export const ALL_UPGRADES: UpgradeDef[] = [
  {
    id: 'dmg', icon: '⚔', name: 'BRASS ROUNDS', desc: '+25% weapon damage',
    apply: () => { for (const w of WEAPONS) w.damage = Math.ceil(w.damage * 1.25); },
  },
  {
    id: 'hp', icon: '❤', name: 'IRON PLATING', desc: '+30 max health',
    apply: () => {
      CFG.MAX_HEALTH += 30;
      player.health = Math.min(player.health + 30, CFG.MAX_HEALTH);
    },
  },
  {
    id: 'speed', icon: '⚡', name: 'STEAM PISTONS', desc: '+15% move speed',
    apply: () => { CFG.MOVE_SPEED *= 1.15; },
  },
  {
    id: 'regen', icon: '✨', name: 'AETHER SIPHON', desc: 'Passive HP regen (1/s)',
    apply: () => { game.hasRegen = true; },
  },
  {
    id: 'ammo', icon: '●', name: 'DEEP MAGAZINES', desc: '+50% ammo capacity',
    apply: () => {
      for (const w of WEAPONS) w.ammoMax = Math.ceil(w.ammoMax * 1.5);
      player.ammo = player.ammo.map((a, i) => Math.min(a, WEAPONS[i].ammoMax));
    },
  },
  {
    id: 'firerate', icon: '☄', name: 'GEAR OVERCLOCK', desc: '+20% fire rate',
    apply: () => { for (const w of WEAPONS) w.fireRate *= 0.8; },
  },
  {
    id: 'stamina', icon: '☕', name: 'PRESSURE TANK', desc: '+50% stamina capacity',
    apply: () => { game.staminaMult *= 1.5; },
  },
  {
    id: 'dash', icon: '➤', name: 'FLASH STEP', desc: '-40% dash cooldown',
    apply: () => { game.dashCdMult *= 0.6; },
  },
  {
    id: 'headshot', icon: '☠', name: 'PRECISION GEARS', desc: 'Headshot zone +40% bigger',
    apply: () => { game.headshotBonus += 0.4; },
  },
  {
    id: 'combo', icon: '★', name: 'CHAIN REACTION', desc: 'Combo timer +2s',
    apply: () => { game.comboTimerBonus += 2; },
  },
];

/**
 * Tire `count` ameliorations distinctes, sans biais de tri, parmi celles qui
 * n'ont pas atteint leur plafond de cumul. Si les dix sont plafonnees, l'ecran
 * propose moins de cartes : le joueur a fait le tour du sac.
 */
function drawUpgrades(count: number): UpgradeDef[] {
  const eligible = eligibleIds(ALL_UPGRADES.map((u) => u.id), game.upgradeStacks);
  const pool = ALL_UPGRADES.filter((u) => eligible.includes(u.id));
  const drawn: UpgradeDef[] = [];
  // Melange de Fisher-Yates partiel : contrairement a un tri sur comparateur
  // aleatoire, la distribution est uniforme.
  for (let i = 0; i < count && pool.length > 0; i++) {
    const index = Math.floor(Math.random() * pool.length);
    drawn.push(pool.splice(index, 1)[0]);
  }
  return drawn;
}

/**
 * Affiche l'ecran d'amelioration. `onChosen` enchaine sur le niveau suivant —
 * injecte pour que ce module n'ait pas a connaitre le deroulement de la partie.
 */
export function showUpgradeScreen(onChosen: () => void): void {
  game.state = 'upgrading';
  document.body.classList.remove('in-game');
  DOM.upgrade.style.display = 'flex';
  DOM.upgradeChoices.replaceChildren();

  for (const upgrade of drawUpgrades(CHOICES)) {
    const card = document.createElement('div');
    card.className = 'upgrade-card';

    const icon = document.createElement('div');
    icon.className = 'uc-icon';
    icon.textContent = upgrade.icon;
    const name = document.createElement('div');
    name.className = 'uc-name';
    name.textContent = upgrade.name;
    const desc = document.createElement('div');
    desc.className = 'uc-desc';
    desc.textContent = upgrade.desc;
    card.append(icon, name, desc);

    card.addEventListener('click', () => {
      game.upgradeStacks[upgrade.id] = (game.upgradeStacks[upgrade.id] ?? 0) + 1;
      upgrade.apply();
      DOM.upgrade.style.display = 'none';
      showMessage(`UPGRADED: ${upgrade.name}`);
      playSound('pickup');
      onChosen();
    });

    DOM.upgradeChoices.appendChild(card);
  }
}
