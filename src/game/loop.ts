/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                             game/loop.ts   */
/*                                                                            */
/*   Boucle de jeu. L'ordre des appels ci-dessous n'est pas anodin : la       */
/*   camera se place apres le deplacement, les lampes reagissent au tir avant */
/*   que la lueur ne s'eteigne, et la sortie n'est testee qu'une fois tout    */
/*   le monde deplace.                                                        */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { getBiome } from '../config/biomes';
import { CFG } from '../config/constants';
import { DOM } from '../core/dom';
import { cadre, camera, clock, renderer, scene } from '../core/renderer';
import { saveRun } from '../core/runSave';
import { game, player, world } from '../core/state';
import { showFatalError } from '../core/renderer';
import { updateAnimatedDecor } from '../world/animatedDecor';
import { updateDamageNumbers } from '../fx/damageNumbers';
import { updateImpactDecals, updateMuzzleLight } from '../fx/decals';
import { updateParticles } from '../fx/particles';
import { updateShake } from '../fx/shake';
import { checkArenaEntry, updateArena } from '../gameplay/arena';
import { updateCombo } from '../gameplay/combo';
import { isNearClosedDoor, updateDoors } from '../gameplay/doors';
import { updateEnemies } from '../gameplay/enemies';
import { updatePickups } from '../gameplay/pickups';
import { updateDamageFlash, updatePlayerMovement } from '../gameplay/player';
import { updateProjectiles } from '../gameplay/projectiles';
import { checkExit } from '../gameplay/transitions';
import { showWeaponSwap } from '../gameplay/weaponSwap';
import { updateDamageIndicators } from '../ui/damageIndicators';
import { updateHUD, updateHitMarker } from '../ui/hud';
import { updateKillFeed } from '../ui/killFeed';
import { updateMessages } from '../ui/messages';
import { updateMinimap } from '../ui/minimap';
import { updateTrigger } from '../weapons/shooting';
import { updateWeaponView } from '../weapons/viewmodel';
import { updateLamps } from '../world/decor/lamps';
import { updateMenuCamera } from '../world/menuScene';

/**
 * Pas de temps maximal. Au retour d'un onglet endormi, l'horloge rendrait un
 * delta de plusieurs secondes : tout le monde traverserait les murs.
 */
const MAX_DELTA = 0.05;

/**
 * Cadence d'ecriture de la sauvegarde : pas a chaque image, un F5 perdant
 * 4 secondes de progression est un compromis raisonnable contre l'ecriture
 * disque a 60 Hz.
 */
const SAVE_INTERVAL = 4;
let saveTimer = 0;

/** Positionne la camera : hauteur des yeux, balancement et tremblement. */
function updateCamera(dt: number): void {
  const bobY = player.bobActive ? Math.sin(player.bobPhase * 2) * 0.04 : 0;
  const tremor = updateShake(dt);
  camera.position.set(player.x, CFG.PLAYER_HEIGHT + bobY, player.z);
  camera.rotation.set(player.pitch + tremor.y, -player.angle + tremor.x, 0, 'YXZ');
}

/** Prend en charge un ramassage d'arme signale par la collecte. */
function consumePendingWeaponSwap(): void {
  const pending = world.pendingWeaponSwap;
  if (!pending) return;
  world.pendingWeaponSwap = null;
  showWeaponSwap(pending.pickup, pending.weaponId);
}

/** Fait avancer la partie d'une image. */
export function update(dt: number): void {
  if (game.state !== 'playing') return;

  const step = Math.min(dt, MAX_DELTA);
  world.frameNow = Date.now();
  game.timer += step;
  if (world.pointerLockGrace > 0) world.pointerLockGrace -= step;

  updatePlayerMovement(step);
  updateTrigger(step);
  updateWeaponView(step);
  updateCamera(step);

  const biome = getBiome(game.level);
  updateLamps(biome, step);
  updateDoors(step);

  updateEnemies(step);
  updatePickups(step);
  consumePendingWeaponSwap();
  updateProjectiles(step);
  updateParticles(step);
  updateDamageNumbers(step);
  updateCombo(step);
  updateKillFeed(step);
  updateDamageIndicators(step);
  updateMuzzleLight(step);
  updateImpactDecals(step);
  updateAnimatedDecor(step);

  checkArenaEntry();
  updateArena(step);

  // Regeneration passive, accordee par une amelioration.
  if (game.hasRegen && player.health < CFG.MAX_HEALTH) {
    player.health = Math.min(CFG.MAX_HEALTH, player.health + CFG.REGEN_RATE * step);
  }

  updateHitMarker(step);
  updateDamageFlash(step);
  checkExit();
  updateMessages(step);

  // L'invite d'ouverture de porte ne sert qu'au premier niveau.
  DOM.interactHint.style.opacity = game.level === 0 && isNearClosedDoor() ? '1' : '0';

  saveTimer += step;
  if (saveTimer >= SAVE_INTERVAL) {
    saveTimer = 0;
    saveRun();
  }

  updateHUD();
  updateMinimap(step);
}

/** Nombre d'erreurs signalees, pour ne pas inonder la console a 60 Hz. */
let errorCount = 0;
const MAX_REPORTED_ERRORS = 3;

/**
 * Boucle de rendu. Une exception dans la mise a jour ne doit pas figer le jeu
 * en silence : on la signale, et au bout de quelques occurrences on previent
 * le joueur plutot que de le laisser devant un ecran immobile.
 */
function frame(): void {
  requestAnimationFrame(frame);

  try {
    const dt = clock.delta();
    if (game.state === 'menu') updateMenuCamera(dt);
    else update(dt);
    if (cadre.avantRendu()) renderer.render(scene, camera);
  } catch (error) {
    errorCount++;
    if (errorCount <= MAX_REPORTED_ERRORS) {
      console.error('[Wolfenstom3D] Erreur dans la boucle de jeu :', error);
    }
    if (errorCount === MAX_REPORTED_ERRORS) {
      showFatalError('Une erreur interne empeche le jeu de continuer normalement.');
    }
  }
}

/** Demarre la boucle de rendu. */
export function startLoop(): void {
  frame();
}
