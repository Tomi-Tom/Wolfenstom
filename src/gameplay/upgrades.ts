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
import { game, gameTimeout, player } from '../core/state';
import { playSound } from '../engine/audio/sfx';
import { showMessage } from '../ui/messages';
import { MAX_STACKS, eligibleIds } from './upgradeStacks';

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
    id: 'dmg', icon: '⚔', name: 'MUNITIONS DE LAITON', desc: '+25% de dégâts d\'arme',
    apply: () => { for (const w of WEAPONS) w.damage = Math.ceil(w.damage * 1.25); },
  },
  {
    id: 'hp', icon: '❤', name: 'PLAQUES DE FONTE', desc: '+30 PV max',
    apply: () => {
      CFG.MAX_HEALTH += 30;
      player.health = Math.min(player.health + 30, CFG.MAX_HEALTH);
    },
  },
  {
    id: 'speed', icon: '⚡', name: 'PISTONS À VAPEUR', desc: '+15% de vitesse',
    apply: () => { CFG.MOVE_SPEED *= 1.15; },
  },
  {
    id: 'regen', icon: '✨', name: 'SIPHON D\'ÉTHER', desc: 'Régénération passive (1 PV/s)',
    apply: () => { game.hasRegen = true; },
  },
  {
    id: 'ammo', icon: '●', name: 'CHARGEURS PROFONDS', desc: '+50% de capacité de munitions',
    apply: () => {
      for (const w of WEAPONS) w.ammoMax = Math.ceil(w.ammoMax * 1.5);
      player.ammo = player.ammo.map((a, i) => Math.min(a, WEAPONS[i].ammoMax));
    },
  },
  {
    id: 'firerate', icon: '☄', name: 'ENGRENAGES SURVOLTÉS', desc: '+20% de cadence de tir',
    apply: () => { for (const w of WEAPONS) w.fireRate *= 0.8; },
  },
  {
    id: 'stamina', icon: '☕', name: 'RÉSERVOIR SOUS PRESSION', desc: '+50% de capacité d\'endurance',
    apply: () => { game.staminaMult *= 1.5; },
  },
  {
    id: 'dash', icon: '➤', name: 'PAS FULGURANT', desc: '-40% de recharge d\'esquive',
    apply: () => { game.dashCdMult *= 0.6; },
  },
  {
    id: 'headshot', icon: '☠', name: 'ROULEMENTS DE PRÉCISION', desc: 'Zone de tir à la tête +40%',
    apply: () => { game.headshotBonus += 0.4; },
  },
  {
    id: 'combo', icon: '★', name: 'RÉACTION EN CHAÎNE', desc: '+2 s à la fenêtre de chaîne',
    apply: () => { game.comboTimerBonus += 2; },
  },
];

/**
 * Rejoue les ameliorations d'une partie reprise, dans l'ordre du sac. Les
 * ameliorations modifient WEAPONS et CFG en place : une sauvegarde ne garde
 * que le compte de chaque carte, et c'est ici qu'on en rededuit les stats.
 */
export function reapplyUpgrades(stacks: Readonly<Record<string, number>>): void {
  for (const upgrade of ALL_UPGRADES) {
    const count = stacks[upgrade.id] ?? 0;
    for (let i = 0; i < count; i++) upgrade.apply();
  }
}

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
 * L'impression de la carte choisie, plein ecran pendant une demi-seconde.
 *
 * Un ecran qui se ferme et un niveau qui se construit derriere : sans ce
 * temps d'arret, le joueur ne sait pas ce qu'il vient de prendre, et le
 * message du HUD arrive quand il regarde deja ailleurs.
 */
function imprimerChoix(upgrade: UpgradeDef): void {
  const impression = document.createElement('div');
  impression.className = 'uc-impression';

  const nom = document.createElement('div');
  nom.className = 'uc-impression-name';
  nom.textContent = upgrade.name;
  const desc = document.createElement('div');
  desc.className = 'uc-impression-desc';
  desc.textContent = upgrade.desc;
  const pile = document.createElement('div');
  pile.className = 'uc-impression-stack';
  pile.textContent = `Pile : ${game.upgradeStacks[upgrade.id]}/${MAX_STACKS}`;

  impression.append(nom, desc, pile);
  document.body.append(impression);
  gameTimeout(() => impression.remove(), 500);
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
    // La composition telephone dessine sa propre icone d'apres cet identifiant.
    card.dataset.amelioration = upgrade.id;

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

    // Le rappel de pile : sans lui, un deuxieme passage sur la meme carte ne
    // dit pas si on la prend pour la premiere ou pour la derniere fois, et le
    // plafond de trois prises reste invisible jusqu'a ce que la carte
    // disparaisse du tirage sans explication.
    const owned = game.upgradeStacks[upgrade.id] ?? 0;
    if (owned > 0) {
      const stack = document.createElement('div');
      stack.className = 'uc-stack';
      stack.textContent = `Déjà pris : ${owned}/${MAX_STACKS}`;
      card.append(stack);
    }

    // Les trois cartes arrivent l'une apres l'autre : trois blocs identiques
    // apparus d'un coup se lisent comme un mur, pas comme un choix.
    card.style.animationDelay = `${DOM.upgradeChoices.children.length * 80}ms`;

    card.addEventListener('click', () => {
      game.upgradeStacks[upgrade.id] = (game.upgradeStacks[upgrade.id] ?? 0) + 1;
      upgrade.apply();
      DOM.upgrade.style.display = 'none';
      imprimerChoix(upgrade);
      showMessage(`AMÉLIORATION : ${upgrade.name}`);
      playSound('pickup');
      onChosen();
    });

    DOM.upgradeChoices.appendChild(card);
  }
}
