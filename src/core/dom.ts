/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                               core/dom.ts  */
/*                                                                            */
/*   Point de contact unique avec le markup de index.html. Tout identifiant   */
/*   HTML utilise par le jeu est resolu ici, une fois, et signale clairement   */
/*   s'il a disparu du document.                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/** Elements introuvables au chargement, signales une fois a la console. */
const missing: string[] = [];

/**
 * Resout un element attendu. Renvoie un element detache plutot que `null` si
 * l'identifiant a disparu : le jeu continue de tourner en mode degrade au lieu
 * de planter au premier acces, et le probleme reste visible en console.
 */
export function requireEl<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (el) return el as T;
  missing.push(id);
  return document.createElement('div') as unknown as T;
}

/** Cache des elements d'interface, resolus au chargement du module. */
export const DOM = {
  healthFill: requireEl('hud-health-fill'),
  healthText: requireEl('hud-health-text'),
  ammoCurrent: requireEl('hud-ammo-current'),
  ammoMax: requireEl('hud-ammo-max'),
  score: requireEl('hud-score'),
  level: requireEl('hud-level'),
  timer: requireEl('hud-timer'),
  keys: requireEl('hud-keys'),
  staminaFill: requireEl('hud-stamina-fill'),
  lowHealth: requireEl('low-health-overlay'),
  dashFill: requireEl('hud-dash-fill'),
  combo: requireEl('hud-combo'),
  weaponName: requireEl('hud-weapon-name'),
  hitMarker: requireEl('hit-marker'),
  hitMarkerLines: document.querySelectorAll<HTMLElement>('#hit-marker .hm-line'),
  damageFlash: requireEl('damage-flash'),
  messageDisplay: requireEl('message-display'),
  interactHint: requireEl('interact-hint'),
  briefing: requireEl('briefing-screen'),
  hud: requireEl('hud'),
  splash: requireEl('splash-screen'),
  death: requireEl('death-screen'),
  deathChiffre: requireEl('death-chiffre'),
  deathStats: requireEl('death-stats'),
  deathAnnonce: requireEl('death-annonce'),
  deathCompare: requireEl('death-compare'),
  deathRunStats: requireEl('death-run-stats'),
  levelComplete: requireEl('level-complete-screen'),
  levelChiffre: requireEl('level-chiffre'),
  levelStats: requireEl('level-stats'),
  win: requireEl('win-screen'),
  winChiffre: requireEl('win-chiffre'),
  winStats: requireEl('win-stats'),
  winAnnonce: requireEl('win-annonce'),
  winRunStats: requireEl('run-stats'),
  pause: requireEl('pause-screen'),
  pauseLevel: requireEl('pause-level'),
  pauseSeed: requireEl('pause-seed'),
  upgrade: requireEl('upgrade-screen'),
  upgradeChoices: requireEl('upgrade-choices'),
  weaponSwap: requireEl('weapon-swap-screen'),
  swapCurrentName: requireEl('swap-current-name'),
  swapNewName: requireEl('swap-new-name'),
  swapCurrentStats: requireEl('swap-current-stats'),
  swapNewStats: requireEl('swap-new-stats'),
  killFeed: requireEl('kill-feed'),
  damageIndicators: requireEl('damage-indicators'),
  levelTransition: requireEl('level-transition'),
  levelTransitionLabel: requireEl('level-transition-label'),
  leaderboardPanel: requireEl('leaderboard-panel'),
  leaderboardEntries: requireEl('leaderboard-entries'),
  continueBtn: requireEl('btn-continue'),
  seedPanel: requireEl('seed-panel'),
  seedInput: requireEl<HTMLInputElement>('seed-input'),
  controlsInfo: requireEl('controls-info'),
  reduceMotionState: requireEl('reduce-motion-state'),
  minimap: requireEl<HTMLCanvasElement>('minimap'),
  canvas: requireEl<HTMLCanvasElement>('game-canvas'),
};

/** Tous les ecrans superposables, pour les masquer d'un seul geste. */
const SCREENS = [
  DOM.death, DOM.win, DOM.pause, DOM.levelComplete,
  DOM.upgrade, DOM.briefing, DOM.weaponSwap,
];

/** Masque tous les ecrans de menu et de fin de niveau. */
export function hideAllScreens(): void {
  for (const screen of SCREENS) screen.style.display = 'none';
  DOM.leaderboardPanel.style.display = 'none';
}

if (missing.length > 0) {
  console.error('[Wolfenstom3D] Elements introuvables dans index.html :', missing.join(', '));
}
