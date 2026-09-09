/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                                ui/hud.ts   */
/*                                                                            */
/*   Affichage tete haute. Appele a chaque image, donc chaque ecriture DOM    */
/*   est conditionnee a un changement reel de valeur : sans ce filtrage, le   */
/*   navigateur recalcule des styles soixante fois par seconde pour rien.     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG, MAX_LEVEL, WEAPONS } from '../config/constants';
import { DOM } from '../core/dom';
import { combo, game, player, world } from '../core/state';

/** Degrades de la barre de vie, du plus sain au plus critique. */
const HEALTH_GRADIENTS = [
  'linear-gradient(90deg, #cc2200, #ff4400)',
  'linear-gradient(90deg, #cc6600, #c8922a)',
  'linear-gradient(90deg, #c8922a, #e8b84b)',
];

const DASH_READY = 'linear-gradient(90deg, #44cc88, #88ffbb)';
const DASH_CHARGING = 'linear-gradient(90deg, #555, #777)';

/** Derniere valeur ecrite pour chaque element, pour n'ecrire qu'au changement. */
const last = {
  healthPct: -1,
  healthTier: -1,
  healthText: -1,
  ammo: -1,
  ammoMax: -1,
  score: -1,
  level: '',
  timer: '',
  keys: -1,
  staminaPct: -1,
  dashPct: -1,
  dashReady: false,
  combo: -1,
  weapon: -1,
  lowHealth: '',
  hitMarker: false,
  hitMarkerHead: false,
};

let hitMarkerTimer = 0;
let hitMarkerHeadshot = false;

/** Affiche le reticule de confirmation de touche. */
export function showHitMarker(headshot: boolean): void {
  hitMarkerTimer = headshot ? 0.3 : 0.15;
  hitMarkerHeadshot = headshot;
}

export function updateHitMarker(dt: number): void {
  if (hitMarkerTimer > 0) hitMarkerTimer -= dt;
}

export function resetHitMarker(): void {
  hitMarkerTimer = 0;
  hitMarkerHeadshot = false;
}

/** Palier de couleur de la barre de vie : 0 critique, 1 entame, 2 sain. */
function healthTier(pct: number): number {
  if (pct > 0.5) return 2;
  if (pct > 0.25) return 1;
  return 0;
}

export function updateHUD(): void {
  /* -- Vie -- */
  const healthPct = player.health / CFG.MAX_HEALTH;
  const pctRounded = Math.round(healthPct * 1000) / 1000;
  if (pctRounded !== last.healthPct) {
    last.healthPct = pctRounded;
    DOM.healthFill.style.width = `${healthPct * 100}%`;
  }
  const tier = healthTier(healthPct);
  if (tier !== last.healthTier) {
    last.healthTier = tier;
    DOM.healthFill.style.background = HEALTH_GRADIENTS[tier];
  }
  const healthText = Math.ceil(player.health);
  if (healthText !== last.healthText) {
    last.healthText = healthText;
    DOM.healthText.textContent = String(healthText);
  }

  /* -- Munitions -- */
  const weapon = WEAPONS[player.currentWeapon];
  const ammo = player.ammo[player.currentWeapon];
  if (ammo !== last.ammo) {
    last.ammo = ammo;
    DOM.ammoCurrent.textContent = String(ammo);
  }
  if (weapon.ammoMax !== last.ammoMax) {
    last.ammoMax = weapon.ammoMax;
    DOM.ammoMax.textContent = String(weapon.ammoMax);
  }
  if (player.currentWeapon !== last.weapon) {
    last.weapon = player.currentWeapon;
    DOM.weaponName.textContent = weapon.name;
  }

  /* -- Score, niveau, chrono -- */
  if (game.score !== last.score) {
    last.score = game.score;
    DOM.score.textContent = String(game.score);
  }
  const data = world.currentMapData;
  const floorLabel = data && data.numFloors > 1
    ? ` F${world.currentFloor + 1}/${data.numFloors}`
    : '';
  const levelLabel = `NIV ${game.level + 1}/${MAX_LEVEL}${floorLabel}`;
  if (levelLabel !== last.level) {
    last.level = levelLabel;
    DOM.level.textContent = levelLabel;
  }
  const mins = String(Math.floor(game.timer / 60)).padStart(2, '0');
  const secs = String(Math.floor(game.timer % 60)).padStart(2, '0');
  const timeLabel = `${mins}:${secs}`;
  if (timeLabel !== last.timer) {
    last.timer = timeLabel;
    DOM.timer.textContent = timeLabel;
  }

  /* -- Cles -- */
  if (player.keys !== last.keys) {
    last.keys = player.keys;
    DOM.keys.replaceChildren();
    for (let i = 0; i < player.keys; i++) {
      const key = document.createElement('div');
      key.className = 'hud-key';
      key.textContent = '⚷';
      DOM.keys.appendChild(key);
    }
  }

  /* -- Endurance -- */
  const staminaPct = Math.round(player.stamina / (CFG.STAMINA_MAX * game.staminaMult) * 1000) / 10;
  if (staminaPct !== last.staminaPct) {
    last.staminaPct = staminaPct;
    DOM.staminaFill.style.width = `${staminaPct}%`;
  }

  /* -- Voile de sante basse -- */
  const lowHealth = player.health < CFG.LOW_HEALTH
    ? String(0.3 + Math.sin(world.frameNow * 0.005) * 0.15)
    : '0';
  if (lowHealth !== last.lowHealth) {
    last.lowHealth = lowHealth;
    DOM.lowHealth.style.opacity = lowHealth;
  }

  /* -- Recharge de l'esquive -- */
  const dashMax = CFG.DASH_COOLDOWN * game.dashCdMult;
  const dashPct = player.dashCooldown > 0
    ? Math.round((1 - player.dashCooldown / dashMax) * 1000) / 10
    : 100;
  if (dashPct !== last.dashPct) {
    last.dashPct = dashPct;
    DOM.dashFill.style.width = `${dashPct}%`;
  }
  const dashReady = dashPct >= 100;
  if (dashReady !== last.dashReady) {
    last.dashReady = dashReady;
    DOM.dashFill.style.background = dashReady ? DASH_READY : DASH_CHARGING;
  }

  /* -- Chaine de kills -- */
  if (combo.multiplier !== last.combo) {
    last.combo = combo.multiplier;
    if (combo.multiplier >= 2) {
      DOM.combo.textContent = `x${combo.multiplier}`;
      DOM.combo.style.opacity = '1';
      DOM.combo.style.fontSize = `${1.2 + combo.multiplier * 0.15}rem`;
    } else {
      DOM.combo.style.opacity = '0';
    }
  }

  /* -- Reticule de touche -- */
  const markerVisible = hitMarkerTimer > 0;
  const markerHead = markerVisible && hitMarkerHeadshot;
  if (markerVisible !== last.hitMarker || markerHead !== last.hitMarkerHead) {
    last.hitMarker = markerVisible;
    last.hitMarkerHead = markerHead;
    DOM.hitMarker.style.opacity = markerVisible ? '1' : '0';
    DOM.hitMarker.style.transform = markerHead
      ? 'translate(-50%,-50%) scale(1.6)'
      : 'translate(-50%,-50%) scale(1)';
    DOM.hitMarkerLines.forEach((line) => {
      line.style.background = markerHead ? '#f5d07a' : '';
      line.style.boxShadow = markerHead ? '0 0 10px #f5d07a' : '';
    });
  }
}

/** Force la prochaine mise a jour a tout reecrire (changement de niveau, reprise). */
export function invalidateHUD(): void {
  last.healthPct = -1;
  last.healthTier = -1;
  last.healthText = -1;
  last.ammo = -1;
  last.ammoMax = -1;
  last.score = -1;
  last.level = '';
  last.timer = '';
  last.keys = -1;
  last.staminaPct = -1;
  last.dashPct = -1;
  last.combo = -1;
  last.weapon = -1;
  // Le voile de sante basse est pose en opacite : sans cet oubli, une remise a
  // plat de l'affichage ne serait jamais rattrapee.
  last.lowHealth = '';
}
