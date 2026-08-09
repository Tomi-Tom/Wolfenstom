import * as THREE from 'three';
import { generateMap } from './mapgen';

function randomInt(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }

// ═══════════════════════════════════════════
// SECTION: CONFIG
// ═══════════════════════════════════════════
const CFG = {
  TILE: 4,
  MOVE_SPEED: 8,
  SPRINT_MULT: 1.5,
  MOUSE_SENS: 0.002,
  PLAYER_RADIUS: 0.4,
  PLAYER_HEIGHT: 1.6,
  // DEAD CODE — GRAVITY is never read anywhere; no jump/fall mechanic uses it.
  GRAVITY: 20,
  MAX_HEALTH: 100,
  FOG_DENSITY: 0.032,
  ENEMY_SIGHT_RANGE: 15,
  ENEMY_ATTACK_RANGE: 12,
  MINIMAP_SCALE: 6,
  COLORS: {
    void: 0x0a0705,
    abyss: 0x120e08,
    coal: 0x1e1610,
    brass: 0xc8922a,
    gold: 0xe8b84b,
    burnished: 0xf5d07a,
    copper: 0x9b5e2a,
    ember: 0xff6b1a,
  }
};

const WEAPONS = [
  {
    name: 'AETHER PISTOL', fireRate: 0.4, damage: 25, ammoMax: 12, ammoUse: 1,
    spread: 0.02, range: 50, auto: false, type: 'hitscan'
  },
  {
    name: 'STEAM REPEATER', fireRate: 0.08, damage: 10, ammoMax: 60, ammoUse: 1,
    spread: 0.06, range: 40, auto: true, type: 'hitscan'
  },
  {
    name: 'VOID CANNON', fireRate: 1.2, damage: 80, ammoMax: 5, ammoUse: 1,
    spread: 0.0, range: 60, auto: false, type: 'projectile'
  },
];

// Snapshots of pristine values, used by initGameState to undo per-run upgrade
// mutations applied directly to the WEAPONS and CFG globals (see ALL_UPGRADES).
// Shallow clone is safe: weapon defs and the mutated CFG fields (MAX_HEALTH,
// MOVE_SPEED) are flat primitives; CFG.COLORS is never mutated by any upgrade.
const ORIG_WEAPONS = WEAPONS.map(w => ({ ...w }));
const ORIG_CFG = { ...CFG };

// ═══════════════════════════════════════════
// SECTION: BIOMES
// ═══════════════════════════════════════════
const BIOMES = [
  { name: 'Foundry', fog: 0x0a0402, ambient: 0x9a5a28, ambientI: 0.9, lamp: 0xe8a030, wallTint: '#1e1610', floorTint: '#15100a', fogDensity: 0.030 },
  { name: 'Laboratory', fog: 0x020408, ambient: 0x4a6a9a, ambientI: 1.0, lamp: 0x5588cc, wallTint: '#101820', floorTint: '#0a1018', fogDensity: 0.022 },
  { name: 'Catacombs', fog: 0x040802, ambient: 0x4a8a3a, ambientI: 0.7, lamp: 0x44aa44, wallTint: '#121a10', floorTint: '#0a120a', fogDensity: 0.028 },
  { name: 'Void', fog: 0x060208, ambient: 0x6a3a8a, ambientI: 0.8, lamp: 0x8844cc, wallTint: '#14101a', floorTint: '#0c0a14', fogDensity: 0.038 },
  { name: 'Inferno', fog: 0x0a0200, ambient: 0xaa4420, ambientI: 1.1, lamp: 0xff6622, wallTint: '#1a0e08', floorTint: '#120a06', fogDensity: 0.035 },
  { name: 'Abyss', fog: 0x020202, ambient: 0x505050, ambientI: 0.5, lamp: 0x888888, wallTint: '#101010', floorTint: '#0a0a0a', fogDensity: 0.045 },
];

function getBiome(level) {
  const biomeIdx = Math.floor(level / 5) % BIOMES.length;
  return BIOMES[biomeIdx];
}

const BIOME_DECOR_CONFIG = {
  Foundry:    { decorTypes: ['pipe', 'gear', 'plate', 'vent', 'gauge', 'valve', 'poster'], density: 0.025, particleColor: 0xff6622, particleType: 'embers', maxDecor: 100 },
  Laboratory: { decorTypes: ['pipe', 'gear', 'plate', 'vent', 'screen', 'cable', 'gauge'], density: 0.022, particleColor: 0x5588cc, particleType: 'dust', maxDecor: 90 },
  Catacombs:  { decorTypes: ['chain', 'plate', 'skull', 'poster', 'vent', 'hook'],         density: 0.020, particleColor: 0x44aa44, particleType: 'spores', maxDecor: 80 },
  Void:       { decorTypes: ['crystal', 'chain', 'cable', 'plate', 'poster'],              density: 0.020, particleColor: 0x8844cc, particleType: 'crystal_float', maxDecor: 80 },
  Inferno:    { decorTypes: ['pipe', 'chain', 'plate', 'vent', 'valve', 'hook'],           density: 0.024, particleColor: 0xff4400, particleType: 'embers_heavy', maxDecor: 90 },
  Abyss:      { decorTypes: ['chain', 'plate', 'poster', 'cable'],                         density: 0.012, particleColor: 0x888888, particleType: 'sparse_dust', maxDecor: 45 },
};

// ═══════════════════════════════════════════
// SECTION: MAP DATA
// ═══════════════════════════════════════════
// Legend: 0=empty, 1=wall, 2=door, 3=locked door(gold key), 4=exit
const HANDCRAFTED = {
  0: { // Level 1
    width: 20, height: 20,
    grid: [
      1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
      1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,2,0,0,0,0,0,0,0,2,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,1,1,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,1,1,0,0,0,1,1,2,1,1,1,
      1,1,1,2,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,1,
      1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
      1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,2,1,1,
      1,0,0,0,0,0,1,1,1,1,1,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,1,
      1,1,1,2,1,1,1,0,0,0,2,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,1,1,1,1,1,2,1,1,1,1,3,1,1,
      1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
      1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,
      1,0,0,0,0,0,1,1,1,1,0,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,1,0,0,0,0,1,0,0,0,0,1,
      1,0,0,0,0,0,1,0,0,1,1,1,1,1,1,0,0,4,0,1,
      1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
    ],
    playerStart: { x: 3, y: 3, angle: Math.PI * 0.75 },
    entities: [
      { type:'enemy', subtype:0, x:8, y:3 },
      { type:'enemy', subtype:0, x:4, y:8 },
      { type:'enemy', subtype:1, x:12, y:7 },
      { type:'enemy', subtype:0, x:8, y:11 },
      { type:'enemy', subtype:1, x:16, y:7 },
      { type:'enemy', subtype:2, x:16, y:15 },
      { type:'health', x:3, y:12 },
      { type:'health', x:15, y:2 },
      { type:'ammo', x:5, y:1 },
      { type:'ammo', x:12, y:14 },
      { type:'weapon', weaponId:1, x:3, y:7 },
      { type:'key', x:3, y:15 },
    ]
  }
};

const MAX_LEVEL = 30;

function getMap(level) {
  if (HANDCRAFTED[level]) {
    // Wrap handcrafted in multi-floor format
    const m = HANDCRAFTED[level];
    return { numFloors: 1, currentFloor: 0, floors: [{ ...m, stairUp: null, stairDown: null }] };
  }
  return generateMap(level, game.weaponsDropped || []);
}

// ═══════════════════════════════════════════
// SECTION: GAME STATE
// ═══════════════════════════════════════════
let frameNow = 0;

const game: Record<string, any> = {
  state: 'menu',
  level: 0,
  score: 0,
  timer: 0,
  totalTimer: 0,
  kills: 0,
  totalKills: 0,
  weaponsDropped: [] as number[],
};

const player = {
  x: 0, y: 0, z: 0,
  // DEAD CODE — player.vz is never read or written; vertical movement is not simulated.
  vz: 0,
  angle: 0, pitch: 0,
  health: CFG.MAX_HEALTH,
  weapons: [true, false, false],
  currentWeapon: 0,
  ammo: [12, 0, 0],
  keys: 0,
  bobPhase: 0,
  bobActive: false,
  shooting: false,
  shootTimer: 0,
  canShoot: true,
  stamina: 100,
  sprinting: false,
  dashCooldown: 0,
  dashTimer: 0,
  dashDirX: 0,
  dashDirZ: 0,
};

// ═══════════════════════════════════════════
// SECTION: SCREEN SHAKE
// ═══════════════════════════════════════════
let screenShake = { intensity: 0, duration: 0, timer: 0 };
// V5: low-pass-smoothed tremor targets so the camera shake breathes at ~3Hz
// instead of re-rolling white noise every frame (60Hz jitter). The smoothed
// tremX/tremY chase these targets via a lerp, and the targets are re-rolled on
// a throttle (tremRetimer), giving a calmer, less nervous shake.
let tremTargetX = 0, tremTargetY = 0, tremRetimer = 0;

// Reduce Motion: disables the horror tremor, screen shake, lamp flicker,
// blackouts, and the death-screen glitch animation. These effects flash/
// shake above the 3 Hz photosensitive threshold and are unsafe for some
// players. Initialised from the OS preference (prefers-reduced-motion) and
// the user's last choice in localStorage; toggled from the pause menu.
let reduceMotion = (() => {
  try {
    const stored = localStorage.getItem('wolfenstom3d.reduceMotion');
    if (stored !== null) return stored === '1';
  } catch { /* localStorage may be unavailable */ }
  return typeof window !== 'undefined' && window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
})();
function setReduceMotion(on: boolean) {
  reduceMotion = on;
  try { localStorage.setItem('wolfenstom3d.reduceMotion', on ? '1' : '0'); } catch { /* ignore */ }
  // Two classes drive the death-screen glitch CSS:
  //  - body.reduce-motion: user has Reduce Motion ON -> disable the glitch outright.
  //  - body.reduce-motion-off: user has EXPLICITLY turned Reduce Motion OFF -> this
  //    class lets the @media (prefers-reduced-motion: reduce) rule re-enable the glitch
  //    even when the OS asks for reduced motion. V4-9: previously this class was never
  //    toggled, so OS-pref users couldn't override their OS setting from the game.
  document.body.classList.toggle('reduce-motion', on);
  document.body.classList.toggle('reduce-motion-off', !on);
}

function triggerShake(intensity, duration) {
  // Respect Reduce Motion — skip shake entirely when reduced.
  if (reduceMotion) return;
  screenShake.intensity = Math.max(screenShake.intensity, intensity);
  screenShake.duration = Math.max(screenShake.duration, duration);
  screenShake.timer = screenShake.duration;
}

// ═══════════════════════════════════════════
// SECTION: SCORE COMBO SYSTEM
// ═══════════════════════════════════════════
let combo = { count: 0, timer: 0, multiplier: 1 };

function addKillScore(baseScore) {
  combo.count++;
  combo.timer = 3.0 + (game.comboTimerBonus || 0);
  combo.multiplier = Math.min(combo.count, 5); // x1 to x5
  const points = baseScore * combo.multiplier;
  game.score += points;
  if (combo.multiplier >= 2) showMessage('COMBO x' + combo.multiplier + ' +' + points);
  if (combo.multiplier > (game.bestCombo || 0)) game.bestCombo = combo.multiplier;
  return points;
}

function updateCombo(dt) {
  if (combo.timer > 0) {
    combo.timer -= dt;
    if (combo.timer <= 0) { combo.count = 0; combo.multiplier = 1; }
  }
}

let enemies = [];
let pickups = [];
let projectiles = [];
let particles = [];
let doors = [];
let currentMap = null;
let currentMapData = null; // multi-floor map data
let currentFloor = 0;

// ═══════════════════════════════════════════
// SECTION: MENU BACKGROUND STATE
// ═══════════════════════════════════════════
let menuWalkable: { x: number, z: number }[] = [];
let menuCameraState = {
  current: new THREE.Vector3(),
  target: new THREE.Vector3(),
  currentLook: new THREE.Vector3(),
  targetLook: new THREE.Vector3(),
  progress: 1,
  speed: 0.15,
};

const inputKeys = {};
let mouseDown = false;
let pointerLocked = false;

// ═══════════════════════════════════════════
// SECTION: THREE.JS SETUP
// ═══════════════════════════════════════════
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

// WebGL availability check — bail out gracefully with a user-friendly message
// instead of a silent black screen if the browser/context cannot be created.
function showFatalError(message: string) {
  const splash = document.getElementById('splash-screen');
  if (splash) {
    splash.style.display = 'flex';
    const titleEl = splash.querySelector('.title, h1, h2') as HTMLElement | null;
    const body = document.createElement('div');
    body.style.cssText = 'color:#ff6b1a;font-size:18px;margin-top:24px;text-align:center;font-family:monospace;max-width:90%;';
    body.textContent = message;
    if (titleEl && titleEl.parentNode) titleEl.parentNode.insertBefore(body, titleEl.nextSibling);
    else splash.appendChild(body);
  }
  // Also log for diagnostics
  console.error('[Wolfenstom3D] Fatal:', message);
}

let renderer: THREE.WebGLRenderer;
try {
  const testCtx = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
  if (!testCtx) {
    showFatalError('WebGL is not available in this browser. Please enable WebGL or use a modern browser with hardware acceleration.');
    // Stop further execution of the game script by throwing into a guard below.
    // We can't `return` at module top-level, so we use a flag.
    (document.body as any).__wolfenstomFatal = true;
  } else {
    // Release the test context so three.js can create its own.
    const loseExt = (testCtx as any).getExtension && (testCtx as any).getExtension('WEBGL_lose_context');
    if (loseExt && loseExt.loseContext) loseExt.loseContext();
  }
} catch (e) {
  showFatalError('Failed to probe WebGL context: ' + (e as Error).message);
  (document.body as any).__wolfenstomFatal = true;
}

if ((document.body as any).__wolfenstomFatal) {
  // Skip renderer creation; the rest of the module references renderer/camera/scene,
  // so we create inert placeholders to avoid throwing on property access.
  renderer = { setSize() {}, setPixelRatio() {}, render() {}, dispose() {}, capabilities: { getMaxAnisotropy: () => 1 } } as any;
} else {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 2.0;
  } catch (e) {
    showFatalError('Failed to create WebGL renderer: ' + (e as Error).message);
    renderer = { setSize() {}, setPixelRatio() {}, render() {}, dispose() {}, capabilities: { getMaxAnisotropy: () => 1 } } as any;
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(CFG.COLORS.abyss);
scene.fog = new THREE.FogExp2(0x0a0402, CFG.FOG_DENSITY);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);

const clock = new THREE.Clock();

// ═══════════════════════════════════════════
// SECTION: DOM ELEMENT CACHE
// ═══════════════════════════════════════════
const DOM = {
  healthFill: document.getElementById('hud-health-fill')!,
  healthText: document.getElementById('hud-health-text')!,
  ammoCurrent: document.getElementById('hud-ammo-current')!,
  ammoMax: document.getElementById('hud-ammo-max')!,
  score: document.getElementById('hud-score')!,
  level: document.getElementById('hud-level')!,
  timer: document.getElementById('hud-timer')!,
  keys: document.getElementById('hud-keys')!,
  staminaFill: document.getElementById('hud-stamina-fill')!,
  lowHealth: document.getElementById('low-health-overlay')!,
  dashFill: document.getElementById('hud-dash-fill')!,
  combo: document.getElementById('hud-combo')!,
  weaponName: document.getElementById('hud-weapon-name')!,
  hitMarker: document.getElementById('hit-marker')!,
  hitMarkerLines: document.querySelectorAll<HTMLElement>('#hit-marker .hm-line'),
  damageFlash: document.getElementById('damage-flash')!,
  messageDisplay: document.getElementById('message-display')!,
  interactHint: document.getElementById('interact-hint')!,
  briefing: document.getElementById('briefing-screen')!,
  hud: document.getElementById('hud')!,
  splash: document.getElementById('splash-screen')!,
  death: document.getElementById('death-screen')!,
  deathStats: document.getElementById('death-stats')!,
  levelComplete: document.getElementById('level-complete-screen')!,
  levelStats: document.getElementById('level-stats')!,
  win: document.getElementById('win-screen')!,
  winStats: document.getElementById('win-stats')!,
  pause: document.getElementById('pause-screen')!,
  pauseLevel: document.getElementById('pause-level')!,
  upgrade: document.getElementById('upgrade-screen')!,
  upgradeChoices: document.getElementById('upgrade-choices')!,
  weaponSwap: document.getElementById('weapon-swap-screen')!,
};

// ═══════════════════════════════════════════
// SECTION: PROCEDURAL TEXTURES
// ═══════════════════════════════════════════
function createTexture(drawFunc, w, h) {
  const c = document.createElement('canvas');
  c.width = w || 512; c.height = h || 512;
  const ctx = c.getContext('2d');
  drawFunc(ctx, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const wallTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#1e1610';
  ctx.fillRect(0, 0, w, h);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const bw = w / 4, bh = h / 8;
      const ox = (row % 2) * bw * 0.5;
      const x = col * bw + ox, y = row * bh;
      ctx.strokeStyle = '#15100a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, bw, bh);
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 40 : 20},${Math.random() > 0.5 ? 30 : 15},${Math.random() > 0.5 ? 20 : 10},0.3)`;
        ctx.fillRect(x + Math.random() * bw, y + Math.random() * bh, 2, 2);
      }
    }
  }
  const pipeY = h * 0.5;
  ctx.fillStyle = '#9b5e2a';
  ctx.fillRect(0, pipeY - 4, w, 8);
  ctx.fillStyle = '#c8922a';
  ctx.fillRect(0, pipeY - 3, w, 2);
  const rivetPositions = [[w * 0.1, h * 0.15], [w * 0.9, h * 0.15], [w * 0.1, h * 0.85], [w * 0.9, h * 0.85], [w * 0.5, h * 0.5 - 12], [w * 0.5, h * 0.5 + 12]];
  rivetPositions.forEach(([rx, ry]) => {
    ctx.beginPath(); ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c8922a'; ctx.fill();
    ctx.beginPath(); ctx.arc(rx - 1, ry - 1, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f5d07a'; ctx.fill();
  });
}, 512, 512);

const floorTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#15100a';
  ctx.fillRect(0, 0, w, h);
  const hexSize = 20;
  const hexH = hexSize * Math.sqrt(3);
  for (let row = -1; row < h / hexH + 1; row++) {
    for (let col = -1; col < w / (hexSize * 1.5) + 1; col++) {
      const cx = col * hexSize * 1.5;
      const cy = row * hexH + (col % 2) * hexH / 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = Math.PI / 180 * (60 * i - 30);
        const px = cx + hexSize * Math.cos(angle);
        const py = cy + hexSize * Math.sin(angle);
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath();
      const shade = 18 + Math.random() * 8;
      ctx.fillStyle = `rgb(${shade + 4},${shade},${shade - 4})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,146,42,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}, 512, 512);

const ceilingTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#120e08';
  ctx.fillRect(0, 0, w, h);
  function drawGear(cx, cy, outerR, innerR, teeth) {
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + r * Math.cos(a);
      const py = cy + r * Math.sin(a);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(155,94,42,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200,146,42,0.15)';
    ctx.stroke();
  }
  const spacing = 64;
  for (let y = 0; y < h + spacing; y += spacing) {
    for (let x = 0; x < w + spacing; x += spacing) {
      drawGear(x, y, 25, 18, 12);
    }
  }
}, 512, 512);

const doorTexture = createTexture((ctx, w, h) => {
  ctx.fillStyle = '#1a1208';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c8922a'; ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = '#9b5e2a'; ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h / 2 - 30);
  ctx.strokeRect(20, h / 2 + 10, w - 40, h / 2 - 30);
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#e8b84b'; ctx.fill();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#f5d07a'; ctx.fill();
  [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]].forEach(([rx, ry]) => {
    ctx.beginPath(); ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c8922a'; ctx.fill();
  });
}, 512, 512);

// ═══════════════════════════════════════════
// SECTION: MATERIALS
// ═══════════════════════════════════════════
const wallMat = new THREE.MeshLambertMaterial({ map: wallTexture });
const doorMat = new THREE.MeshLambertMaterial({ map: doorTexture });
const exitMat = new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass, emissive: CFG.COLORS.brass, emissiveIntensity: 0.5 });

// ═══════════════════════════════════════════
// SECTION: AUDIO ENGINE
// ═══════════════════════════════════════════
const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
// Master chain: masterGain -> compressor -> destination (prevents clipping, tames peaks)
const masterGain = audioCtx.createGain();
masterGain.gain.value = 0.7;
const compressor = audioCtx.createDynamicsCompressor();
masterGain.connect(compressor);
compressor.connect(audioCtx.destination);

function playSound(type) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;
  switch (type) {
    case 'pistol': {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(100, now + 0.1);
      filter.type = 'bandpass'; filter.frequency.value = 2000; filter.Q.value = 2;
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(filter).connect(gain).connect(masterGain);
      osc.onended = () => { osc.disconnect(); filter.disconnect(); gain.disconnect(); };
      osc.start(now); osc.stop(now + 0.15);
      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(3200, now);
      osc2.frequency.exponentialRampToValueAtTime(1200, now + 0.08);
      gain2.gain.setValueAtTime(0.15, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc2.connect(gain2).connect(masterGain);
      osc2.onended = () => { osc2.disconnect(); gain2.disconnect(); };
      osc2.start(now); osc2.stop(now + 0.1);
      break;
    }
    case 'repeater': {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(400 + Math.random() * 200, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.06);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain).connect(masterGain);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now); osc.stop(now + 0.06);
      break;
    }
    case 'cannon': {
      const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.5, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.15));
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 300;
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      src.connect(filter).connect(gain).connect(masterGain);
      src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); };
      src.start(now); src.stop(now + 0.5);
      break;
    }
    case 'footstep': {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(80 + Math.random() * 30, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain).connect(masterGain);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now); osc.stop(now + 0.08);
      break;
    }
    case 'enemy_death': {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.5);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain).connect(masterGain);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now); osc.stop(now + 0.5);
      const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.4, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.15));
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const f = audioCtx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      src.connect(f).connect(g).connect(masterGain);
      src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
      src.start(now); src.stop(now + 0.4);
      break;
    }
    case 'door': {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(60, now);
      osc.frequency.setValueAtTime(80, now + 0.1);
      osc.frequency.setValueAtTime(50, now + 0.2);
      osc.frequency.setValueAtTime(70, now + 0.3);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain).connect(masterGain);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now); osc.stop(now + 0.4);
      break;
    }
    case 'pickup': {
      [440, 554, 659, 880].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + i * 0.08);
        gain.gain.linearRampToValueAtTime(0.12, now + i * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.15);
        osc.connect(gain).connect(masterGain);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
        osc.start(now + i * 0.08); osc.stop(now + i * 0.08 + 0.15);
      });
      break;
    }
    case 'hit': {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(50, now + 0.1);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(masterGain);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(now); osc.stop(now + 0.1);
      break;
    }
    case 'headshot': {
      // Sharp metallic crack + high ping
      const osc1 = audioCtx.createOscillator();
      const g1 = audioCtx.createGain();
      osc1.type = 'square';
      osc1.frequency.setValueAtTime(1800, now);
      osc1.frequency.exponentialRampToValueAtTime(200, now + 0.08);
      g1.gain.setValueAtTime(0.35, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc1.connect(g1).connect(masterGain);
      osc1.onended = () => { osc1.disconnect(); g1.disconnect(); };
      osc1.start(now); osc1.stop(now + 0.1);
      // Satisfying high ping
      const osc2 = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(4000, now);
      osc2.frequency.exponentialRampToValueAtTime(2000, now + 0.15);
      g2.gain.setValueAtTime(0.2, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc2.connect(g2).connect(masterGain);
      osc2.onended = () => { osc2.disconnect(); g2.disconnect(); };
      osc2.start(now); osc2.stop(now + 0.2);
      // Low crunch
      const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.12, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.04));
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const g3 = audioCtx.createGain();
      g3.gain.setValueAtTime(0.25, now);
      g3.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(g3).connect(masterGain);
      src.onended = () => { src.disconnect(); g3.disconnect(); };
      src.start(now); src.stop(now + 0.12);
      break;
    }
    case 'enemy_alert': {
      // Steam burst + metallic clang — enemy spotted player
      const noise = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.15, audioCtx.sampleRate);
      const nd = noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.05));
      const ns = audioCtx.createBufferSource(); ns.buffer = noise;
      const nf = audioCtx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 2000;
      const ng = audioCtx.createGain(); ng.gain.setValueAtTime(0.08, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      ns.connect(nf).connect(ng).connect(masterGain);
      ns.onended = () => { ns.disconnect(); nf.disconnect(); ng.disconnect(); };
      ns.start(now); ns.stop(now + 0.15);
      // Clang
      const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(1200, now); osc.frequency.exponentialRampToValueAtTime(400, now + 0.1);
      g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g).connect(masterGain);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
      osc.start(now); osc.stop(now + 0.12);
      break;
    }
    case 'enemy_shoot': {
      // Enemy gunshot — distant, muffled
      const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(300, now); osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);
      g.gain.setValueAtTime(0.07, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g).connect(masterGain);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
      osc.start(now); osc.stop(now + 0.1);
      break;
    }
    case 'enemy_step': {
      // Heavy metallic footstep
      const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(50 + Math.random() * 20, now);
      osc.frequency.exponentialRampToValueAtTime(25, now + 0.06);
      g.gain.setValueAtTime(0.04, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g).connect(masterGain);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
      osc.start(now); osc.stop(now + 0.06);
      break;
    }
  }
}

let ambientIntervals = [];
let ambientActive = false;
function stopAmbient() {
  ambientActive = false;
  ambientIntervals.forEach(id => { clearTimeout(id); clearInterval(id); });
  ambientIntervals = [];
}

// F-21/N6/C3: track game-relevant timeouts so they can be cancelled on
// clearLevel/death/restart. Without this, barrel chain timers, arena wave
// spawns, and fadeTransition callbacks fire after the level/state they
// reference has been torn down — spawning ghost enemies on the death screen,
// exploding barrels post-clear, or building a level after death.
const gameTimeouts: Set<ReturnType<typeof setTimeout>> = new Set();
function gameTimeout(fn: () => void, ms: number) {
  const id = setTimeout(() => { gameTimeouts.delete(id); fn(); }, ms);
  gameTimeouts.add(id);
  return id;
}
function clearGameTimeouts() {
  gameTimeouts.forEach(id => clearTimeout(id));
  gameTimeouts.clear();
}
function startAmbient(biomeName?: string) {
  stopAmbient();
  ambientActive = true;

  // Deep drone layer — constant unsettling hum
  ambientIntervals.push(setInterval(() => {
    // N5: only play the drone while actively playing — not while paused. The
    // interval keeps running (cheap), but skips scheduling oscillators so the
    // drone falls silent during pause and resumes naturally after resume.
    if (game.state !== 'playing') return;
    const now = audioCtx.currentTime;

    // Ominous low drone
    const drone = audioCtx.createOscillator();
    const droneGain = audioCtx.createGain();
    drone.type = 'sine';
    drone.frequency.value = 28 + Math.random() * 8;
    droneGain.gain.setValueAtTime(0.06, now);
    droneGain.gain.linearRampToValueAtTime(0.08, now + 1.5);
    droneGain.gain.linearRampToValueAtTime(0.0, now + 3);
    drone.connect(droneGain).connect(masterGain);
    drone.onended = () => { drone.disconnect(); droneGain.disconnect(); };
    drone.start(now); drone.stop(now + 3);

    // Dissonant overtone
    const over = audioCtx.createOscillator();
    const overGain = audioCtx.createGain();
    over.type = 'sine';
    over.frequency.value = 55 + Math.random() * 5;
    overGain.gain.setValueAtTime(0.0, now + 0.5);
    overGain.gain.linearRampToValueAtTime(0.03, now + 1.5);
    overGain.gain.linearRampToValueAtTime(0.0, now + 3);
    over.connect(overGain).connect(masterGain);
    over.onended = () => { over.disconnect(); overGain.disconnect(); };
    over.start(now + 0.5); over.stop(now + 3);
  }, 3000));

  // Random horror events — metallic clangs, distant whispers, steam bursts
  ambientIntervals.push(setInterval(() => {
    if (game.state !== 'playing') return;
    const now = audioCtx.currentTime;
    const roll = Math.random();

    if (roll < 0.3) {
      // Distant metallic clang
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(800 + Math.random() * 600, now);
      osc.frequency.exponentialRampToValueAtTime(100, now + 0.3);
      g.gain.setValueAtTime(0.04, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(g).connect(masterGain);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
      osc.start(now); osc.stop(now + 0.4);
    } else if (roll < 0.5) {
      // Breathy whisper / wind
      const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 1.5, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.6));
      }
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const f = audioCtx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 600 + Math.random() * 400; f.Q.value = 5;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.0, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.3);
      g.gain.linearRampToValueAtTime(0.0, now + 1.5);
      src.connect(f).connect(g).connect(masterGain);
      src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
      src.start(now); src.stop(now + 1.5);
    } else if (roll < 0.65) {
      // Steam pipe burst
      const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.6, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.2));
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const f = audioCtx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 2000;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      src.connect(f).connect(g).connect(masterGain);
      src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
      src.start(now); src.stop(now + 0.6);
    }
    // else: silence — the absence of sound is also scary
  }, 4000 + Math.random() * 6000));

  // Biome-specific ambient events — recursive setTimeout so delay re-randomizes each tick.
  // Slot index in ambientIntervals is fixed; we overwrite it with the latest timeout id each tick
  // so stopAmbient can cancel the pending timeout.
  const biomeSlotIdx = ambientIntervals.length;
  ambientIntervals.push(null as any); // placeholder, overwritten below
  const scheduleBiome = () => {
    if (!ambientActive) return;
    const delay = 3000 + Math.random() * 4000;
    const id = setTimeout(() => {
      if (!ambientActive) return;
      if (game.state !== 'playing') { scheduleBiome(); return; }
      const now = audioCtx.currentTime;
      const bio = biomeName || 'Foundry';

      if (bio === 'Catacombs') {
        // Water drip
        if (Math.random() < 0.6) {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(2000 + Math.random() * 1000, now);
          osc.frequency.exponentialRampToValueAtTime(800, now + 0.05);
          g.gain.setValueAtTime(0.03, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          osc.connect(g).connect(masterGain);
          osc.onended = () => { osc.disconnect(); g.disconnect(); };
          osc.start(now); osc.stop(now + 0.1);
        }
      } else if (bio === 'Laboratory') {
        // Electrical buzz
        if (Math.random() < 0.4) {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.value = 60 + Math.random() * 20;
          g.gain.setValueAtTime(0.02, now);
          g.gain.linearRampToValueAtTime(0.04, now + 0.3);
          g.gain.linearRampToValueAtTime(0, now + 0.8);
          osc.connect(g).connect(masterGain);
          osc.onended = () => { osc.disconnect(); g.disconnect(); };
          osc.start(now); osc.stop(now + 0.8);
        }
      } else if (bio === 'Void') {
        // Ethereal sweep
        if (Math.random() < 0.3) {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(200 + Math.random() * 200, now);
          osc.frequency.linearRampToValueAtTime(800 + Math.random() * 400, now + 1.5);
          g.gain.setValueAtTime(0.0, now);
          g.gain.linearRampToValueAtTime(0.03, now + 0.8);
          g.gain.linearRampToValueAtTime(0.0, now + 1.5);
          osc.connect(g).connect(masterGain);
          osc.onended = () => { osc.disconnect(); g.disconnect(); };
          osc.start(now); osc.stop(now + 1.5);
        }
      } else if (bio === 'Inferno') {
        // Deep rumble
        if (Math.random() < 0.5) {
          const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 1.0, audioCtx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.4));
          const src = audioCtx.createBufferSource(); src.buffer = buf;
          const f = audioCtx.createBiquadFilter();
          f.type = 'lowpass'; f.frequency.value = 200 + Math.random() * 100;
          const g = audioCtx.createGain();
          g.gain.setValueAtTime(0.04, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
          src.connect(f).connect(g).connect(masterGain);
          src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
          src.start(now); src.stop(now + 1.0);
        }
      } else if (bio === 'Abyss') {
        // Rare distant metal groan
        if (Math.random() < 0.15) {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(40 + Math.random() * 30, now);
          osc.frequency.linearRampToValueAtTime(20, now + 2.5);
          g.gain.setValueAtTime(0.0, now);
          g.gain.linearRampToValueAtTime(0.05, now + 1.0);
          g.gain.linearRampToValueAtTime(0.0, now + 2.5);
          osc.connect(g).connect(masterGain);
          osc.onended = () => { osc.disconnect(); g.disconnect(); };
          osc.start(now); osc.stop(now + 2.5);
        }
      }
      // Foundry uses existing default horror events
      scheduleBiome();
    }, delay);
    ambientIntervals[biomeSlotIdx] = id as any;
  };
  scheduleBiome();
}

// ═══════════════════════════════════════════
// SECTION: LEVEL BUILDER
// ═══════════════════════════════════════════
let wallMeshes = [];
let lampLights = [];

function clearLevel() {
  // Dispose geometries and materials to prevent memory leaks.
  // Fix C10: skip the GLOBAL shared materials (wallMat/doorMat/exitMat) and the
  // GLOBAL textures (wallTexture/doorTexture/floorTexture/ceilingTexture). The
  // previous code called .dispose() on them, destroying resources reused across
  // levels — walls/doors turned invisible or crashed on the next buildLevel.
  // Clones (e.g. wallMat.clone() whose .map === wallTexture, and
  // floorTexture.clone() whose material is created inline) are still disposed:
  // their material is not one of the globals, and their .map is not one of the
  // global textures.
  const globalMats = new Set([wallMat, doorMat, exitMat]);
  const globalTex = new Set([wallTexture, doorTexture, floorTexture, ceilingTexture]);
  scene.traverse((child: any) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();
      if (child.material && !globalMats.has(child.material)) {
        if (child.material.map && !globalTex.has(child.material.map)) child.material.map.dispose();
        child.material.dispose();
      }
    }
  });
  while (scene.children.length > 0) scene.remove(scene.children[0]);
  wallMeshes = [];
  lampLights = [];
  enemies = [];
  pickups = [];
  projectiles = [];
  particles = [];
  doors = [];
  barrels = [];
  furnitureObstacles = [];
  furnitureGrid.clear();
  wallDecorGears = [];
  wallDecorGauges = [];
  wallDecorScreens = [];
  wallDecorChains = [];
  impactDecals.forEach(d => { scene.remove(d.mesh); d.mesh.geometry.dispose(); d.mesh.material.dispose(); });
  impactDecals.length = 0;
  dmgIndicators.forEach(d => d.el.remove());
  dmgIndicators.length = 0;
  killFeedEntries.forEach(e => e.el.remove());
  killFeedEntries.length = 0;
  muzzleLight = null;
  // F-21/N6/N13/C3: cancel pending game timeouts (barrel chains, arena waves,
  // fadeTransition builds, blackouts) so they can't fire against the freshly
  // reset arrays/state and corrupt the new level.
  clearGameTimeouts();
}

function buildLevel(levelIdx: number, floorIdx?: number) {
  clearLevel();
  // Reuse existing mapData if switching floors within same level
  if (!currentMapData || (currentMapData as any)._levelIdx !== levelIdx) {
    const mapData = getMap(levelIdx);
    (mapData as any)._levelIdx = levelIdx;
    currentMapData = mapData;
  }
  currentFloor = floorIdx || 0;
  const map = currentMapData.floors[currentFloor];
  currentMap = map;
  currentMap._rooms = map.rooms || [];
  arenaState = { active: false, roomIdx: -1, wave: 0, totalWaves: 0, spawnQueue: [], msgTimer: 0, wavePending: false };
  const T = CFG.TILE;
  const W = map.width;
  const H = map.height;

  // Apply biome
  const biome = getBiome(levelIdx);
  // V5: per-biome fog density (Abyss opaque, Laboratory clear) instead of a
  // constant CFG.FOG_DENSITY for every biome.
  scene.fog = new THREE.FogExp2(biome.fog, biome.fogDensity);
  scene.background = new THREE.Color(biome.fog);
  scene.add(new THREE.AmbientLight(biome.ambient, biome.ambientI));
  // V5: apply the biome tints (wallTint/floorTint) — these were defined in BIOMES
  // but never used, so every biome shared the same neutral wall/floor/ceiling
  // textures and only the lighting differed. Cloning wallMat with a tinted .color
  // (MeshLambertMaterial multiplies map*color) gives 6 distinct palettes.
  const wallMatBiome = wallMat.clone();
  wallMatBiome.color = new THREE.Color(biome.wallTint);
  const ceilTint = new THREE.Color(biome.floorTint);

  // Floor
  const floorGeo = new THREE.PlaneGeometry(W * T, H * T);
  floorGeo.rotateX(-Math.PI / 2);
  const floorTex = floorTexture.clone();
  floorTex.repeat.set(W * 2, H * 2); floorTex.needsUpdate = true;
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ map: floorTex, color: new THREE.Color(biome.floorTint) }));
  floor.position.set(W * T / 2, 0, H * T / 2);
  scene.add(floor);

  // Ceiling
  const ceilGeo = new THREE.PlaneGeometry(W * T, H * T);
  ceilGeo.rotateX(Math.PI / 2);
  const ceilTex = ceilingTexture.clone();
  ceilTex.repeat.set(W * 2, H * 2); ceilTex.needsUpdate = true;
  const ceil = new THREE.Mesh(ceilGeo, new THREE.MeshLambertMaterial({ map: ceilTex, color: ceilTint }));
  ceil.position.set(W * T / 2, T, H * T / 2);
  scene.add(ceil);

  const wallGeo = new THREE.BoxGeometry(T, T, T);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cell = map.grid[y * W + x];
      if (cell === 0) continue;
      const wx = x * T + T / 2;
      const wz = y * T + T / 2;

      if (cell === 1) {
        const wall = new THREE.Mesh(wallGeo, wallMatBiome);
        wall.position.set(wx, T / 2, wz);
        scene.add(wall);
        wallMeshes.push(wall);
      } else if (cell === 2 || cell === 3) {
        const door = new THREE.Mesh(wallGeo, doorMat);
        door.position.set(wx, T / 2, wz);
        scene.add(door);
        doors.push({ mesh: door, x, y, locked: cell === 3, open: false, openTimer: 0, origY: T / 2 });
        wallMeshes.push(door);
      } else if (cell === 4) {
        const exitGeo = new THREE.BoxGeometry(T, T, T);
        const exit = new THREE.Mesh(exitGeo, exitMat);
        exit.position.set(wx, T / 2, wz);
        scene.add(exit);
        const frameGeo = new THREE.EdgesGeometry(exitGeo);
        const frame = new THREE.LineSegments(frameGeo, new THREE.LineBasicMaterial({ color: CFG.COLORS.burnished }));
        frame.position.copy(exit.position);
        scene.add(frame);
        const exitLight = new THREE.PointLight(CFG.COLORS.gold, 150, T * 5);
        exitLight.position.set(wx, T * 0.8, wz);
        scene.add(exitLight);
      } else if (cell === 5 || cell === 6) {
        // Stairs — glowing platform with arrow
        const isUp = cell === 5;
        const stairColor = isUp ? 0x44cc88 : 0xcc8844;
        const stairMat = new THREE.MeshBasicMaterial({ color: stairColor, transparent: true, opacity: 0.6 });
        const platform = new THREE.Mesh(new THREE.BoxGeometry(T * 0.8, 0.15, T * 0.8), stairMat);
        platform.position.set(wx, 0.08, wz);
        scene.add(platform);
        // Glowing pillar
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.3, T, 8),
          new THREE.MeshBasicMaterial({ color: stairColor, transparent: true, opacity: 0.15 })
        );
        pillar.position.set(wx, T / 2, wz);
        scene.add(pillar);
        // Arrow indicator (triangle pointing up or down)
        const arrowGeo = new THREE.ConeGeometry(0.3, 0.5, 4);
        const arrowMat = new THREE.MeshBasicMaterial({ color: stairColor });
        const arrow = new THREE.Mesh(arrowGeo, arrowMat);
        arrow.position.set(wx, isUp ? T * 0.75 : T * 0.25, wz);
        if (!isUp) arrow.rotation.x = Math.PI;
        scene.add(arrow);
        // Light
        const stairLight = new THREE.PointLight(stairColor, 60, T * 4);
        stairLight.position.set(wx, T * 0.5, wz);
        scene.add(stairLight);
      } else if (cell === 7) {
        // Secret wall — looks like normal wall but slightly different (one rivet missing)
        const secretWall = new THREE.Mesh(wallGeo, wallMatBiome.clone());
        secretWall.position.set(wx, T / 2, wz);
        scene.add(secretWall);
        wallMeshes.push(secretWall);
        doors.push({ mesh: secretWall, x, y, locked: false, open: false, openTimer: 0, origY: T / 2, secret: true });
      }
    }
  }

  // V5: corner decor — interior corners (empty tile with 2 orthogonal wall
  // neighbours forming an angle) get a vertical brass pipe or a dark I-beam
  // pillar. Gives flat corridors 3D structure without blocking movement (decor
  // sits flush against the corner). ~33% of corners + 1 pillar per big room.
  const cornerDecorGroup = new THREE.Group();
  const brassPipeMat = new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass });
  const jointMat = new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper });
  const ibeamMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
  const pipeGeo = new THREE.CylinderGeometry(0.06, 0.06, T, 8);
  const jointGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 6);
  const ibeamGeo = new THREE.BoxGeometry(0.15, T, 0.15);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (map.grid[y * W + x] !== 0) continue;
      const N = map.grid[(y - 1) * W + x] === 1;
      const S = map.grid[(y + 1) * W + x] === 1;
      const E = map.grid[y * W + (x + 1)] === 1;
      const Wd = map.grid[y * W + (x - 1)] === 1;
      // Find corner offset toward the two forming walls (if any)
      let cx = 0, cz = 0, isCorner = false;
      if (N && E) { cx = 0.42; cz = -0.42; isCorner = true; }
      else if (N && Wd) { cx = -0.42; cz = -0.42; isCorner = true; }
      else if (S && E) { cx = 0.42; cz = 0.42; isCorner = true; }
      else if (S && Wd) { cx = -0.42; cz = 0.42; isCorner = true; }
      if (!isCorner) continue;
      if (Math.random() > 0.33) continue;
      const px = x * T + T / 2 + cx * T;
      const pz = y * T + T / 2 + cz * T;
      // Brass pipe + joints every 0.5 units
      const pipe = new THREE.Mesh(pipeGeo, brassPipeMat);
      pipe.position.set(px, T / 2, pz);
      cornerDecorGroup.add(pipe);
      for (let jy = 0.25; jy < T; jy += 0.5) {
        const joint = new THREE.Mesh(jointGeo, jointMat);
        joint.position.set(px, jy, pz);
        cornerDecorGroup.add(joint);
      }
    }
  }
  // One I-beam pillar per big room (w>5 && h>5) for structural weight
  (currentMap._rooms || []).forEach((r: any) => {
    if (!r || r.w <= 5 || r.h <= 5) return;
    const px = (r.x + r.w * 0.5) * T;
    const pz = (r.y + r.h * 0.5) * T;
    const beam = new THREE.Mesh(ibeamGeo, ibeamMat);
    beam.position.set(px, T / 2, pz);
    cornerDecorGroup.add(beam);
  });
  scene.add(cornerDecorGroup);

  // V5: ceiling vents — 3-5 per level, emitting downward steam wisps for ambient
  // steampunk atmosphere (the genre's signature vapor). Reuses the pipe_steam
  // particle mechanic with a new `vent_steam` subtype (drifts DOWN from ceiling).
  const ventCount = 3 + Math.floor(Math.random() * 3);
  const ventGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 8);
  const ventMat = new THREE.MeshLambertMaterial({ color: 0x444444 });
  const steamMat = new THREE.MeshBasicMaterial({ color: 0xeeddcc, transparent: true, opacity: 0.18 });
  const steamGeo = new THREE.SphereGeometry(0.07, 4, 4);
  let ventsPlaced = 0;
  for (let attempts = 0; attempts < 40 && ventsPlaced < ventCount; attempts++) {
    const x = 1 + Math.floor(Math.random() * (W - 2));
    const y = 1 + Math.floor(Math.random() * (H - 2));
    if (map.grid[y * W + x] !== 0) continue;
    const px = x * T + T / 2;
    const pz = y * T + T / 2;
    const vent = new THREE.Mesh(ventGeo, ventMat);
    vent.position.set(px, T - 0.05, pz);
    scene.add(vent);
    const wisp = new THREE.Mesh(steamGeo, steamMat.clone());
    wisp.position.set(px, T - 0.1, pz);
    scene.add(wisp);
    particles.push({
      mesh: wisp, type: 'ambient', subtype: 'vent_steam',
      vx: (Math.random() - 0.5) * 0.02, vy: -0.05, vz: (Math.random() - 0.5) * 0.02,
      life: Infinity, baseY: T - 0.1
    });
    ventsPlaced++;
  }

  // Gas lamps
  const lampPositions = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (map.grid[y * W + x] !== 0) continue;
      const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      for (const [dx, dy] of dirs) {
        if (map.grid[(y + dy) * W + (x + dx)] === 1) {
          if ((x + y * 3) % 5 === 0) {
            lampPositions.push({ x: x * T + T / 2 - dx * T * 0.4, z: y * T + T / 2 - dy * T * 0.4 });
          }
          break;
        }
      }
    }
  }
  // Cap lamps at 40 for performance on large maps
  while (lampPositions.length > 20) {
    lampPositions.splice(Math.floor(Math.random() * lampPositions.length), 1);
  }
  lampPositions.forEach(pos => {
    // Assign lamp behavior: 65% normal, 10% pulse, 10% flicker, 10% dead, 5% dying
    const roll = Math.random();
    const behavior = roll < 0.10 ? 'dead' : roll < 0.20 ? 'flicker' : roll < 0.30 ? 'pulse' : roll < 0.35 ? 'dying' : 'normal';
    const startIntensity = behavior === 'dead' ? 0 : 60;
    const light = new THREE.PointLight(biome.lamp, startIntensity, T * 6);
    light.position.set(pos.x, T * 0.75, pos.z);
    scene.add(light);
    lampLights.push({ light, behavior });
    // Lamp bulb — dimmer for dead lamps
    const bulbColor = behavior === 'dead' ? 0x1a1208 : CFG.COLORS.burnished;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: bulbColor }));
    lamp.position.copy(light.position);
    scene.add(lamp);
    // 30% of normal lamps get a wall bracket lantern visual
    if (behavior === 'normal' && Math.random() < 0.3) {
      const biome = getBiome(game.level);
      const bracket = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 0.2),
        new THREE.MeshLambertMaterial({ color: 0x444444 })
      );
      bracket.position.set(pos.x, T * 0.7, pos.z);
      scene.add(bracket);
      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.2, 6),
        new THREE.MeshLambertMaterial({ color: biome.lamp, transparent: true, opacity: 0.2 })
      );
      housing.position.set(pos.x, T * 0.75, pos.z);
      scene.add(housing);
    }
  });

  // Wall decorations — random props on wall surfaces facing corridors/rooms
  const biomeName = getBiome(game.level).name;
  const decorConfig = BIOME_DECOR_CONFIG[biomeName];
  const decorCount = Math.min(Math.floor(W * H * decorConfig.density), decorConfig.maxDecor);
  let decorPlaced = 0;
  for (let attempt = 0; attempt < decorCount * 4 && decorPlaced < decorCount; attempt++) {
    const gx = randomInt(1, W - 2), gy = randomInt(1, H - 2);
    if (map.grid[gy * W + gx] !== 0) continue; // must be empty tile
    // Find adjacent wall and compute decoration position + facing
    const wallDirs: [number,number,number][] = [[0,-1,Math.PI],[0,1,0],[1,0,Math.PI/2],[-1,0,-Math.PI/2]];
    for (const [ddx, ddy, rotY] of wallDirs) {
      if (map.grid[(gy + ddy) * W + (gx + ddx)] !== 1) continue;
      // Wall found — place decoration on this face
      const wx = gx * T + T / 2 + ddx * T * 0.48;
      const wz = gy * T + T / 2 + ddy * T * 0.48;
      const group = new THREE.Group();
      group.position.set(wx, 0, wz);
      group.rotation.y = rotY;

      const allowedTypes = decorConfig.decorTypes;
      const chosenType = allowedTypes[Math.floor(Math.random() * allowedTypes.length)];

      switch (chosenType) {
        case 'pipe': {
          // Horizontal pipe
          const pipe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.04, T * 0.6, 6),
            new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper })
          );
          pipe.rotation.z = Math.PI / 2;
          pipe.position.y = 0.8 + Math.random() * 1.5;
          group.add(pipe);
          // Pipe joints
          [-0.3 * T, 0.3 * T].forEach(off => {
            const joint = new THREE.Mesh(
              new THREE.CylinderGeometry(0.06, 0.06, 0.08, 6),
              new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass })
            );
            joint.rotation.z = Math.PI / 2;
            joint.position.set(off * 0.5, pipe.position.y, 0);
            group.add(joint);
          });
          // Steam wisp at random joint
          if (Math.random() < 0.3) {
            const wisp = new THREE.Mesh(
              new THREE.SphereGeometry(0.06, 4, 4),
              new THREE.MeshBasicMaterial({ color: 0xddccaa, transparent: true, opacity: 0.15 })
            );
            wisp.position.set(0, pipe.position.y + 0.08, 0.05);
            group.add(wisp);
            particles.push({
              mesh: wisp, type: 'ambient', subtype: 'pipe_steam',
              vx: 0, vy: 0.08, vz: 0.02, life: Infinity, baseY: wisp.position.y
            });
          }
          break;
        }
        case 'gear': {
          // Gear / cog on wall
          const gear = new THREE.Mesh(
            new THREE.TorusGeometry(0.2 + Math.random() * 0.15, 0.04, 6, 12),
            new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass })
          );
          gear.position.y = 1.0 + Math.random() * 1.5;
          const spinSpeed = (Math.random() - 0.5) * 0.5;
          group.add(gear);
          wallDecorGears.push({ mesh: gear, speed: spinSpeed });
          // Axle — perpendicular to wall
          const axle = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6),
            new THREE.MeshLambertMaterial({ color: 0x444444 })
          );
          axle.rotation.x = Math.PI / 2;
          axle.position.y = gear.position.y;
          group.add(axle);
          break;
        }
        case 'plate': {
          // Metal plate / panel
          const plate = new THREE.Mesh(
            new THREE.BoxGeometry(0.6 + Math.random() * 0.4, 0.4 + Math.random() * 0.3, 0.03),
            new THREE.MeshLambertMaterial({ color: 0x2a2018 })
          );
          plate.position.y = 0.8 + Math.random() * 1.5;
          group.add(plate);
          // Rivets on corners
          [[-0.25,-0.15],[0.25,-0.15],[-0.25,0.15],[0.25,0.15]].forEach(([rx,ry]) => {
            const rivet = new THREE.Mesh(
              new THREE.SphereGeometry(0.02, 4, 4),
              new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass })
            );
            rivet.position.set(rx, plate.position.y + ry, 0.02);
            group.add(rivet);
          });
          break;
        }
        case 'vent': {
          // Ventilation grate
          const frame = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.35, 0.02),
            new THREE.MeshLambertMaterial({ color: 0x333333 })
          );
          frame.position.y = 1.2 + Math.random() * 1.0;
          group.add(frame);
          // Horizontal slats
          for (let s = -2; s <= 2; s++) {
            const slat = new THREE.Mesh(
              new THREE.BoxGeometry(0.45, 0.015, 0.03),
              new THREE.MeshLambertMaterial({ color: 0x222222 })
            );
            slat.position.set(0, frame.position.y + s * 0.06, 0.01);
            group.add(slat);
          }
          // Light glow behind grate
          if (Math.random() < 0.4) {
            const biome = getBiome(game.level);
            const ventLight = new THREE.PointLight(biome.lamp, 3, 2.5);
            ventLight.position.set(0, frame.position.y, -0.1);
            group.add(ventLight);
          }
          break;
        }
        case 'chain': {
          // Hanging chains
          const chainLen = 3 + Math.floor(Math.random() * 4);
          const chainLinks: THREE.Mesh[] = [];
          const chainBaseX: number[] = [];
          for (let c = 0; c < chainLen; c++) {
            const link = new THREE.Mesh(
              new THREE.TorusGeometry(0.04, 0.012, 4, 6),
              new THREE.MeshLambertMaterial({ color: 0x555555 })
            );
            link.position.y = T - 0.1 - c * 0.1;
            link.rotation.x = c % 2 === 0 ? 0 : Math.PI / 2;
            group.add(link);
            chainLinks.push(link);
            chainBaseX.push(0); // base x position is 0 in local space
          }
          wallDecorChains.push({ links: chainLinks, basePositions: chainBaseX });
          break;
        }
        case 'poster': {
          // Steampunk poster / sign (flat colored rectangle)
          const poster = new THREE.Mesh(
            new THREE.BoxGeometry(0.4, 0.5, 0.01),
            new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(Math.random() * 0.12 + 0.06, 0.5, 0.2) })
          );
          poster.position.y = 1.3 + Math.random() * 0.5;
          group.add(poster);
          // Frame
          const border = new THREE.Mesh(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(0.42, 0.52, 0.01)),
            new THREE.LineBasicMaterial({ color: CFG.COLORS.brass })
          );
          border.position.copy(poster.position);
          group.add(border);
          break;
        }
        case 'gauge': {
          const gaugeRadius = 0.18 + Math.random() * 0.08;
          const gaugeBack = new THREE.Mesh(
            new THREE.CircleGeometry(gaugeRadius, 16),
            new THREE.MeshLambertMaterial({ color: 0x1a1208 })
          );
          gaugeBack.position.y = 1.0 + Math.random() * 1.5;
          gaugeBack.position.z = 0.02;
          group.add(gaugeBack);
          const rim = new THREE.Mesh(
            new THREE.TorusGeometry(gaugeRadius, 0.02, 8, 16),
            new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass })
          );
          rim.position.copy(gaugeBack.position);
          rim.position.z = 0.03;
          group.add(rim);
          const needle = new THREE.Mesh(
            new THREE.BoxGeometry(0.015, gaugeRadius * 0.8, 0.005),
            new THREE.MeshBasicMaterial({ color: 0xcc3322 })
          );
          needle.position.copy(gaugeBack.position);
          needle.position.z = 0.04;
          group.add(needle);
          wallDecorGauges.push({ needle, speed: 0.5 + Math.random() * 2, range: 0.8 + Math.random() * 0.5 });
          break;
        }
        case 'valve': {
          const valveRadius = 0.12 + Math.random() * 0.06;
          const wheelRim = new THREE.Mesh(
            new THREE.TorusGeometry(valveRadius, 0.015, 6, 12),
            new THREE.MeshLambertMaterial({ color: 0x993322 })
          );
          wheelRim.position.y = 0.9 + Math.random() * 1.2;
          wheelRim.position.z = 0.06;
          group.add(wheelRim);
          for (let s = 0; s < 4; s++) {
            const spoke = new THREE.Mesh(
              new THREE.CylinderGeometry(0.008, 0.008, valveRadius * 2, 4),
              new THREE.MeshLambertMaterial({ color: 0x993322 })
            );
            spoke.rotation.z = (s * Math.PI) / 4;
            spoke.position.copy(wheelRim.position);
            group.add(spoke);
          }
          const hub = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8),
            new THREE.MeshLambertMaterial({ color: 0x444444 })
          );
          hub.rotation.x = Math.PI / 2;
          hub.position.copy(wheelRim.position);
          hub.position.z = 0.04;
          group.add(hub);
          break;
        }
        case 'screen': {
          const biome = getBiome(game.level);
          const screenW = 0.35 + Math.random() * 0.15, screenH = 0.25 + Math.random() * 0.1;
          const screenFrame = new THREE.Mesh(
            new THREE.BoxGeometry(screenW + 0.04, screenH + 0.04, 0.04),
            new THREE.MeshLambertMaterial({ color: 0x222222 })
          );
          screenFrame.position.y = 1.2 + Math.random() * 1.0;
          screenFrame.position.z = 0.02;
          group.add(screenFrame);
          const screenFace = new THREE.Mesh(
            new THREE.BoxGeometry(screenW, screenH, 0.005),
            new THREE.MeshBasicMaterial({ color: 0x050a08, transparent: true, opacity: 0.9 })
          );
          screenFace.position.copy(screenFrame.position);
          screenFace.position.z = 0.05;
          group.add(screenFace);
          const staticLine = new THREE.Mesh(
            new THREE.BoxGeometry(screenW * 0.9, 0.005, 0.001),
            new THREE.MeshBasicMaterial({ color: biome.lamp, transparent: true, opacity: 0.3 })
          );
          staticLine.position.copy(screenFace.position);
          staticLine.position.z = 0.06;
          group.add(staticLine);
          wallDecorScreens.push({ line: staticLine, face: screenFace, height: screenH });
          break;
        }
        case 'cable': {
          const cableSegs = 8 + Math.floor(Math.random() * 4);
          const cableOffX = (Math.random() - 0.5) * 0.6;
          const sagDepth = 0.15 + Math.random() * 0.2;
          for (let c = 0; c < cableSegs; c++) {
            const t = c / (cableSegs - 1);
            const cx = cableOffX + Math.sin(t * Math.PI) * sagDepth;
            const cy = T - 0.1 - t * (T * 0.6);
            const seg = new THREE.Mesh(
              new THREE.SphereGeometry(0.015, 4, 4),
              new THREE.MeshLambertMaterial({ color: 0x333333 })
            );
            seg.position.set(cx, cy, 0.05);
            group.add(seg);
          }
          break;
        }
        case 'skull': {
          const cranium = new THREE.Mesh(
            new THREE.SphereGeometry(0.12, 6, 6),
            new THREE.MeshLambertMaterial({ color: 0xd4c8a0 })
          );
          cranium.scale.set(1, 1.1, 0.9);
          cranium.position.y = 1.2 + Math.random() * 1.0;
          group.add(cranium);
          [-0.04, 0.04].forEach(ex => {
            const eye = new THREE.Mesh(
              new THREE.SphereGeometry(0.03, 4, 4),
              new THREE.MeshBasicMaterial({ color: 0x111111 })
            );
            eye.position.set(ex, cranium.position.y + 0.02, 0.08);
            group.add(eye);
          });
          const jaw = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.04, 0.06),
            new THREE.MeshLambertMaterial({ color: 0xc4b890 })
          );
          jaw.position.set(0, cranium.position.y - 0.1, 0.06);
          group.add(jaw);
          break;
        }
        case 'crystal': {
          const biome = getBiome(game.level);
          const crystalCount = 2 + Math.floor(Math.random() * 3);
          const crystalColor = new THREE.Color(biome.lamp);
          const baseY = 0.8 + Math.random() * 1.5;
          for (let c = 0; c < crystalCount; c++) {
            const h = 0.15 + Math.random() * 0.25;
            const crystal = new THREE.Mesh(
              new THREE.ConeGeometry(0.04 + Math.random() * 0.03, h, 5),
              new THREE.MeshBasicMaterial({ color: crystalColor, transparent: true, opacity: 0.7 })
            );
            crystal.position.set((Math.random() - 0.5) * 0.2, baseY + c * 0.08, 0.03);
            crystal.rotation.z = (Math.random() - 0.5) * 0.6;
            crystal.rotation.x = (Math.random() - 0.5) * 0.3;
            group.add(crystal);
          }
          const crystalGlow = new THREE.PointLight(biome.lamp, 8, 3);
          crystalGlow.position.set(0, baseY + 0.1, 0.1);
          group.add(crystalGlow);
          break;
        }
        case 'hook': {
          const hookChainLen = 4 + Math.floor(Math.random() * 3);
          for (let c = 0; c < hookChainLen; c++) {
            const link = new THREE.Mesh(
              new THREE.TorusGeometry(0.04, 0.012, 4, 6),
              new THREE.MeshLambertMaterial({ color: 0x555555 })
            );
            link.position.y = T - 0.1 - c * 0.1;
            link.rotation.x = c % 2 === 0 ? 0 : Math.PI / 2;
            group.add(link);
          }
          const hookCurve = new THREE.Mesh(
            new THREE.TorusGeometry(0.06, 0.015, 6, 8, Math.PI),
            new THREE.MeshLambertMaterial({ color: 0x888888 })
          );
          hookCurve.position.y = T - 0.1 - hookChainLen * 0.1;
          hookCurve.rotation.z = Math.PI;
          group.add(hookCurve);
          const hookStem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.015, 0.015, 0.12, 4),
            new THREE.MeshLambertMaterial({ color: 0x888888 })
          );
          hookStem.position.y = hookCurve.position.y + 0.1;
          group.add(hookStem);
          break;
        }
      }

      scene.add(group);
      decorPlaced++;
      break; // one decoration per empty tile
    }
  }

  // Floor decals — oil stains, scorch marks, rust traces
  const decalCount = Math.min(Math.floor(W * H * 0.005), 25);
  for (let d = 0; d < decalCount; d++) {
    const dx = randomInt(2, W - 3), dy = randomInt(2, H - 3);
    if (map.grid[dy * W + dx] !== 0) continue;
    const decalType = Math.random();
    let dColor: number, radius: number, dOpacity: number;
    if (decalType < 0.4) {
      dColor = 0x0a0806; radius = 0.3 + Math.random() * 0.4; dOpacity = 0.4;
    } else if (decalType < 0.7) {
      dColor = 0x111111; radius = 0.2 + Math.random() * 0.3; dOpacity = 0.35;
    } else {
      dColor = 0x3a1a08; radius = 0.2 + Math.random() * 0.5; dOpacity = 0.25;
    }
    const decal = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 8),
      new THREE.MeshLambertMaterial({ color: dColor, transparent: true, opacity: dOpacity })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(
      dx * T + T / 2 + (Math.random() - 0.5) * T * 0.6,
      0.01,
      dy * T + T / 2 + (Math.random() - 0.5) * T * 0.6
    );
    scene.add(decal);
  }

  // Small debris — metal scraps
  const debrisCount = Math.min(Math.floor(W * H * 0.003), 15);
  for (let d = 0; d < debrisCount; d++) {
    const dx = randomInt(2, W - 3), dy = randomInt(2, H - 3);
    if (map.grid[dy * W + dx] !== 0) continue;
    const debris = new THREE.Mesh(
      new THREE.BoxGeometry(
        0.05 + Math.random() * 0.15,
        0.02 + Math.random() * 0.04,
        0.05 + Math.random() * 0.1
      ),
      new THREE.MeshLambertMaterial({ color: 0x222222 })
    );
    debris.position.set(
      dx * T + T / 2 + (Math.random() - 0.5) * T * 0.8,
      0.01 + Math.random() * 0.02,
      dy * T + T / 2 + (Math.random() - 0.5) * T * 0.8
    );
    debris.rotation.set(Math.random() * 0.3, Math.random() * Math.PI * 2, Math.random() * 0.3);
    scene.add(debris);
  }

  // Skeletons on floor — from level 5+
  if (game.level >= 5) {
    const skelCount = Math.min(Math.floor(W * H * 0.002), 8);
    for (let s = 0; s < skelCount; s++) {
      const sx = randomInt(2, W - 3), sy = randomInt(2, H - 3);
      if (map.grid[sy * W + sx] !== 0) continue;
      const skelGroup = new THREE.Group();
      const ribs = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.08, 0.4),
        new THREE.MeshLambertMaterial({ color: 0xc8b888 })
      );
      ribs.position.y = 0.04;
      skelGroup.add(ribs);
      const skull = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 6, 6),
        new THREE.MeshLambertMaterial({ color: 0xd4c8a0 })
      );
      skull.position.set(0.25, 0.08, 0);
      skull.scale.set(1, 0.9, 0.8);
      skelGroup.add(skull);
      const arm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.012, 0.3, 4),
        new THREE.MeshLambertMaterial({ color: 0xc8b888 })
      );
      arm.rotation.z = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      arm.position.set(-0.15, 0.03, 0.15);
      skelGroup.add(arm);
      skelGroup.position.set(
        sx * T + T / 2 + (Math.random() - 0.5) * T * 0.4,
        0,
        sy * T + T / 2 + (Math.random() - 0.5) * T * 0.4
      );
      skelGroup.rotation.y = Math.random() * Math.PI * 2;
      scene.add(skelGroup);
    }
  }

  // Biome-specific ground effects
  const groundBiome = getBiome(game.level);
  const groundBiomeName = groundBiome.name;

  if (groundBiomeName === 'Inferno') {
    // Lava cracks — glowing lines on floor
    const crackCount = Math.min(Math.floor(W * H * 0.004), 15);
    for (let c = 0; c < crackCount; c++) {
      const cx = randomInt(2, W - 3), cy = randomInt(2, H - 3);
      if (map.grid[cy * W + cx] !== 0) continue;
      const crack = new THREE.Mesh(
        new THREE.BoxGeometry(0.05 + Math.random() * 0.03, 0.005, 0.8 + Math.random() * 1.2),
        new THREE.MeshBasicMaterial({ color: 0xff2200, transparent: true, opacity: 0.4 })
      );
      crack.position.set(cx * T + T / 2, 0.02, cy * T + T / 2);
      crack.rotation.y = Math.random() * Math.PI;
      scene.add(crack);
      const crackLight = new THREE.PointLight(0xff2200, 5, 3);
      crackLight.position.set(crack.position.x, 0.05, crack.position.z);
      scene.add(crackLight);
    }
  }

  if (groundBiomeName === 'Catacombs') {
    // Puddles
    const puddleCount = Math.min(Math.floor(W * H * 0.005), 12);
    for (let p = 0; p < puddleCount; p++) {
      const px = randomInt(2, W - 3), py = randomInt(2, H - 3);
      if (map.grid[py * W + px] !== 0) continue;
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(0.3 + Math.random() * 0.4, 12),
        new THREE.MeshBasicMaterial({ color: 0x1a2a1a, transparent: true, opacity: 0.5 })
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(
        px * T + T / 2 + (Math.random() - 0.5) * T * 0.5,
        0.015,
        py * T + T / 2 + (Math.random() - 0.5) * T * 0.5
      );
      scene.add(puddle);
    }
  }

  if (groundBiomeName === 'Void') {
    // Floating rune circles on ground
    const runeCount = Math.min(Math.floor(W * H * 0.003), 8);
    for (let r = 0; r < runeCount; r++) {
      const rx = randomInt(2, W - 3), ry = randomInt(2, H - 3);
      if (map.grid[ry * W + rx] !== 0) continue;
      const rune = new THREE.Mesh(
        new THREE.TorusGeometry(0.4, 0.02, 6, 16),
        new THREE.MeshBasicMaterial({ color: groundBiome.lamp, transparent: true, opacity: 0.2 })
      );
      rune.rotation.x = -Math.PI / 2;
      rune.position.set(rx * T + T / 2, 0.02, ry * T + T / 2);
      scene.add(rune);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.015, 6, 12),
        new THREE.MeshBasicMaterial({ color: groundBiome.lamp, transparent: true, opacity: 0.15 })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.copy(rune.position);
      inner.position.y = 0.025;
      scene.add(inner);
      const runeGlow = new THREE.PointLight(groundBiome.lamp, 4, 4);
      runeGlow.position.set(rune.position.x, 0.1, rune.position.z);
      scene.add(runeGlow);
    }
  }

  // Room furniture — tables, chairs, crates, shelves, workbenches

  if (map.rooms) {
    map.rooms.forEach(room => {
      // Skip very small rooms (corridors)
      if (room.w < 4 || room.h < 4) return;

      const roomArea = room.w * room.h;
      const furnitureCount = Math.min(Math.floor(roomArea * 0.05), 4); // ~5% of tiles, max 4 per room

      for (let f = 0; f < furnitureCount; f++) {
        // Random position inside room (avoid edges)
        const fx = randomInt(room.x + 1, room.x + room.w - 2);
        const fy = randomInt(room.y + 1, room.y + room.h - 2);
        if (map.grid[fy * W + fx] !== 0) continue;

        // Don't place on player start
        if (fx === map.playerStart.x && fy === map.playerStart.y) continue;

        // Don't place too close to other furniture
        const wx = fx * T + T / 2;
        const wz = fy * T + T / 2;
        const tooClose = furnitureObstacles.some(o => {
          const ddx = o.x - wx, ddz = o.z - wz;
          return Math.sqrt(ddx * ddx + ddz * ddz) < T * 1.2;
        });
        if (tooClose) continue;

        const furnitureType = Math.random();
        const group = new THREE.Group();
        group.position.set(wx, 0, wz);
        group.rotation.y = Math.random() * Math.PI * 2;
        let obstacleRadius = 0.8;

        if (furnitureType < 0.25) {
          // TABLE — rectangular surface on 4 legs
          const tableW = 0.8 + Math.random() * 0.6;
          const tableD = 0.6 + Math.random() * 0.4;
          const tableH = 0.75 + Math.random() * 0.1;
          const top = new THREE.Mesh(
            new THREE.BoxGeometry(tableW, 0.05, tableD),
            new THREE.MeshLambertMaterial({ color: 0x2a1a0a })
          );
          top.position.y = tableH;
          group.add(top);
          // Legs
          const legGeo = new THREE.CylinderGeometry(0.03, 0.03, tableH, 4);
          const legMat = new THREE.MeshLambertMaterial({ color: 0x1a1208 });
          [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([lx,lz]) => {
            const leg = new THREE.Mesh(legGeo, legMat);
            leg.position.set(lx * (tableW/2 - 0.05), tableH/2, lz * (tableD/2 - 0.05));
            group.add(leg);
          });
          // Random object on table
          if (Math.random() < 0.5) {
            const obj = new THREE.Mesh(
              new THREE.BoxGeometry(0.15, 0.1, 0.1),
              new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass })
            );
            obj.position.set((Math.random() - 0.5) * tableW * 0.5, tableH + 0.07, (Math.random() - 0.5) * tableD * 0.3);
            group.add(obj);
          }
          obstacleRadius = Math.max(tableW, tableD) * 0.6;

        } else if (furnitureType < 0.40) {
          // CHAIR — seat + back + 4 legs
          const seatH = 0.45;
          const seat = new THREE.Mesh(
            new THREE.BoxGeometry(0.4, 0.04, 0.4),
            new THREE.MeshLambertMaterial({ color: 0x2a1a0a })
          );
          seat.position.y = seatH;
          group.add(seat);
          const back = new THREE.Mesh(
            new THREE.BoxGeometry(0.4, 0.45, 0.04),
            new THREE.MeshLambertMaterial({ color: 0x2a1a0a })
          );
          back.position.set(0, seatH + 0.24, -0.18);
          group.add(back);
          const cLegGeo = new THREE.CylinderGeometry(0.02, 0.02, seatH, 4);
          const cLegMat = new THREE.MeshLambertMaterial({ color: 0x1a1208 });
          [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([lx,lz]) => {
            const leg = new THREE.Mesh(cLegGeo, cLegMat);
            leg.position.set(lx * 0.16, seatH/2, lz * 0.16);
            group.add(leg);
          });
          obstacleRadius = 0.4;

        } else if (furnitureType < 0.60) {
          // CRATE STACK — 1-3 wooden crates
          const crateCount = 1 + Math.floor(Math.random() * 2);
          let yOff = 0;
          for (let c = 0; c < crateCount; c++) {
            const crateSize = 0.4 + Math.random() * 0.3;
            const crate = new THREE.Mesh(
              new THREE.BoxGeometry(crateSize, crateSize, crateSize),
              new THREE.MeshLambertMaterial({ color: 0x3a2818 })
            );
            crate.position.y = yOff + crateSize / 2;
            crate.rotation.y = Math.random() * 0.3;
            group.add(crate);
            // Cross planks on crate
            const plank = new THREE.Mesh(
              new THREE.BoxGeometry(crateSize * 0.9, 0.02, 0.04),
              new THREE.MeshLambertMaterial({ color: 0x2a1a08 })
            );
            plank.position.y = crate.position.y;
            plank.position.z = crateSize / 2 + 0.01;
            plank.rotation.z = 0.7;
            group.add(plank);
            yOff += crateSize;
          }
          obstacleRadius = 0.5;

        } else if (furnitureType < 0.75) {
          // SHELF / BOOKCASE — tall shelved unit against nothing (freestanding)
          const shelfH = 1.5 + Math.random() * 0.8;
          const shelfW = 0.8 + Math.random() * 0.4;
          // Back panel
          const backPanel = new THREE.Mesh(
            new THREE.BoxGeometry(shelfW, shelfH, 0.04),
            new THREE.MeshLambertMaterial({ color: 0x1a1208 })
          );
          backPanel.position.y = shelfH / 2;
          group.add(backPanel);
          // Shelves (3-4)
          const shelfCount = 3 + Math.floor(Math.random() * 2);
          for (let s = 0; s < shelfCount; s++) {
            const shelf = new THREE.Mesh(
              new THREE.BoxGeometry(shelfW, 0.03, 0.25),
              new THREE.MeshLambertMaterial({ color: 0x2a1a0a })
            );
            shelf.position.set(0, (s + 1) * shelfH / (shelfCount + 1), 0.12);
            group.add(shelf);
            // Random items on shelf
            if (Math.random() < 0.6) {
              const item = new THREE.Mesh(
                new THREE.BoxGeometry(0.08 + Math.random() * 0.1, 0.12 + Math.random() * 0.08, 0.08),
                new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(Math.random() * 0.1 + 0.05, 0.3, 0.15) })
              );
              item.position.set((Math.random() - 0.5) * shelfW * 0.6, shelf.position.y + 0.08, 0.12);
              group.add(item);
            }
          }
          obstacleRadius = 0.5;

        } else if (furnitureType < 0.88) {
          // WORKBENCH — wider table with tools
          const benchW = 1.2 + Math.random() * 0.4;
          const benchD = 0.6;
          const benchH = 0.85;
          const top = new THREE.Mesh(
            new THREE.BoxGeometry(benchW, 0.06, benchD),
            new THREE.MeshLambertMaterial({ color: 0x3a2818 })
          );
          top.position.y = benchH;
          group.add(top);
          // Sturdy legs (thicker)
          const bLegGeo = new THREE.BoxGeometry(0.08, benchH, 0.08);
          const bLegMat = new THREE.MeshLambertMaterial({ color: 0x2a1a0a });
          [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([lx,lz]) => {
            const leg = new THREE.Mesh(bLegGeo, bLegMat);
            leg.position.set(lx * (benchW/2 - 0.06), benchH/2, lz * (benchD/2 - 0.06));
            group.add(leg);
          });
          // Tools on bench
          // Wrench-like object
          const wrench = new THREE.Mesh(
            new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4),
            new THREE.MeshLambertMaterial({ color: 0x555555 })
          );
          wrench.rotation.z = Math.PI / 2;
          wrench.position.set(0.2, benchH + 0.04, 0);
          group.add(wrench);
          // Small gear on bench
          const benchGear = new THREE.Mesh(
            new THREE.TorusGeometry(0.06, 0.015, 6, 8),
            new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass })
          );
          benchGear.position.set(-0.2, benchH + 0.04, 0.1);
          group.add(benchGear);
          obstacleRadius = Math.max(benchW, benchD) * 0.6;

        } else {
          // BARREL GROUP — 2-3 non-explosive decorative barrels
          const barrelCount = 2 + Math.floor(Math.random() * 2);
          for (let b = 0; b < barrelCount; b++) {
            const bRadius = 0.25 + Math.random() * 0.1;
            const bHeight = 0.8 + Math.random() * 0.3;
            const barrel = new THREE.Mesh(
              new THREE.CylinderGeometry(bRadius, bRadius * 1.05, bHeight, 8),
              new THREE.MeshLambertMaterial({ color: 0x2a2018 })
            );
            barrel.position.set(
              (Math.random() - 0.5) * 0.6,
              bHeight / 2,
              (Math.random() - 0.5) * 0.6
            );
            group.add(barrel);
            // Metal band
            const band = new THREE.Mesh(
              new THREE.TorusGeometry(bRadius + 0.01, 0.02, 6, 12),
              new THREE.MeshLambertMaterial({ color: 0x444444 })
            );
            band.rotation.x = Math.PI / 2;
            band.position.y = barrel.position.y;
            band.position.x = barrel.position.x;
            band.position.z = barrel.position.z;
            group.add(band);
          }
          obstacleRadius = 0.7;
        }

        scene.add(group);
        addFurnitureObstacle(wx, wz, obstacleRadius);
      }
    });
  }

  // Spawn entities — nudge away from furniture if overlapping
  map.entities.forEach(ent => {
    let ex = ent.x * T + T / 2;
    let ez = ent.y * T + T / 2;
    // Check furniture overlap and nudge
    for (const f of furnitureObstacles) {
      const dx = ex - f.x, dz = ez - f.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < f.radius + 0.6) {
        // Push entity out of furniture radius
        if (dist < 0.01) { ex += f.radius + 0.8; } // dead center — push arbitrarily
        else { const push = (f.radius + 0.8 - dist); ex += (dx / dist) * push; ez += (dz / dist) * push; }
      }
    }
    if (ent.type === 'enemy') spawnEnemy(ent.subtype, ex, ez);
    else if (ent.type === 'health') spawnPickup('health', ex, ez);
    else if (ent.type === 'ammo') spawnPickup('ammo', ex, ez);
    else if (ent.type === 'weapon') spawnPickup('weapon', ex, ez, ent.weaponId);
    else if (ent.type === 'key') spawnPickup('key', ex, ez);
    else if (ent.type === 'barrel') spawnBarrel(ex, ez);
  });

  // Biome-specific ambient particles
  const pBiomeName = getBiome(game.level).name;
  const pConfig = BIOME_DECOR_CONFIG[pBiomeName];
  const particleCount = pBiomeName === 'Abyss' ? 10 : 40;

  for (let i = 0; i < particleCount; i++) {
    const sx = (Math.random() * (W - 2) + 1) * T;
    const sz = (Math.random() * (H - 2) + 1) * T;
    const gridX = Math.floor(sx / T);
    const gridZ = Math.floor(sz / T);
    if (map.grid[gridZ * W + gridX] !== 0) continue;

    let pY: number, pSize: number, pOpacity: number, pColor: number;
    switch (pConfig.particleType) {
      case 'embers':
      case 'embers_heavy':
        pY = Math.random() * 0.5;
        pSize = 0.03 + Math.random() * 0.04;
        pOpacity = 0.15 + Math.random() * 0.15;
        pColor = pConfig.particleColor;
        break;
      case 'spores':
        pY = Math.random() * T * 0.3;
        pSize = 0.06 + Math.random() * 0.08;
        pOpacity = 0.06 + Math.random() * 0.04;
        pColor = pConfig.particleColor;
        break;
      case 'crystal_float':
        pY = 0.5 + Math.random() * (T - 1);
        pSize = 0.02 + Math.random() * 0.03;
        pOpacity = 0.2 + Math.random() * 0.2;
        pColor = pConfig.particleColor;
        break;
      case 'dust':
        pY = Math.random() * T;
        pSize = 0.04 + Math.random() * 0.05;
        pOpacity = 0.04 + Math.random() * 0.03;
        pColor = pConfig.particleColor;
        break;
      default: // sparse_dust
        pY = Math.random() * T;
        pSize = 0.05 + Math.random() * 0.06;
        pOpacity = 0.03 + Math.random() * 0.02;
        pColor = pConfig.particleColor;
    }

    const p = new THREE.Mesh(
      new THREE.SphereGeometry(pSize, 4, 4),
      new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: pOpacity })
    );
    p.position.set(sx, pY, sz);
    scene.add(p);

    const vyBase = pConfig.particleType.startsWith('ember') ? (0.3 + Math.random() * 0.5) :
                   pConfig.particleType === 'spores' ? (0.02 + Math.random() * 0.03) :
                   (0.05 + Math.random() * 0.1);
    particles.push({
      mesh: p, type: 'ambient', subtype: pConfig.particleType,
      vx: (Math.random() - 0.5) * 0.2, vy: vyBase,
      vz: (Math.random() - 0.5) * 0.2, life: Infinity, baseY: pY
    });
  }

  // Place player
  player.x = map.playerStart.x * T + T / 2;
  player.y = map.playerStart.y * T + T / 2;
  player.angle = map.playerStart.angle || 0;
  player.pitch = 0;
  player.z = CFG.PLAYER_HEIGHT;
  camera.position.set(player.x, player.z, player.y);
  camera.rotation.set(0, -player.angle, 0, 'YXZ');
}

// ═══════════════════════════════════════════
// SECTION: ENEMIES
// ═══════════════════════════════════════════
const ENEMY_TYPES = [
  { name: 'Clockwork Grunt', health: 80, speed: 2.5, damage: 8, attackRate: 1.5, color: 0xb87333, eyeColor: 0xffaa00, scale: 1.0 },
  { name: 'Steam Hussar', health: 50, speed: 4.5, damage: 12, attackRate: 1.0, color: 0xc8922a, eyeColor: 0xff6b1a, scale: 0.9 },
  { name: 'Aether Sniper', health: 35, speed: 5.5, damage: 20, attackRate: 2.0, color: 0x808090, eyeColor: 0x44aaff, scale: 0.85 },
];

function createEnemyMesh(subtype) {
  const et = ENEMY_TYPES[subtype];
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.6), new THREE.MeshLambertMaterial({ color: et.color }));
  body.position.y = 0.9; group.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: et.color }));
  head.position.y = 1.85; group.add(head);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: et.eyeColor }));
  eye.position.set(0, 1.85, 0.26); group.add(eye);
  const eyeLight = new THREE.PointLight(et.eyeColor, 40, 8);
  eyeLight.position.copy(eye.position); group.add(eyeLight);
  if (subtype === 1) {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.4, 8), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }));
    hat.position.y = 2.3; group.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 8), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }));
    brim.position.y = 2.1; group.add(brim);
  }
  if (subtype === 2) {
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 6), new THREE.MeshLambertMaterial({ color: 0x303035, transparent: true, opacity: 0.7 }));
    cloak.position.y = 0.9; group.add(cloak);
  }
  [-0.15, 0.15].forEach(xOff => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5, 0.25), new THREE.MeshLambertMaterial({ color: 0x1a1208 }));
    leg.position.set(xOff, 0.25, 0); group.add(leg);
  });

  // Weapon in hand — different per enemy type
  const weaponArm = new THREE.Group();
  if (subtype === 0) {
    // Grunt: brass pipe club
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
    pipe.rotation.x = Math.PI / 4;
    weaponArm.add(pipe);
  } else if (subtype === 1) {
    // Hussar: short repeater
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.4), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
    barrel.position.z = 0.15;
    weaponArm.add(barrel);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.2), new THREE.MeshLambertMaterial({ color: 0x2a1a08 }));
    stock.position.z = -0.05;
    weaponArm.add(stock);
  } else {
    // Sniper: long rifle
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.7, 6), new THREE.MeshLambertMaterial({ color: 0x808090 }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.25;
    weaponArm.add(barrel);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.25), new THREE.MeshLambertMaterial({ color: 0x1a1208 }));
    stock.position.z = -0.1;
    weaponArm.add(stock);
    // Scope
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 6), new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper }));
    scope.position.set(0, 0.05, 0.2);
    weaponArm.add(scope);
  }
  weaponArm.position.set(0.45, 0.7, 0.2);
  group.add(weaponArm);

  group.scale.setScalar(et.scale);
  return group;
}

function spawnEnemy(subtype, x, z) {
  const mesh = createEnemyMesh(subtype);
  mesh.position.set(x, 0, z);
  scene.add(mesh);
  const et = ENEMY_TYPES[subtype];
  // Health bar above enemy
  const hbGroup = new THREE.Group();
  const hbBg = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.1), new THREE.MeshBasicMaterial({ color: 0x1a1208 }));
  const hbFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.1), new THREE.MeshBasicMaterial({ color: 0xff3300 }));
  hbFill.position.z = 0.001;
  hbGroup.add(hbBg);
  hbGroup.add(hbFill);
  hbGroup.position.y = 2.6;
  hbGroup.visible = false;
  mesh.add(hbGroup);

  // Scale enemy stats by level (+5% per level)
  const scale = 1 + game.level * 0.05;
  const scaledHealth = Math.ceil(et.health * scale);
  const scaledDamage = Math.ceil(et.damage * scale);
  enemies.push({ mesh, subtype, x, z, health: scaledHealth, maxHealth: scaledHealth, speed: et.speed, damage: scaledDamage, attackRate: et.attackRate, attackTimer: 0, state: 'patrol', patrolAngle: Math.random() * Math.PI * 2, patrolTimer: 0, alertTimer: 0, deathTimer: 0, hitTimer: 0, hbGroup, hbFill, hbShowTimer: 0 });
}

// ═══════════════════════════════════════════
// SECTION: PICKUPS
// ═══════════════════════════════════════════
function spawnPickup(type: string, x: number, z: number, extra?: any) {
  const group = new THREE.Group();
  let mesh;
  if (type === 'health') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.1), new THREE.MeshBasicMaterial({ color: 0xcc2200 }));
    crossH.position.y = 0.21; mesh.add(crossH);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xcc2200 }));
    crossV.position.y = 0.21; mesh.add(crossV);
  } else if (type === 'ammo') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.5), new THREE.MeshLambertMaterial({ color: 0x2a2018 }));
    for (let i = -1; i <= 1; i++) {
      const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.15, 6), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
      bullet.position.set(i * 0.1, 0.25, 0); mesh.add(bullet);
    }
  } else if (type === 'weapon') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.4), new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper, emissive: CFG.COLORS.brass, emissiveIntensity: 0.2 }));
  } else if (type === 'key') {
    mesh = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 16), new THREE.MeshBasicMaterial({ color: CFG.COLORS.gold }));
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), new THREE.MeshBasicMaterial({ color: CFG.COLORS.brass }));
    shaft.position.y = -0.2; mesh.add(shaft);
    const keyLight = new THREE.PointLight(CFG.COLORS.gold, 40, 6);
    mesh.add(keyLight);
  }
  group.add(mesh);
  group.position.set(x, type === 'key' ? 1.2 : 0.3, z);
  scene.add(group);
  pickups.push({ mesh: group, type, extra, x, z, bobPhase: Math.random() * Math.PI * 2, collected: false });
}

// ═══════════════════════════════════════════
// SECTION: EXPLOSIVE BARRELS
// ═══════════════════════════════════════════
let barrels = [];
let furnitureObstacles: { x: number, z: number, radius: number }[] = [];
let furnitureGrid: Map<string, { x: number, z: number, radius: number }[]> = new Map();

function furnitureGridKey(wx: number, wz: number): string {
  return Math.floor(wx / CFG.TILE) + ',' + Math.floor(wz / CFG.TILE);
}

function addFurnitureObstacle(x: number, z: number, radius: number) {
  const obs = { x, z, radius };
  furnitureObstacles.push(obs);
  // Add to grid cells that the obstacle's radius overlaps
  const r = radius;
  for (let gx = Math.floor((x - r) / CFG.TILE); gx <= Math.floor((x + r) / CFG.TILE); gx++) {
    for (let gz = Math.floor((z - r) / CFG.TILE); gz <= Math.floor((z + r) / CFG.TILE); gz++) {
      const key = gx + ',' + gz;
      if (!furnitureGrid.has(key)) furnitureGrid.set(key, []);
      furnitureGrid.get(key)!.push(obs);
    }
  }
}
let wallDecorGears = [];
let wallDecorGauges: { needle: THREE.Mesh, speed: number, range: number }[] = [];
let wallDecorScreens: { line: THREE.Mesh, face: THREE.Mesh, height: number }[] = [];
let wallDecorChains: { links: THREE.Mesh[], basePositions: number[] }[] = [];

function spawnBarrel(x, z) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.3, 10), new THREE.MeshLambertMaterial({ color: 0x8a2a0a }));
  body.position.y = 0.65; group.add(body);
  // Metal bands
  [-0.25, 0, 0.25].forEach(yo => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.04, 6, 14), new THREE.MeshLambertMaterial({ color: 0x444444 }));
    band.rotation.x = Math.PI / 2; band.position.y = 0.65 + yo; group.add(band);
  });
  // Danger symbol glow
  const glow = new THREE.PointLight(0xff4400, 15, 5);
  glow.position.y = 0.5; group.add(glow);
  group.position.set(x, 0, z);
  scene.add(group);
  barrels.push({ mesh: group, x, z, health: 15, exploded: false });
}

function explodeBarrel(barrel) {
  if (barrel.exploded) return;
  barrel.exploded = true;
  scene.remove(barrel.mesh);
  playSound('cannon');
  triggerShake(0.04, 0.7); // V5: softer/longer barrel shake
  // Visual explosion — bigger
  spawnParticles(barrel.x, 1.5, barrel.z, 30, CFG.COLORS.ember, 7, 1.2);
  spawnParticles(barrel.x, 0.8, barrel.z, 15, 0xffaa00, 5, 1.0);
  spawnParticles(barrel.x, 1.0, barrel.z, 10, 0xff2200, 6, 0.8);
  // Fire sphere — larger
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff6622, transparent: true, opacity: 0.7 });
  const fire = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 10), fireMat);
  fire.position.set(barrel.x, 1, barrel.z);
  scene.add(fire);
  particles.push({ mesh: fire, type: 'steam', vx: 0, vy: 0.3, vz: 0, life: 0.5, maxLife: 0.5, expanding: true });
  // Damage nearby enemies
  enemies.forEach(e => {
    if (e.state === 'dead') return;
    const dx = e.x - barrel.x, dz = e.z - barrel.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 8) {
      const dmg = Math.floor(150 * (1 - dist / 8));
      hitEnemy(e, dmg, false);
    }
  });
  // Damage player if close
  const pdx = player.x - barrel.x, pdz = player.y - barrel.z;
  const pdist = Math.sqrt(pdx * pdx + pdz * pdz);
  if (pdist < 6) damagePlayer(Math.floor(80 * (1 - pdist / 6)));
  // Chain — explode nearby barrels
  barrels.forEach(b => {
    if (b.exploded) return;
    const bx = b.x - barrel.x, bz = b.z - barrel.z;
    if (Math.sqrt(bx * bx + bz * bz) < 7) gameTimeout(() => explodeBarrel(b), 100 + Math.random() * 200);
  });
}

// ═══════════════════════════════════════════
// SECTION: WEAPON RENDERING
// ═══════════════════════════════════════════
let weaponGroup = new THREE.Group();
let weaponMeshes = [];
let muzzleFlash = null;
let weaponRecoil = 0;

function buildWeaponModels() {
  // Remove old weapon group from camera to prevent duplication
  if (weaponGroup.parent) weaponGroup.parent.remove(weaponGroup);
  weaponGroup = new THREE.Group();
  weaponMeshes = [];

  // Aether Pistol
  const pistolGroup = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.5), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
  barrel.position.z = -0.15; pistolGroup.add(barrel);
  const pbody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.35), new THREE.MeshLambertMaterial({ color: 0x2a1a08 }));
  pbody.position.set(0, -0.05, 0.05); pistolGroup.add(pbody);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, 0.12), new THREE.MeshLambertMaterial({ color: 0x1a1008 }));
  grip.position.set(0, -0.22, 0.12); grip.rotation.x = 0.3; pistolGroup.add(grip);
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.04), new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper }));
  hammer.position.set(0, 0.08, 0.2); pistolGroup.add(hammer);
  pistolGroup.userData.hammer = hammer;
  weaponMeshes.push(pistolGroup);

  // Steam Repeater
  const repeaterGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
    brl.rotation.x = Math.PI / 2;
    brl.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, -0.2);
    repeaterGroup.add(brl);
  }
  const repBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.4), new THREE.MeshLambertMaterial({ color: 0x2a1a08 }));
  repBody.position.set(0, -0.05, 0.1); repeaterGroup.add(repBody);
  const repGrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.1), new THREE.MeshLambertMaterial({ color: 0x1a1008 }));
  repGrip.position.set(0, -0.2, 0.15); repeaterGroup.add(repGrip);
  repeaterGroup.userData.spinAngle = 0;
  weaponMeshes.push(repeaterGroup);

  // Void Cannon
  const cannonGroup = new THREE.Group();
  const canBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.7, 8), new THREE.MeshLambertMaterial({ color: 0x1a1a20 }));
  canBarrel.rotation.x = Math.PI / 2; canBarrel.position.z = -0.15; cannonGroup.add(canBarrel);
  const canBody = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, 0.4), new THREE.MeshLambertMaterial({ color: 0x15100a }));
  canBody.position.set(0, -0.05, 0.2); cannonGroup.add(canBody);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 8, 16), new THREE.MeshBasicMaterial({ color: CFG.COLORS.ember }));
  ring.position.z = -0.45; cannonGroup.add(ring);
  weaponMeshes.push(cannonGroup);

  // Muzzle flash
  muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), new THREE.MeshBasicMaterial({ color: CFG.COLORS.burnished, transparent: true, opacity: 0 }));
  muzzleFlash.position.z = -0.5;

  weaponMeshes.forEach((wm, i) => { wm.visible = i === 0; weaponGroup.add(wm); });
  weaponGroup.add(muzzleFlash);
  weaponGroup.position.set(0.35, -0.3, -0.5);
  camera.add(weaponGroup);
  scene.add(camera);
}

function switchWeapon(idx) {
  if (!player.weapons[idx] || idx === player.currentWeapon) return;
  player.currentWeapon = idx;
  weaponMeshes.forEach((wm, i) => wm.visible = i === idx);
  DOM.weaponName.textContent = WEAPONS[idx].name;
  player.shootTimer = 0.3;
}

// ═══════════════════════════════════════════
// SECTION: WEAPON SWAP UI
// ═══════════════════════════════════════════
let swapState = null; // { pickup, newWeaponId }
let swapRenderers = { current: null, new: null };
let swapScenes = { current: null, new: null };
let swapCameras = { current: null, new: null };
let swapModels = { current: null, new: null };
let swapAnimFrame = null;

function buildSwapPreviewModel(weaponId) {
  const group = new THREE.Group();
  if (weaponId === 0) {
    // Aether Pistol
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.7), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
    barrel.position.z = -0.2; group.add(barrel);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.5), new THREE.MeshLambertMaterial({ color: 0x2a1a08 }));
    body.position.set(0, -0.08, 0.08); group.add(body);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.35, 0.16), new THREE.MeshLambertMaterial({ color: 0x1a1008 }));
    grip.position.set(0, -0.32, 0.18); grip.rotation.x = 0.3; group.add(grip);
    const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.06), new THREE.MeshLambertMaterial({ color: CFG.COLORS.copper }));
    hammer.position.set(0, 0.12, 0.28); group.add(hammer);
  } else if (weaponId === 1) {
    // Steam Repeater
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.8, 8), new THREE.MeshLambertMaterial({ color: CFG.COLORS.brass }));
      brl.rotation.x = Math.PI / 2;
      brl.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, -0.25);
      group.add(brl);
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.55), new THREE.MeshLambertMaterial({ color: 0x2a1a08 }));
    body.position.set(0, -0.08, 0.15); group.add(body);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), new THREE.MeshLambertMaterial({ color: 0x1a1008 }));
    grip.position.set(0, -0.28, 0.2); group.add(grip);
  } else {
    // Void Cannon
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 1.0, 8), new THREE.MeshLambertMaterial({ color: 0x1a1a20 }));
    barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.2; group.add(barrel);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.55), new THREE.MeshLambertMaterial({ color: 0x15100a }));
    body.position.set(0, -0.08, 0.28); group.add(body);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 16), new THREE.MeshBasicMaterial({ color: CFG.COLORS.ember }));
    ring.position.z = -0.6; group.add(ring);
  }
  return group;
}

// DEAD CODE — formatWeaponStats is never called; the weapon-swap UI uses formatStatsHTML instead.
function formatWeaponStats(w) {
  return `DMG: ${w.damage}  ×3 headshot\nROF: ${(1 / w.fireRate).toFixed(1)}/s\nAMMO: ${w.ammoMax}\nRANGE: ${w.range}\n${w.auto ? 'FULL AUTO' : 'SEMI AUTO'}`;
}

// DEAD CODE — compareStats is never called; formatStatsHTML inlines an equivalent cls() closure.
function compareStats(current, newW, stat, higherBetter) {
  const cv = current[stat], nv = newW[stat];
  if (nv > cv) return higherBetter ? 'better' : 'worse';
  if (nv < cv) return higherBetter ? 'worse' : 'better';
  return '';
}

function formatStatsHTML(w, compareWith) {
  const rof = 1 / w.fireRate;
  const lines = [];
  if (compareWith) {
    const cRof = 1 / compareWith.fireRate;
    const cls = (val, ref, higher) => val > ref ? (higher ? 'better' : 'worse') : val < ref ? (higher ? 'worse' : 'better') : '';
    lines.push(`DMG: <span class="${cls(w.damage, compareWith.damage, true)}">${w.damage}</span>`);
    lines.push(`ROF: <span class="${cls(rof, cRof, true)}">${rof.toFixed(1)}/s</span>`);
    lines.push(`AMMO: <span class="${cls(w.ammoMax, compareWith.ammoMax, true)}">${w.ammoMax}</span>`);
    lines.push(`RANGE: <span class="${cls(w.range, compareWith.range, true)}">${w.range}</span>`);
    lines.push(`SPREAD: <span class="${cls(w.spread, compareWith.spread, false)}">${w.spread.toFixed(2)}</span>`);
  } else {
    lines.push(`DMG: ${w.damage}`);
    lines.push(`ROF: ${rof.toFixed(1)}/s`);
    lines.push(`AMMO: ${w.ammoMax}`);
    lines.push(`RANGE: ${w.range}`);
    lines.push(`SPREAD: ${w.spread.toFixed(2)}`);
  }
  lines.push(w.auto ? 'FULL AUTO' : 'SEMI AUTO');
  return lines.join('<br>');
}

function initSwapRenderer(canvasId) {
  const c = document.getElementById(canvasId);
  const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true });
  r.setSize(200, 200);
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 3;
  const s = new THREE.Scene();
  s.add(new THREE.AmbientLight(0xffe0b0, 2));
  const pl = new THREE.PointLight(0xe8a030, 80, 10);
  pl.position.set(2, 3, 2);
  s.add(pl);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 10);
  cam.position.set(0, 0.2, 2);
  cam.lookAt(0, 0, 0);
  return { renderer: r, scene: s, camera: cam };
}

function showWeaponSwap(pickup, newWeaponId) {
  swapState = { pickup, newWeaponId };
  game.state = 'swapping';
  document.exitPointerLock();
  DOM.hud.style.display = 'none';
  DOM.weaponSwap.style.display = 'flex';

  const currentW = WEAPONS[player.currentWeapon];
  const newW = WEAPONS[newWeaponId];

  // Names
  document.getElementById('swap-current-name').textContent = currentW.name;
  document.getElementById('swap-new-name').textContent = newW.name;

  // Stats with comparison colors
  document.getElementById('swap-current-stats').innerHTML = formatStatsHTML(currentW, newW);
  document.getElementById('swap-new-stats').innerHTML = formatStatsHTML(newW, currentW);

  // Init preview renderers
  const c = initSwapRenderer('swap-preview-current');
  const n = initSwapRenderer('swap-preview-new');
  swapRenderers = { current: c.renderer, new: n.renderer };
  swapScenes = { current: c.scene, new: n.scene };
  swapCameras = { current: c.camera, new: n.camera };

  // Build 3D models
  swapModels.current = buildSwapPreviewModel(player.currentWeapon);
  swapModels.new = buildSwapPreviewModel(newWeaponId);
  swapScenes.current.add(swapModels.current);
  swapScenes.new.add(swapModels.new);

  // Start spin animation
  function animateSwap() {
    swapAnimFrame = requestAnimationFrame(animateSwap);
    const t = Date.now() * 0.001;
    if (swapModels.current) swapModels.current.rotation.y = t * 1.5;
    if (swapModels.new) swapModels.new.rotation.y = t * 1.5;
    swapRenderers.current.render(swapScenes.current, swapCameras.current);
    swapRenderers.new.render(swapScenes.new, swapCameras.new);
  }
  animateSwap();
}

function closeWeaponSwap(takeNew) {
  if (!swapState) return;
  // V4-12: if the player died mid-swap (a barrel chain via gameTimeout can fire
  // during 'swapping'), playerDeath set state='dead' but left swapState non-null
  // and the swap overlay (z-index 2500) above the death screen (z-index 2000).
  // A click on a swap card would then run the rest of this function, flip state
  // back to 'playing' on a dead player, and re-trigger playerDeath → double
  // totalKills + a second leaderboard entry. Guard: clean up the swap visuals
  // but never restore 'playing' or re-lock the pointer on a dead player.
  if (game.state !== 'playing' && game.state !== 'swapping') {
    cleanupWeaponSwap();
    return;
  }
  resetInputState();

  if (takeNew) {
    const wid = swapState.newWeaponId;
    // F-17: only mark owned/refill ammo if the weapon wasn't already owned —
    // otherwise re-picking a dropped owned weapon refilled ammo to max for
    // free, an infinite-ammo exploit.
    if (!player.weapons[wid]) {
      player.weapons[wid] = true;
      if (!game.weaponsDropped.includes(wid)) game.weaponsDropped.push(wid);
      player.ammo[wid] = WEAPONS[wid].ammoMax;
    }
    switchWeapon(wid);
    showMessage('EQUIPPED: ' + WEAPONS[wid].name);
  } else {
    showMessage('KEPT: ' + WEAPONS[player.currentWeapon].name);
  }

  // Collect the pickup regardless
  const p = swapState.pickup;
  p.collected = true;
  disposePickup(p); // N3
  playSound('pickup');
  game.score += 50;

  // Cleanup
  cleanupWeaponSwap();
  DOM.hud.style.display = 'block';
  game.state = 'playing';
  pointerLockGrace = 1.0; requestPointerLock();
}

// V4-12: shared cleanup for the weapon-swap overlay — disposes GPU resources
// (N4) and hides the swap screen. Used by closeWeaponSwap (normal path) and by
// playerDeath (if the player dies mid-swap, so the overlay can't resurrect
// 'playing' state via a stray click).
function cleanupWeaponSwap() {
  if (swapAnimFrame) cancelAnimationFrame(swapAnimFrame);
  // N4: dispose the preview models' geometry/material/lights before removing
  // them — disposing the renderers alone leaked the model meshes and the
  // scene lights on every weapon swap.
  const disposeSwapModel = (m: any) => {
    if (!m) return;
    m.traverse((child: any) => {
      if (child.isMesh) {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      }
      if (child.isLight && child.dispose) child.dispose();
    });
  };
  disposeSwapModel(swapModels.current);
  disposeSwapModel(swapModels.new);
  if (swapModels.current) swapScenes.current.remove(swapModels.current);
  if (swapModels.new) swapScenes.new.remove(swapModels.new);
  swapModels = { current: null, new: null };
  if (swapRenderers.current) swapRenderers.current.dispose();
  if (swapRenderers.new) swapRenderers.new.dispose();
  swapState = null;
  DOM.weaponSwap.style.display = 'none';
}

// ═══════════════════════════════════════════
// SECTION: COLLISION DETECTION
// ═══════════════════════════════════════════
function getMapCell(wx, wz) {
  if (!currentMap) return 1;
  const gx = Math.floor(wx / CFG.TILE);
  const gz = Math.floor(wz / CFG.TILE);
  if (gx < 0 || gx >= currentMap.width || gz < 0 || gz >= currentMap.height) return 1;
  return currentMap.grid[gz * currentMap.width + gx];
}

function isWalkable(wx, wz) {
  const cell = getMapCell(wx, wz);
  if (cell === 0 || cell === 4 || cell === 5 || cell === 6) {
    // Check furniture collision (grid-based spatial hash)
    const nearby = furnitureGrid.get(furnitureGridKey(wx, wz));
    if (nearby) {
      for (let i = 0; i < nearby.length; i++) {
        const f = nearby[i];
        const dx = wx - f.x, dz = wz - f.z;
        if (dx * dx + dz * dz < f.radius * f.radius) return false;
      }
    }
    return true;
  }
  if (cell === 7) {
    const gx = Math.floor(wx / CFG.TILE), gz = Math.floor(wz / CFG.TILE);
    const door = doors.find(d => d.x === gx && d.y === gz && d.secret);
    return door && door.open;
  }
  if (cell === 2 || cell === 3) {
    const gx = Math.floor(wx / CFG.TILE);
    const gz = Math.floor(wz / CFG.TILE);
    const door = doors.find(d => d.x === gx && d.y === gz);
    return door && door.open;
  }
  return false;
}

function moveWithCollision(px, pz, dx, dz) {
  const r = CFG.PLAYER_RADIUS;
  const nx = px + dx, nz = pz + dz;
  if (isWalkable(nx + r, nz + r) && isWalkable(nx - r, nz + r) && isWalkable(nx + r, nz - r) && isWalkable(nx - r, nz - r))
    return { x: nx, z: nz };
  if (isWalkable(px + dx + r, pz + r) && isWalkable(px + dx - r, pz + r) && isWalkable(px + dx + r, pz - r) && isWalkable(px + dx - r, pz - r))
    return { x: px + dx, z: pz };
  if (isWalkable(px + r, pz + dz + r) && isWalkable(px - r, pz + dz + r) && isWalkable(px + r, pz + dz - r) && isWalkable(px - r, pz + dz - r))
    return { x: px, z: pz + dz };
  return { x: px, z: pz };
}

function raycast(ox, oz, angle, maxDist, ignoreEnemy?) {
  const step = 0.2;
  const dx = Math.sin(angle) * step;
  const dz = -Math.cos(angle) * step;
  let cx = ox, cz = oz, dist = 0;
  while (dist < maxDist) {
    cx += dx; cz += dz; dist += step;
    for (const e of enemies) {
      // N1: skip the source enemy so an enemy's own raycast doesn't self-hit at
      // the first step (0.2u away) and short-circuit before testing walls — that
      // bug let enemies shoot the player through walls at any distance.
      if (e.state === 'dead' || e === ignoreEnemy) continue;
      const ex = e.x - cx, ez = e.z - cz;
      if (ex * ex + ez * ez < 0.6) {
        // Determine hit height based on player pitch and distance
        // Player eye at CFG.PLAYER_HEIGHT, pitch angle determines vertical aim
        const hitY = CFG.PLAYER_HEIGHT + Math.tan(player.pitch) * dist;
        // Head zone: enemy head is at ~1.7-2.1 world units (scaled by enemy type)
        const et = ENEMY_TYPES[e.subtype];
        const headY = 1.85 * et.scale;
        const hsBonus = 1 + (game.headshotBonus || 0);
        const headshot = hitY > headY - 0.25 * hsBonus && hitY < headY + 0.35 * hsBonus;
        return { type: 'enemy', enemy: e, dist, headshot };
      }
    }
    // Check barrels
    for (const b of barrels) {
      if (b.exploded) continue;
      const bx = b.x - cx, bz = b.z - cz;
      if (bx * bx + bz * bz < 0.5) return { type: 'barrel', barrel: b, dist };
    }
    if (!isWalkable(cx, cz)) return { type: 'wall', x: cx, z: cz, dist };
  }
  return null;
}

// ═══════════════════════════════════════════
// SECTION: PARTICLES
// ═══════════════════════════════════════════
function spawnParticles(x, y, z, count, color, speed, life) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.03 + Math.random() * 0.04, 4, 4),
      new THREE.MeshBasicMaterial({ color: color || CFG.COLORS.brass, transparent: true, opacity: 1 })
    );
    mesh.position.set(x, y, z);
    scene.add(mesh);
    particles.push({ mesh, type: 'effect', vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed, vz: (Math.random() - 0.5) * speed, life: life || 1, maxLife: life || 1 });
  }
}

function spawnDeathEffect(x, z) {
  spawnParticles(x, 1.0, z, 12, CFG.COLORS.brass, 3, 1.5);
  spawnParticles(x, 1.0, z, 6, CFG.COLORS.copper, 2, 1.2);
  const steam = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshBasicMaterial({ color: 0xeeddcc, transparent: true, opacity: 0.4 }));
  steam.position.set(x, 1.2, z);
  scene.add(steam);
  particles.push({ mesh: steam, type: 'steam', vx: 0, vy: 0.5, vz: 0, life: 1.0, maxLife: 1.0, expanding: true });
}

function spawnImpactSparks(x, y, z) {
  spawnParticles(x, y, z, 6, CFG.COLORS.ember, 4, 0.5);
  spawnParticles(x, y, z, 4, CFG.COLORS.brass, 3, 0.4);
}

// ═══════════════════════════════════════════
// SECTION: PROJECTILES
// ═══════════════════════════════════════════
function spawnProjectile(x, z, angle) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: CFG.COLORS.ember }));
  mesh.position.set(x, CFG.PLAYER_HEIGHT, z);
  scene.add(mesh);
  mesh.add(new THREE.PointLight(CFG.COLORS.ember, 100, 10));
  projectiles.push({ mesh, x, z, dx: Math.sin(angle) * 15, dz: -Math.cos(angle) * 15, life: 3, damage: WEAPONS[2].damage });
}

// ═══════════════════════════════════════════
// SECTION: SHOOTING
// ═══════════════════════════════════════════
function shoot() {
  const w = WEAPONS[player.currentWeapon];
  if (player.shootTimer > 0 || player.ammo[player.currentWeapon] <= 0) return;
  player.ammo[player.currentWeapon] -= w.ammoUse;
  player.shootTimer = w.fireRate;
  weaponRecoil = 0.08;
  muzzleFlash.material.opacity = 0.9;
  flashMuzzleLight();
  game.totalShots++;
  if (player.currentWeapon === 0) playSound('pistol');
  else if (player.currentWeapon === 1) playSound('repeater');
  else playSound('cannon');
  if (player.currentWeapon === 0 && weaponMeshes[0].userData.hammer) weaponMeshes[0].userData.hammer.rotation.x = -0.5;
  if (player.currentWeapon === 1) weaponMeshes[1].userData.spinAngle += 0.8;

  const spreadAngle = player.angle + (Math.random() - 0.5) * w.spread;
  if (w.type === 'hitscan') {
    const hit = raycast(player.x, player.y, spreadAngle, w.range);
    if (hit) {
      if (hit.type === 'enemy') {
        hitEnemy(hit.enemy, w.damage, hit.headshot);
      } else if (hit.type === 'barrel') {
        hit.barrel.health -= w.damage;
        spawnImpactSparks(hit.barrel.x, 0.8, hit.barrel.z);
        if (hit.barrel.health <= 0) explodeBarrel(hit.barrel);
      } else if (hit.type === 'wall') {
        spawnImpactSparks(hit.x, 1.0, hit.z);
        spawnImpactDecal(hit.x, 1.0, hit.z);
      }
    }
  } else {
    spawnProjectile(player.x, player.y, spreadAngle);
  }

  enemies.forEach(e => {
    if (e.state === 'dead') return;
    const edx = e.x - player.x, edz = e.z - player.y;
    if (edx * edx + edz * edz < 400) { e.state = 'chase'; e.alertTimer = 8; }
  });
}

function hitEnemy(enemy: any, damage: number, headshot?: boolean) {
  if (enemy.state === 'dead') return;
  const finalDamage = headshot ? Math.floor(damage * 3) : damage;
  enemy.health -= finalDamage;
  enemy._lastHitWasHeadshot = !!headshot;
  game.totalHits++;
  if (headshot) game.totalHeadshots++;
  enemy.state = 'chase';
  enemy.alertTimer = 5;
  enemy.hitTimer = headshot ? 0.25 : 0.15;

  // Flash — red for headshot, white for body.
  // Mutate the existing material directly instead of cloning it (fix H4: cloning on
  // every hit leaked materials since the recovery only reset emissiveIntensity but
  // never disposed the clones). Each enemy owns its own materials (see createEnemyMesh),
  // so mutating in place is safe and shared-state free.
  const flashColor = headshot ? 0xff2200 : 0xffffff;
  const flashIntensity = headshot ? 4 : 2;
  enemy.mesh.traverse((child: any) => {
    if (child.isMesh && child.material && child.material.emissive) {
      child.material.emissive.set(flashColor);
      child.material.emissiveIntensity = flashIntensity;
    }
  });

  // Knockback — stronger for headshots
  const kbDx = enemy.x - player.x;
  const kbDz = enemy.z - player.y;
  const kbDist = Math.sqrt(kbDx * kbDx + kbDz * kbDz) || 1;
  const kbForce = headshot ? 1.2 : 0.5;
  const nx = enemy.x + (kbDx / kbDist) * kbForce;
  const nz = enemy.z + (kbDz / kbDist) * kbForce;
  if (isWalkable(nx, nz)) { enemy.x = nx; enemy.z = nz; }

  // Show health bar
  enemy.hbGroup.visible = true;
  enemy.hbShowTimer = 3;
  const pct = Math.max(0, enemy.health / enemy.maxHealth);
  enemy.hbFill.scale.x = pct;
  enemy.hbFill.position.x = -(1 - pct) * 0.5;
  const hbColor = pct > 0.5 ? 0xc8922a : pct > 0.25 ? 0xff8800 : 0xff2200;
  enemy.hbFill.material.color.set(hbColor);

  // Spawn floating damage number — gold + bigger for headshot
  spawnDamageNumber(enemy.x, headshot ? 3.0 : 2.5, enemy.z, finalDamage, headshot);

  // Spawn impact sparks — more for headshot
  if (headshot) {
    spawnParticles(enemy.x, 2.0, enemy.z, 15, 0xff2200, 5, 0.8);
    spawnParticles(enemy.x, 2.0, enemy.z, 8, CFG.COLORS.burnished, 4, 0.6);
    playSound('headshot');
  }
  spawnImpactSparks(enemy.x, headshot ? 1.8 : 1.0, enemy.z);

  // Hit marker
  showHitMarker(headshot);

  // Headshot message
  if (headshot) showMessage('HEADSHOT');

  if (enemy.health <= 0) killEnemy(enemy);
}

// Floating damage numbers
const damageNumbers = [];

function spawnDamageNumber(x, y, z, amount, headshot) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const text = headshot ? 'HEADSHOT -' + amount : '-' + amount;
  ctx.font = headshot ? 'bold 44px "Share Tech Mono"' : 'bold 48px "Share Tech Mono"';
  ctx.fillStyle = headshot ? '#f5d07a' : '#ff4400';
  ctx.strokeStyle = headshot ? '#aa4400' : '#000000';
  ctx.lineWidth = headshot ? 5 : 4;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(text, 128, 32);
  ctx.fillText(text, 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(headshot ? 2.4 : 1.2, headshot ? 0.8 : 0.6, 1);
  sprite.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
  scene.add(sprite);
  damageNumbers.push({ sprite, vy: headshot ? 3.5 : 2.5, life: headshot ? 1.2 : 0.8, maxLife: headshot ? 1.2 : 0.8 });
}

function updateDamageNumbers(dt) {
  for (let i = damageNumbers.length - 1; i >= 0; i--) {
    const d = damageNumbers[i];
    d.life -= dt;
    d.sprite.position.y += d.vy * dt;
    d.vy *= 0.95;
    d.sprite.material.opacity = d.life / d.maxLife;
    if (d.life <= 0) {
      scene.remove(d.sprite);
      d.sprite.material.map.dispose();
      d.sprite.material.dispose();
      damageNumbers.splice(i, 1);
    }
  }
}

// Hit marker
let hitMarkerTimer = 0;

let hitMarkerHeadshot = false;
function showHitMarker(headshot) {
  hitMarkerTimer = headshot ? 0.3 : 0.15;
  hitMarkerHeadshot = !!headshot;
}

function killEnemy(enemy) {
  enemy.state = 'dead';
  enemy.deathTimer = 1.5;
  enemy.hbGroup.visible = false;
  const pts = addKillScore((enemy.subtype + 1) * 100);
  game.kills++;
  playSound('enemy_death');
  spawnDeathEffect(enemy.x, enemy.z);
  triggerShake(0.01, 0.35); // V5: softer/longer kill shake
  const etName = ENEMY_TYPES[enemy.subtype].name;
  const hs = enemy._lastHitWasHeadshot;
  addKillFeedEntry((hs ? 'HEADSHOT ' : '') + etName + ' +' + pts, hs);
}

// ═══════════════════════════════════════════
// SECTION: INPUT
// ═══════════════════════════════════════════
document.addEventListener('keydown', e => {
  inputKeys[e.code] = true;
  if (e.code === 'Escape') {
    if (game.state === 'playing') { pauseGame(); return; }
    if (game.state === 'paused') { resumeGame(); return; }
    if (game.state === 'swapping') { closeWeaponSwap(false); return; }
  }
  if (game.state === 'swapping') {
    if (e.code === 'Digit1') { closeWeaponSwap(false); return; }
    if (e.code === 'Digit2') { closeWeaponSwap(true); return; }
    return;
  }
  if (game.state === 'playing') {
    // Guard auto-repeat for one-shot actions to avoid 60Hz spam.
    if (e.repeat) return;
    if (e.code === 'Digit1') switchWeapon(0);
    if (e.code === 'Digit2') switchWeapon(1);
    if (e.code === 'Digit3') switchWeapon(2);
    if (e.code === 'KeyE') interactDoor();
  }
});
document.addEventListener('keyup', e => { inputKeys[e.code] = false; });
document.addEventListener('mousemove', e => {
  if (!pointerLocked || game.state !== 'playing') return;
  player.angle += e.movementX * CFG.MOUSE_SENS;
  player.pitch -= e.movementY * CFG.MOUSE_SENS;
  player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch));
});
document.addEventListener('mousedown', e => { if (e.button === 0) mouseDown = true; });
document.addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
let pointerLockGrace = 0; // grace period to prevent auto-pause after level transition
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  if (!pointerLocked && game.state === 'playing' && pointerLockGrace <= 0) pauseGame();
});

function requestPointerLock() { canvas.requestPointerLock(); }

// ═══════════════════════════════════════════
// SECTION: DOOR INTERACTION
// ═══════════════════════════════════════════
function interactDoor() {
  for (const door of doors) {
    if (door.open) continue;
    const dx = (door.x * CFG.TILE + CFG.TILE / 2) - player.x;
    const dz = (door.y * CFG.TILE + CFG.TILE / 2) - player.y;
    if (Math.sqrt(dx * dx + dz * dz) < CFG.TILE * 1.5) {
      if (door.locked) {
        if (player.keys > 0) { player.keys--; door.locked = false; door.open = true; door.openTimer = 0; playSound('door'); showMessage('BRASS GATE UNLOCKED'); }
        else showMessage('REQUIRES BRASS KEY');
      } else {
        door.open = true; door.openTimer = 0; playSound('door');
        if (door.secret) { showMessage('SECRET FOUND'); game.secretsFound++; }
      }
      return;
    }
  }
}

// ═══════════════════════════════════════════
// SECTION: MESSAGE DISPLAY
// ═══════════════════════════════════════════
let messageTimer = 0;
function showMessage(text) {
  const el = DOM.messageDisplay;
  el.textContent = text;
  el.style.opacity = '1';
  messageTimer = 2.5;
}

// ═══════════════════════════════════════════
// SECTION: HUD
// ═══════════════════════════════════════════
function updateHUD() {
  // Health bar
  const healthPct = player.health / CFG.MAX_HEALTH;
  DOM.healthFill.style.width = (healthPct * 100) + '%';
  DOM.healthFill.style.background =
    healthPct > 0.5 ? 'linear-gradient(90deg, #c8922a, #e8b84b)' :
    healthPct > 0.25 ? 'linear-gradient(90deg, #cc6600, #c8922a)' :
    'linear-gradient(90deg, #cc2200, #ff4400)';
  DOM.healthText.textContent = String(Math.ceil(player.health));

  // Ammo counter
  const w = WEAPONS[player.currentWeapon];
  DOM.ammoCurrent.textContent = String(player.ammo[player.currentWeapon]);
  DOM.ammoMax.textContent = String(w.ammoMax);

  // Score, level, timer
  DOM.score.textContent = game.score;
  const floorLabel = currentMapData && currentMapData.numFloors > 1 ? ' F' + (currentFloor + 1) + '/' + currentMapData.numFloors : '';
  DOM.level.textContent = 'LVL ' + (game.level + 1) + floorLabel;
  const mins = Math.floor(game.timer / 60), secs = Math.floor(game.timer % 60);
  DOM.timer.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');

  // Keys
  const keysDiv = DOM.keys;
  keysDiv.innerHTML = '';
  for (let i = 0; i < player.keys; i++) {
    const k = document.createElement('div');
    k.style.cssText = 'width:20px;height:20px;background:#e8b84b;border-radius:50%;border:2px solid #c8922a;display:flex;align-items:center;justify-content:center;font-size:10px;color:#0a0705;font-weight:bold';
    k.textContent = '\u26B7'; keysDiv.appendChild(k);
  }

  // Stamina
  DOM.staminaFill.style.width = (player.stamina / (100 * (game.staminaMult || 1)) * 100) + '%';

  // Low health
  const lowHealthEl = DOM.lowHealth;
  lowHealthEl.style.opacity = player.health < 30 ? String(0.3 + Math.sin(frameNow * 0.005) * 0.15) : '0';

  // Dash cooldown
  const dashMax = 1.5 * (game.dashCdMult || 1);
  const dashPct = player.dashCooldown > 0 ? 1 - (player.dashCooldown / dashMax) : 1;
  DOM.dashFill.style.width = (dashPct * 100) + '%';
  DOM.dashFill.style.background = dashPct >= 1 ? 'linear-gradient(90deg, #44cc88, #88ffbb)' : 'linear-gradient(90deg, #555, #777)';

  // Combo
  const comboEl = DOM.combo;
  if (combo.multiplier >= 2) {
    comboEl.textContent = 'x' + combo.multiplier;
    comboEl.style.opacity = '1';
    comboEl.style.fontSize = (1.2 + combo.multiplier * 0.15) + 'rem';
  } else {
    comboEl.style.opacity = '0';
  }

  // Weapon name
  DOM.weaponName.textContent = WEAPONS[player.currentWeapon].name;

  // Hit marker
  const hmEl = DOM.hitMarker;
  hmEl.style.opacity = hitMarkerTimer > 0 ? '1' : '0';
  hmEl.style.transform = hitMarkerTimer > 0 && hitMarkerHeadshot
    ? 'translate(-50%,-50%) scale(1.6)' : 'translate(-50%,-50%) scale(1)';
  DOM.hitMarkerLines.forEach(l => {
    l.style.background = hitMarkerHeadshot && hitMarkerTimer > 0 ? '#f5d07a' : '';
    l.style.boxShadow = hitMarkerHeadshot && hitMarkerTimer > 0 ? '0 0 10px #f5d07a' : '';
  });
}

// ═══════════════════════════════════════════
// SECTION: MINIMAP
// ═══════════════════════════════════════════
const minimapCanvas = document.getElementById('minimap') as HTMLCanvasElement;
const mmCtx = minimapCanvas.getContext('2d');

function updateMinimap() {
  if (!currentMap) return;
  const W = currentMap.width, H = currentMap.height;
  const SIZE = 180;
  const S = 7; // pixels per tile — fixed scale for consistent zoom
  const HALF = SIZE / 2;

  // Player position in tile coords
  const ptx = player.x / CFG.TILE;
  const pty = player.y / CFG.TILE;

  minimapCanvas.width = SIZE; minimapCanvas.height = SIZE;
  minimapCanvas.style.width = SIZE + 'px'; minimapCanvas.style.height = SIZE + 'px';

  mmCtx.clearRect(0, 0, SIZE, SIZE);
  mmCtx.save();
  mmCtx.beginPath();
  mmCtx.arc(HALF, HALF, HALF - 2, 0, Math.PI * 2);
  mmCtx.clip();

  mmCtx.fillStyle = 'rgba(8,5,3,0.9)';
  mmCtx.fillRect(0, 0, SIZE, SIZE);

  // Draw grid centered on player
  const viewRadius = Math.ceil(HALF / S) + 1;
  const pgx = Math.floor(ptx), pgy = Math.floor(pty);

  for (let dy = -viewRadius; dy <= viewRadius; dy++) {
    for (let dx = -viewRadius; dx <= viewRadius; dx++) {
      const gx = pgx + dx, gy = pgy + dy;
      if (gx < 0 || gx >= W || gy < 0 || gy >= H) continue;
      const cell = currentMap.grid[gy * W + gx];
      if (cell === 0) continue;

      // Screen position: player is always at center
      const sx = HALF + (gx - ptx) * S;
      const sy = HALF + (gy - pty) * S;

      if (cell === 1) {
        mmCtx.fillStyle = 'rgba(200,146,42,0.5)';
      } else if (cell === 2) {
        // Unlocked door — check if open or closed
        const door = doors.find(d => d.x === gx && d.y === gy);
        if (door && door.open) {
          // Open door: green outline, no fill
          mmCtx.strokeStyle = 'rgba(68,204,100,0.6)';
          mmCtx.lineWidth = 1;
          mmCtx.strokeRect(sx, sy, S, S);
          continue;
        } else {
          // Closed door: solid copper
          mmCtx.fillStyle = 'rgba(155,94,42,0.8)';
        }
      } else if (cell === 3) {
        // Locked door
        const door = doors.find(d => d.x === gx && d.y === gy);
        if (door && door.open) {
          mmCtx.strokeStyle = 'rgba(68,204,100,0.6)';
          mmCtx.lineWidth = 1;
          mmCtx.strokeRect(sx, sy, S, S);
          continue;
        } else {
          // Locked: pulsing red-orange
          const lp = 0.5 + Math.sin(frameNow * 0.004) * 0.3;
          mmCtx.fillStyle = `rgba(255,80,20,${lp})`;
        }
      } else if (cell === 4) {
        // Exit — pulsing gold
        const ep = 0.6 + Math.sin(frameNow * 0.003) * 0.4;
        mmCtx.fillStyle = `rgba(245,208,122,${ep})`;
      } else if (cell === 5) {
        mmCtx.fillStyle = '#44cc88';
      } else if (cell === 6) {
        mmCtx.fillStyle = '#cc8844';
      } else if (cell === 7) {
        // Secret wall — show as slightly different shade (subtle hint)
        const d = doors.find(dd => dd.x === gx && dd.y === gy && dd.secret);
        if (d && d.open) continue; // don't draw if opened
        mmCtx.fillStyle = 'rgba(180,130,40,0.4)'; // slightly different from wall
      } else continue;

      mmCtx.fillRect(sx, sy, S, S);
    }
  }

  // FOV cone (centered on player = center of minimap)
  const fovAngle = 0.65;
  const fovLen = 22;
  mmCtx.fillStyle = 'rgba(245,208,122,0.08)';
  mmCtx.beginPath();
  mmCtx.moveTo(HALF, HALF);
  mmCtx.lineTo(HALF + Math.sin(player.angle - fovAngle) * fovLen, HALF - Math.cos(player.angle - fovAngle) * fovLen);
  mmCtx.lineTo(HALF + Math.sin(player.angle + fovAngle) * fovLen, HALF - Math.cos(player.angle + fovAngle) * fovLen);
  mmCtx.closePath();
  mmCtx.fill();

  // Enemies — pulsing red
  const pulse = 0.6 + Math.sin(frameNow * 0.005) * 0.4;
  enemies.forEach(e => {
    if (e.state === 'dead') return;
    const ex = HALF + (e.x / CFG.TILE - ptx) * S;
    const ez = HALF + (e.z / CFG.TILE - pty) * S;
    // Only draw if within minimap circle
    if ((ex - HALF) ** 2 + (ez - HALF) ** 2 > (HALF - 5) ** 2) return;
    mmCtx.fillStyle = `rgba(255,68,68,${pulse})`;
    mmCtx.beginPath(); mmCtx.arc(ex, ez, 3, 0, Math.PI * 2); mmCtx.fill();
  });

  // Barrels — orange dots
  barrels.forEach(b => {
    if (b.exploded) return;
    const bx = HALF + (b.x / CFG.TILE - ptx) * S;
    const bz = HALF + (b.z / CFG.TILE - pty) * S;
    if ((bx - HALF) ** 2 + (bz - HALF) ** 2 > (HALF - 5) ** 2) return;
    mmCtx.fillStyle = 'rgba(200,80,20,0.6)';
    mmCtx.beginPath(); mmCtx.arc(bx, bz, 2, 0, Math.PI * 2); mmCtx.fill();
  });

  // Player — always at center, gold dot + direction line
  mmCtx.fillStyle = '#e8b84b';
  mmCtx.beginPath(); mmCtx.arc(HALF, HALF, 4, 0, Math.PI * 2); mmCtx.fill();
  mmCtx.strokeStyle = '#f5d07a'; mmCtx.lineWidth = 2;
  mmCtx.beginPath(); mmCtx.moveTo(HALF, HALF);
  mmCtx.lineTo(HALF + Math.sin(player.angle) * 10, HALF - Math.cos(player.angle) * 10);
  mmCtx.stroke();

  mmCtx.restore();

  // Border
  mmCtx.strokeStyle = '#c8922a'; mmCtx.lineWidth = 2;
  mmCtx.beginPath(); mmCtx.arc(HALF, HALF, HALF - 1, 0, Math.PI * 2); mmCtx.stroke();

  // Cardinal rivets
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach(a => {
    mmCtx.fillStyle = '#c8922a';
    mmCtx.beginPath();
    mmCtx.arc(HALF + Math.cos(a) * (HALF - 1), HALF + Math.sin(a) * (HALF - 1), 3, 0, Math.PI * 2);
    mmCtx.fill();
  });
}

// ═══════════════════════════════════════════
// SECTION: ENEMY AI
// ═══════════════════════════════════════════
function updateEnemies(dt) {
  enemies.forEach(e => {
    if (e.state === 'dead') {
      e.deathTimer -= dt;
      e.mesh.position.y = Math.min(0, -(1.5 - e.deathTimer) * 1.5);
      e.mesh.rotation.x = (1.5 - e.deathTimer) * 0.5;
      // Fix C9/H3: dispose GPU resources of dead enemies once, right when the
      // mesh is removed from the scene. Enemies keep their own geometries and
      // materials (createEnemyMesh — no shared map textures), so disposing is
      // safe. Guarded by _disposed because dead enemies stay in the array until
      // clearLevel, so this block runs every frame after death.
      if (e.deathTimer <= 0 && !e._disposed) {
        e._disposed = true;
        e.mesh.traverse((child: any) => {
          if (child.isMesh) {
            if (child.geometry) child.geometry.dispose();
            if (child.material) child.material.dispose();
          }
        });
        scene.remove(e.mesh);
      }
      return;
    }
    const dx = player.x - e.x, dz = player.y - e.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const angleToPlayer = Math.atan2(dx, -dz);

    // Smooth rotation toward target angle
    const turnSpeed = e.state === 'patrol' ? 2.5 : (e.state === 'chase' ? 5.0 : 7.0);
    let targetAngle = e.mesh.rotation.y;
    if (e.state === 'chase' || e.state === 'attack') targetAngle = angleToPlayer;
    else if (e.state === 'patrol') targetAngle = e.patrolAngle;
    // Shortest angle difference (handles -PI/+PI wraparound)
    let angleDiff = targetAngle - e.mesh.rotation.y;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    e.mesh.rotation.y += angleDiff * Math.min(1, turnSpeed * dt);

    if (e.state === 'patrol' && dist < CFG.ENEMY_SIGHT_RANGE) {
      const hit = raycast(e.x, e.z, angleToPlayer, dist, e);
      // V4-2: an ally on the LOS blocks sight — only enter chase if NOTHING is hit
      // (previously `hit.type === 'enemy'` let an enemy see the player THROUGH a
      // blocking ally and the wall behind it). Contagion still works via the
      // proximity check at l.2618.
      if (!hit) { e.state = 'chase'; e.alertTimer = 5; playSound('enemy_alert'); }
    }
    if (e.alertTimer > 0) { e.alertTimer -= dt; if (e.alertTimer <= 0 && dist > CFG.ENEMY_SIGHT_RANGE) e.state = 'patrol'; }
    if (e.state === 'patrol') {
      e.patrolTimer -= dt;
      if (e.patrolTimer <= 0) { e.patrolAngle = Math.random() * Math.PI * 2; e.patrolTimer = 2 + Math.random() * 3; }
      const mx = Math.sin(e.patrolAngle) * e.speed * 0.3 * dt, mz = -Math.cos(e.patrolAngle) * e.speed * 0.3 * dt;
      if (isWalkable(e.x + mx, e.z + mz)) { e.x += mx; e.z += mz; } else e.patrolAngle += Math.PI;
    } else if (e.state === 'chase') {
      if (dist < CFG.ENEMY_ATTACK_RANGE && dist > 2) {
        const speed = e.speed * dt;
        const nx = e.x + (dx / dist) * speed, nz = e.z + (dz / dist) * speed;
        if (isWalkable(nx, nz)) { e.x = nx; e.z = nz; }
      }
      if (dist < CFG.ENEMY_ATTACK_RANGE) e.state = 'attack';
    } else if (e.state === 'attack') {
      const strafeAngle = angleToPlayer + Math.PI / 2 * Math.sin(frameNow * 0.002);
      const sx = Math.sin(strafeAngle) * e.speed * 0.5 * dt, sz = -Math.cos(strafeAngle) * e.speed * 0.5 * dt;
      if (isWalkable(e.x + sx, e.z + sz)) { e.x += sx; e.z += sz; }
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        e.attackTimer = e.attackRate;
        // N1: pass `e` as ignoreEnemy so the raycast actually tests walls
        // between the enemy and the player instead of self-hitting at the
        // first step and firing through walls.
        const hit = raycast(e.x, e.z, angleToPlayer, dist + 1, e);
        // V4-1: an ally on the LOS must BLOCK the shot, not let it pass through.
        // Before this, the dead branch `hit.type === 'enemy' && hit.enemy !== e`
        // (made live by N1) authorized firing THROUGH a blocking ally. Now the
        // enemy only fires if the LOS is clear (`!hit`) or the only obstacle is a
        // wall beyond the player (`hit.dist >= dist - 0.5`).
        if (!hit || hit.dist >= dist - 0.5) { playSound('enemy_shoot'); damagePlayer(e.damage, e.x, e.z); }
      }
      if (dist > CFG.ENEMY_ATTACK_RANGE * 1.5) e.state = 'chase';
    }
    e.mesh.position.x = e.x; e.mesh.position.z = e.z;

    // Enemy footstep sound (throttled, distance-based volume)
    if (e.state === 'chase' || e.state === 'patrol') {
      if (!e._stepTimer) e._stepTimer = 0;
      e._stepTimer -= dt;
      if (e._stepTimer <= 0) {
        e._stepTimer = e.state === 'chase' ? 0.5 : 0.8;
        if (dist < 15) playSound('enemy_step');
      }
    }

    // Hit flash recovery
    if (e.hitTimer > 0) {
      e.hitTimer -= dt;
      if (e.hitTimer <= 0) {
        e.mesh.traverse((child: any) => {
          if (child.isMesh && child.material && child.material.emissive) {
            child.material.emissiveIntensity = 0;
            child.material.emissive.set(0x000000);
          }
        });
      }
    }

    // Health bar billboard (always face camera) + auto-hide
    if (e.hbShowTimer > 0) {
      e.hbShowTimer -= dt;
      e.hbGroup.lookAt(camera.position);
      if (e.hbShowTimer <= 0) e.hbGroup.visible = false;
    }
  });
}

function damagePlayer(amount: number, fromX?: number, fromZ?: number) {
  // V4-13: barrel chains fire via native setTimeout independent of game.state,
  // so damage would apply during 'dead'/'levelComplete'/'swapping' and even
  // re-trigger playerDeath. Only apply damage while actively playing.
  if (game.state !== 'playing') return;
  if (player.dashTimer > 0) return;
  player.health -= amount;
  playSound('hit');
  DOM.damageFlash.style.opacity = '0.3';
  setTimeout(() => DOM.damageFlash.style.opacity = '0', 100);
  if (fromX !== undefined) showDamageDirection(fromX, fromZ);
  if (player.health <= 0) { player.health = 0; playerDeath(); }
}

function playerDeath() {
  if (game.state === 'dead') return;
  game.state = 'dead';
  document.body.classList.remove('in-game');
  document.exitPointerLock();
  DOM.hud.style.display = 'none';
  // V4-12: if the player died mid-swap (barrel chain during 'swapping'), close
  // the swap overlay so it can't sit above the death screen and re-arm 'playing'
  // via a stray click (double totalKills + leaderboard entry).
  if (swapState) cleanupWeaponSwap();
  DOM.death.style.display = 'flex';
  DOM.deathStats.innerHTML = `SCORE: ${game.score}<br>KILLS: ${game.kills}<br>LEVEL: ${game.level + 1}`;
  document.getElementById('death-run-stats').innerHTML = buildRunStats();
  // N7: accumulate the current level's kills/time into the run totals BEFORE
  // saveHighScore reads game.totalKills — levelComplete does this, but death
  // skipped it, so the leaderboard/stats lost the in-progress level's score.
  game.totalKills += game.kills;
  game.totalTimer += game.timer;
  // N5: stop ambient audio so drones/percussion don't keep firing while dead.
  stopAmbient();
  // N6: reset arena state so the orphaned setTimeout(spawnArenaWave) can't fire
  // waves or show "WAVE x/y" ghost messages on the death screen.
  arenaState = { active: false, roomIdx: -1, wave: 0, totalWaves: 0, spawnQueue: [], msgTimer: 0, wavePending: false };
  // V4-3/11: cancel pending gameTimeouts (spawnArenaWave, barrel chains,
  // fadeTransition) so they can't fire during the death screen. The arenaState
  // reset above wasn't enough — the callbacks still ran and spawned ghost
  // enemies / played sounds on the death screen.
  clearGameTimeouts();
  saveHighScore();
}

// ═══════════════════════════════════════════
// SECTION: PICKUPS UPDATE
// ═══════════════════════════════════════════
function updatePickups(dt) {
  pickups.forEach(p => {
    if (p.collected) return;
    p.bobPhase += dt * 2;
    p.mesh.position.y = (p.type === 'key' ? 1.2 : 0.3) + Math.sin(p.bobPhase) * 0.1;
    p.mesh.rotation.y += dt;
    const dx = p.x - player.x, dz = p.z - player.y;
    if (dx * dx + dz * dz < 1.5) collectPickup(p);
  });
}

// N3: dispose a pickup's GPU resources (the group holds several meshes —
// cross, bullets, keyLight, ...). Without this, thousands of pickups over a
// run leak geometry/material/light on the GPU.
function disposePickup(p: any) {
  scene.remove(p.mesh);
  p.mesh.traverse((child: any) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    if (child.isLight && child.dispose) child.dispose();
  });
}

function collectPickup(p) {
  if (p.type === 'health') {
    // N18: leave the pickup on the ground if the player is already full —
    // destroying it wasted the resource for no benefit.
    if (player.health >= CFG.MAX_HEALTH) return;
    player.health = Math.min(CFG.MAX_HEALTH, player.health + 25);
    showMessage('+25 HEALTH');
  } else if (p.type === 'ammo') {
    const idx = player.currentWeapon;
    if (player.ammo[idx] >= WEAPONS[idx].ammoMax) return; // N18
    player.ammo[idx] = Math.min(WEAPONS[idx].ammoMax, player.ammo[idx] + Math.ceil(WEAPONS[idx].ammoMax / 3));
    showMessage('+AMMO');
  } else if (p.type === 'weapon') {
    const wid = p.extra;
    // Show weapon swap UI — don't collect yet
    showWeaponSwap(p, wid);
    return; // Don't collect here — closeWeaponSwap handles it
  } else if (p.type === 'key') {
    player.keys++;
    showMessage('BRASS KEY ACQUIRED');
  }
  p.collected = true;
  disposePickup(p);
  playSound('pickup');
  game.score += 50;
}

// ═══════════════════════════════════════════
// SECTION: PROJECTILE UPDATE
// ═══════════════════════════════════════════
// N2: dispose a projectile's GPU resources (SphereGeometry + MeshBasicMaterial
// + child PointLight) on removal. Without this, ~900 projectiles over a long
// run leak geometry/material/light on the GPU.
function disposeProjectile(p: any) {
  scene.remove(p.mesh);
  p.mesh.traverse((child: any) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    if (child.isLight && child.dispose) child.dispose();
  });
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt; p.x += p.dx * dt; p.z += p.dz * dt;
    p.mesh.position.x = p.x; p.mesh.position.z = p.z;
    if (!isWalkable(p.x, p.z)) { spawnImpactSparks(p.x, CFG.PLAYER_HEIGHT, p.z); disposeProjectile(p); projectiles.splice(i, 1); playSound('hit'); continue; }
    let hit = false;
    for (const e of enemies) {
      if (e.state === 'dead') continue;
      const edx = e.x - p.x, edz = e.z - p.z;
      if (edx * edx + edz * edz < 1.0) {
        hitEnemy(e, p.damage);
        disposeProjectile(p); projectiles.splice(i, 1); hit = true; break;
      }
    }
    if (hit) continue;
    if (p.life <= 0) { disposeProjectile(p); projectiles.splice(i, 1); }
  }
}

// ═══════════════════════════════════════════
// SECTION: PARTICLE UPDATE
// ═══════════════════════════════════════════
// Dispose a particle's GPU resources and remove it from the scene. Particles
// are plain Meshes with their own geometry + MeshBasicMaterial (no .map), so
// disposing both is safe. Fixes the leak where removed particles left their
// geometry/material orphaned on the GPU.
function disposeParticle(p: any) {
  scene.remove(p.mesh);
  if (p.mesh.geometry) p.mesh.geometry.dispose();
  if (p.mesh.material) p.mesh.material.dispose();
}

function updateParticles(dt) {
  // Performance guard — cap total active particles
  while (particles.length > 150) {
    const idx = particles.findIndex(p => p.type !== 'ambient');
    if (idx === -1) break;
    disposeParticle(particles[idx]);
    particles.splice(idx, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (p.type === 'ambient') {
      if (p.subtype === 'embers' || p.subtype === 'embers_heavy') {
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.x += Math.sin(frameNow * 0.003 + i) * 0.003;
        p.mesh.position.z += Math.cos(frameNow * 0.002 + i * 0.7) * 0.002;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.abs(Math.sin(frameNow * 0.005 + i)) * 0.2;
        if (p.mesh.position.y > CFG.TILE * 0.8) {
          p.mesh.position.y = 0;
          p.mesh.position.x += (Math.random() - 0.5) * 2;
          p.mesh.position.z += (Math.random() - 0.5) * 2;
        }
      } else if (p.subtype === 'spores') {
        p.mesh.position.y += Math.sin(frameNow * 0.0005 + i) * 0.003;
        p.mesh.position.x += Math.sin(frameNow * 0.0008 + i * 1.3) * 0.002;
        p.mesh.position.z += Math.cos(frameNow * 0.0006 + i * 0.9) * 0.002;
        if (p.mesh.position.y > CFG.TILE * 0.3) p.mesh.position.y = 0.05;
        if (p.mesh.position.y < 0) p.mesh.position.y = 0.05;
      } else if (p.subtype === 'crystal_float') {
        p.mesh.position.y += Math.sin(frameNow * 0.001 + i * 2) * 0.002;
        p.mesh.position.x += Math.sin(frameNow * 0.0007 + i) * 0.001;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.15 + Math.abs(Math.sin(frameNow * 0.002 + i * 3)) * 0.25;
      } else if (p.subtype === 'pipe_steam') {
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += (p.vz || 0) * dt;
        const drift = p.mesh.position.y - (p.baseY || 0);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.15 - drift * 0.3);
        if (drift > 0.5) {
          p.mesh.position.y = p.baseY || 0;
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.15;
        }
      } else if (p.subtype === 'vent_steam') {
        // V5: ceiling-vent vapor — drifts DOWN, fades, resets at the ceiling.
        p.mesh.position.x += (p.vx || 0) * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += (p.vz || 0) * dt;
        const drop = (p.baseY || 0) - p.mesh.position.y;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.18 - drop * 0.25);
        if (drop > 0.6) {
          p.mesh.position.y = p.baseY || 0;
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.18;
        }
      } else {
        // Default dust: gentle upward drift
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.x += Math.sin(frameNow * 0.001 + i) * 0.002;
        if (p.mesh.position.y > CFG.TILE) p.mesh.position.y = 0;
      }
      continue;
    }
    p.life -= dt;
    if (p.life <= 0) { disposeParticle(p); particles.splice(i, 1); continue; }
    p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
    p.vy -= 5 * dt;
    if (p.type === 'steam' && p.expanding) p.mesh.scale.setScalar(1 + (1 - p.life / p.maxLife) * 3);
    p.mesh.material.opacity = p.life / p.maxLife;
  }
}

// ═══════════════════════════════════════════
// SECTION: EXIT CHECK
// ═══════════════════════════════════════════
function checkExit() {
  if (!currentMap) return;
  const gx = Math.floor(player.x / CFG.TILE), gz = Math.floor(player.y / CFG.TILE);
  const cell = currentMap.grid[gz * currentMap.width + gx];
  if (cell === 4) levelComplete();
  if (cell === 5) changeFloor(1);   // stairs up
  if (cell === 6) changeFloor(-1);  // stairs down
}

let floorTransitionCooldown = 0;

function changeFloor(direction) {
  if (floorTransitionCooldown > 0) return;
  if (!currentMapData || currentMapData.numFloors <= 1) return;
  const targetFloor = currentFloor + direction;
  if (targetFloor < 0 || targetFloor >= currentMapData.numFloors) return;

  floorTransitionCooldown = 1.0; // 1 second cooldown to prevent rapid toggling

  // Save player state
  const savedHealth = player.health;
  const savedWeapons = [...player.weapons];
  const savedAmmo = [...player.ammo];
  const savedKeys = player.keys;
  const savedWeapon = player.currentWeapon;
  const savedStamina = player.stamina;

  // Build new floor
  clearLevel();
  currentFloor = targetFloor;
  const map = currentMapData.floors[currentFloor];
  currentMap = map;
  const T = CFG.TILE;
  const W = map.width;
  const H = map.height;

  // Rebuild the floor geometry (reuse buildLevel logic but with existing mapData)
  // Instead of calling buildLevel (which re-fetches the map), we inline the build
  // Actually let's refactor: make buildLevel accept mapData + floorIdx
  // For now, call buildLevel with level index and floor
  buildLevel(game.level, targetFloor);
  buildWeaponModels();
  switchWeapon(savedWeapon);
  weaponMeshes.forEach((wm, i) => wm.visible = i === savedWeapon);

  // Restore player state
  player.health = savedHealth;
  player.weapons = savedWeapons;
  player.ammo = savedAmmo;
  player.keys = savedKeys;
  player.currentWeapon = savedWeapon;
  player.stamina = savedStamina;
  // N9 + V4-5: reset ALL transient state for the new floor (was only resetting
  // dashTimer/dashDir, leaving dashCooldown/sprinting/shootTimer/canShoot/bobActive
  // and the FX globals inconsistent with nextLevel/initGameState).
  resetTransients();

  // Place player at the corresponding stair on the new floor
  const targetStair = direction > 0 ? map.stairDown : map.stairUp;
  if (targetStair) {
    player.x = targetStair.x * T + T / 2;
    player.y = targetStair.y * T + T / 2;
  }

  showMessage(direction > 0 ? 'ASCENDING...' : 'DESCENDING...');
  playSound('door');
}

function formatTime(t) {
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}

function levelComplete() {
  game.state = 'levelComplete';
  document.body.classList.remove('in-game');
  game.totalKills += game.kills;
  game.totalTimer += game.timer;
  document.exitPointerLock();
  DOM.hud.style.display = 'none';
  // V4-14: cancel pending gameTimeouts (barrel chains, arena waves) and reset
  // arena state so they can't spawn ghost enemies/messages during the level-
  // complete screen (they only get cleaned on next clearLevel, leaving a gap).
  clearGameTimeouts();
  arenaState = { active: false, roomIdx: -1, wave: 0, totalWaves: 0, spawnQueue: [], msgTimer: 0, wavePending: false };
  // game.level is 0-indexed; MAX_LEVEL=30 means levels 0..29 (displayed LVL 1..30).
  // levelComplete() runs after finishing the current level, so trigger victory
  // when finishing level (MAX_LEVEL - 1) i.e. the 30th level — fixes off-by-one
  // that previously required finishing an extra 31st level (LVL 31) to win.
  if (game.level >= MAX_LEVEL - 1) {
    DOM.win.style.display = 'flex';
    DOM.winStats.innerHTML = `FINAL SCORE: ${game.score}<br>TOTAL KILLS: ${game.totalKills}<br>TOTAL TIME: ${formatTime(game.totalTimer)}`;
    document.getElementById('run-stats').innerHTML = buildRunStats();
    saveHighScore();
  } else {
    DOM.levelComplete.style.display = 'flex';
    DOM.levelStats.innerHTML = `SCORE: ${game.score}<br>KILLS: ${game.kills}<br>TIME: ${formatTime(game.timer)}`;
  }
}

// ═══════════════════════════════════════════
// SECTION: UPGRADE SYSTEM
// ═══════════════════════════════════════════
const ALL_UPGRADES = [
  { id: 'dmg', icon: '\u2694', name: 'BRASS ROUNDS', desc: '+25% weapon damage', apply: () => { WEAPONS.forEach(w => w.damage = Math.ceil(w.damage * 1.25)); } },
  { id: 'hp', icon: '\u2764', name: 'IRON PLATING', desc: '+30 max health', apply: () => { CFG.MAX_HEALTH += 30; player.health = Math.min(player.health + 30, CFG.MAX_HEALTH); } },
  { id: 'speed', icon: '\u26A1', name: 'STEAM PISTONS', desc: '+15% move speed', apply: () => { CFG.MOVE_SPEED *= 1.15; } },
  { id: 'regen', icon: '\u2728', name: 'AETHER SIPHON', desc: 'Passive HP regen (1/s)', apply: () => { game.hasRegen = true; } },
  { id: 'ammo', icon: '\u25CF', name: 'DEEP MAGAZINES', desc: '+50% ammo capacity', apply: () => { WEAPONS.forEach(w => w.ammoMax = Math.ceil(w.ammoMax * 1.5)); player.ammo = player.ammo.map((a, i) => Math.min(a, WEAPONS[i].ammoMax)); } },
  { id: 'firerate', icon: '\u2604', name: 'GEAR OVERCLOCK', desc: '+20% fire rate', apply: () => { WEAPONS.forEach(w => w.fireRate *= 0.8); } },
  { id: 'stamina', icon: '\u2615', name: 'PRESSURE TANK', desc: '+50% stamina capacity', apply: () => { /* stamina max is 100, we'll track a multiplier */ game.staminaMult = (game.staminaMult || 1) * 1.5; } },
  { id: 'dash', icon: '\u27A4', name: 'FLASH STEP', desc: '-40% dash cooldown', apply: () => { game.dashCdMult = (game.dashCdMult || 1) * 0.6; } },
  { id: 'headshot', icon: '\u2620', name: 'PRECISION GEARS', desc: 'Headshot zone +40% bigger', apply: () => { game.headshotBonus = (game.headshotBonus || 0) + 0.4; } },
  { id: 'combo', icon: '\u2605', name: 'CHAIN REACTION', desc: 'Combo timer +2s', apply: () => { game.comboTimerBonus = (game.comboTimerBonus || 0) + 2; } },
];

function showUpgradeScreen() {
  game.state = 'upgrading';
  document.body.classList.remove('in-game');
  DOM.upgrade.style.display = 'flex';

  // Pick 3 random upgrades
  const shuffled = [...ALL_UPGRADES].sort(() => Math.random() - 0.5);
  const choices = shuffled.slice(0, 3);

  const container = DOM.upgradeChoices;
  container.innerHTML = '';
  choices.forEach(upg => {
    const card = document.createElement('div');
    card.className = 'upgrade-card';
    card.innerHTML = `<div class="uc-icon">${upg.icon}</div><div class="uc-name">${upg.name}</div><div class="uc-desc">${upg.desc}</div>`;
    card.addEventListener('click', () => {
      upg.apply();
      DOM.upgrade.style.display = 'none';
      showMessage('UPGRADED: ' + upg.name);
      playSound('pickup');
      nextLevel();
    });
    container.appendChild(card);
  });
}

// ═══════════════════════════════════════════
// SECTION: RUN STATS & LEADERBOARD
// ═══════════════════════════════════════════
function buildRunStats() {
  const accuracy = game.totalShots > 0 ? Math.round(game.totalHits / game.totalShots * 100) : 0;
  const hsRate = game.totalHits > 0 ? Math.round(game.totalHeadshots / game.totalHits * 100) : 0;
  return `<br>ACCURACY: ${accuracy}%<br>HEADSHOT RATE: ${hsRate}%<br>BEST COMBO: x${game.bestCombo || 1}<br>SECRETS: ${game.secretsFound || 0}`;
}

function saveHighScore() {
  try {
    const scores = JSON.parse(localStorage.getItem('wolfenstom_scores') || '[]');
    scores.push({ score: game.score, level: game.level + 1, kills: game.totalKills, date: Date.now() });
    scores.sort((a, b) => b.score - a.score);
    localStorage.setItem('wolfenstom_scores', JSON.stringify(scores.slice(0, 10)));
  } catch (e) { /* localStorage not available */ }
}

// ═══════════════════════════════════════════
// SECTION: KILL FEED
// ═══════════════════════════════════════════
const killFeedEl = document.getElementById('kill-feed');
const killFeedEntries = [];

function addKillFeedEntry(text, isHeadshot) {
  const el = document.createElement('div');
  el.className = 'kill-entry' + (isHeadshot ? ' headshot' : '');
  el.textContent = text;
  killFeedEl.appendChild(el);
  killFeedEntries.push({ el, timer: 4.0 });
  // Max 5 entries
  while (killFeedEntries.length > 5) {
    const old = killFeedEntries.shift();
    old.el.remove();
  }
}

function updateKillFeed(dt) {
  for (let i = killFeedEntries.length - 1; i >= 0; i--) {
    killFeedEntries[i].timer -= dt;
    if (killFeedEntries[i].timer < 1) killFeedEntries[i].el.style.opacity = killFeedEntries[i].timer;
    if (killFeedEntries[i].timer <= 0) {
      killFeedEntries[i].el.remove();
      killFeedEntries.splice(i, 1);
    }
  }
}

// ═══════════════════════════════════════════
// SECTION: DAMAGE DIRECTION INDICATORS
// ═══════════════════════════════════════════
const dmgIndicators = [];

function showDamageDirection(enemyX, enemyZ) {
  // Compute relative angle from player to attacker
  const dx = enemyX - player.x;
  const dz = enemyZ - player.y;
  const attackAngle = Math.atan2(dx, -dz);
  let relAngle = attackAngle - player.angle;
  while (relAngle > Math.PI) relAngle -= Math.PI * 2;
  while (relAngle < -Math.PI) relAngle += Math.PI * 2;

  // Create indicator element
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;width:80px;height:10px;background:linear-gradient(90deg,transparent,rgba(255,40,20,0.8));opacity:0.9;transition:opacity 0.3s;pointer-events:none;`;

  // Position based on relative angle
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  const radius = Math.min(cx, cy) * 0.7;
  const screenAngle = -relAngle + Math.PI / 2; // adjust for screen coords
  el.style.left = (cx + Math.cos(screenAngle) * radius - 40) + 'px';
  el.style.top = (cy - Math.sin(screenAngle) * radius - 5) + 'px';
  el.style.transform = `rotate(${-relAngle}rad)`;

  document.getElementById('damage-indicators').appendChild(el);
  dmgIndicators.push({ el, timer: 1.0 });
}

function updateDamageIndicators(dt) {
  for (let i = dmgIndicators.length - 1; i >= 0; i--) {
    dmgIndicators[i].timer -= dt;
    if (dmgIndicators[i].timer < 0.5) dmgIndicators[i].el.style.opacity = dmgIndicators[i].timer * 2;
    if (dmgIndicators[i].timer <= 0) {
      dmgIndicators[i].el.remove();
      dmgIndicators.splice(i, 1);
    }
  }
}

// ═══════════════════════════════════════════
// SECTION: MUZZLE LIGHT + IMPACT DECALS
// ═══════════════════════════════════════════
let muzzleLight = null;

function flashMuzzleLight() {
  if (!muzzleLight) {
    muzzleLight = new THREE.PointLight(0xffaa44, 0, 8);
    scene.add(muzzleLight);
  }
  muzzleLight.position.set(player.x, CFG.PLAYER_HEIGHT, player.y);
  muzzleLight.intensity = 120;
}

function updateMuzzleLight(dt) {
  if (muzzleLight && muzzleLight.intensity > 0) {
    muzzleLight.intensity -= 800 * dt;
    if (muzzleLight.intensity < 0) muzzleLight.intensity = 0;
  }
}

const impactDecals = [];

function spawnImpactDecal(x, y, z) {
  const decal = new THREE.Mesh(
    new THREE.CircleGeometry(0.1 + Math.random() * 0.1, 6),
    new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
  );
  // Random orientation facing outward
  decal.position.set(x + (Math.random() - 0.5) * 0.1, y, z + (Math.random() - 0.5) * 0.1);
  decal.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
  scene.add(decal);
  impactDecals.push({ mesh: decal, timer: 8.0 });
  // Cap decals
  while (impactDecals.length > 30) {
    const old = impactDecals.shift();
    scene.remove(old.mesh);
    old.mesh.geometry.dispose();
    old.mesh.material.dispose();
  }
}

function updateImpactDecals(dt) {
  for (let i = impactDecals.length - 1; i >= 0; i--) {
    impactDecals[i].timer -= dt;
    if (impactDecals[i].timer < 2) impactDecals[i].mesh.material.opacity = impactDecals[i].timer / 2 * 0.6;
    if (impactDecals[i].timer <= 0) {
      scene.remove(impactDecals[i].mesh);
      impactDecals[i].mesh.geometry.dispose();
      impactDecals[i].mesh.material.dispose();
      impactDecals.splice(i, 1);
    }
  }
}

// ═══════════════════════════════════════════
// SECTION: ARENA WAVE SYSTEM
// ═══════════════════════════════════════════
let arenaState = { active: false, roomIdx: -1, wave: 0, totalWaves: 0, spawnQueue: [], msgTimer: 0, wavePending: false };

function checkArenaEntry() {
  if (arenaState.active || !currentMap) return;
  // Check if player entered a locked arena room
  const rooms = currentMap._rooms;
  if (!rooms) return;
  const pgx = player.x / CFG.TILE, pgy = player.y / CFG.TILE;
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (!r.lockedArena || r._arenaCleared) continue;
    if (pgx >= r.x && pgx < r.x + r.w && pgy >= r.y && pgy < r.y + r.h) {
      startArena(r, i);
      break;
    }
  }
}

function startArena(room, idx) {
  arenaState.active = true;
  arenaState.roomIdx = idx;
  arenaState.wave = 0;
  arenaState.totalWaves = 2 + Math.floor(game.level / 3);
  arenaState.totalWaves = Math.min(arenaState.totalWaves, 4);
  arenaState.msgTimer = 2;
  playSound('door');
  showMessage('ARENA LOCKED — SURVIVE');
  triggerShake(0.015, 0.4); // V5: softer/longer arena-entry shake
  spawnArenaWave(room);
}

function spawnArenaWave(room) {
  // V4-4: guard against firing outside active play (e.g. a residual timeout
  // after death/restart). Without this, a leftover gameTimeout(spawnArenaWave)
  // would still spawn enemies + show "WAVE x/y" on the death/complete screen.
  if (game.state !== 'playing' || !arenaState.active) return;
  arenaState.wavePending = false;
  arenaState.wave++;
  showMessage('WAVE ' + arenaState.wave + '/' + arenaState.totalWaves);
  const count = 2 + arenaState.wave + Math.floor(game.level / 4);
  const T = CFG.TILE;
  for (let i = 0; i < count; i++) {
    let ex = (room.x + 1 + Math.random() * (room.w - 2)) * T;
    let ez = (room.y + 1 + Math.random() * (room.h - 2)) * T;
    // Nudge away from furniture
    for (const f of furnitureObstacles) {
      const dx = ex - f.x, dz = ez - f.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < f.radius + 0.6) {
        if (dist < 0.01) { ex += f.radius + 0.8; }
        else { const push = (f.radius + 0.8 - dist); ex += (dx / dist) * push; ez += (dz / dist) * push; }
      }
    }
    const subtype = Math.random() < 0.5 ? 0 : (Math.random() < 0.7 ? 1 : 2);
    spawnEnemy(subtype, ex, ez);
  }
}

function updateArena(dt) {
  if (!arenaState.active) return;
  const room = currentMap._rooms[arenaState.roomIdx];
  // Count alive enemies in the room
  const T = CFG.TILE;
  let aliveInRoom = 0;
  enemies.forEach(e => {
    if (e.state === 'dead') return;
    const ex = e.x / T, ez = e.z / T;
    if (ex >= room.x && ex < room.x + room.w && ez >= room.y && ez < room.y + room.h) aliveInRoom++;
  });

  if (aliveInRoom === 0) {
    if (arenaState.wave < arenaState.totalWaves) {
      // Next wave after short delay — guard against rescheduling while a wave is already pending
      if (arenaState.wavePending) return;
      arenaState.wavePending = true;
      gameTimeout(() => spawnArenaWave(room), 1500);
    } else {
      // Arena cleared!
      arenaState.active = false;
      room._arenaCleared = true;
      showMessage('ARENA CLEARED');
      playSound('pickup');
      triggerShake(0.008, 0.3); // V5: softer/longer arena-clear shake
      // Drop bonus loot
      const cx = room.cx * T, cy = room.cy * T;
      spawnPickup('health', cx - T, cy);
      spawnPickup('ammo', cx + T, cy);
    }
  }
}

// ═══════════════════════════════════════════
// SECTION: LEVEL TRANSITIONS
// ═══════════════════════════════════════════
const transitionEl = document.getElementById('level-transition');

function fadeTransition(callback) {
  transitionEl.style.opacity = '1';
  gameTimeout(() => {
    callback();
    gameTimeout(() => { transitionEl.style.opacity = '0'; }, 100);
  }, 400);
}

// ═══════════════════════════════════════════
// SECTION: GAME LOOP
// ═══════════════════════════════════════════
let footstepTimer = 0;

function update(dt) {
  if (game.state !== 'playing') return;
  dt = Math.min(dt, 0.05);
  frameNow = Date.now();
  game.timer += dt;
  if (floorTransitionCooldown > 0) floorTransitionCooldown -= dt;
  if (pointerLockGrace > 0) pointerLockGrace -= dt;

  let moveX = 0, moveZ = 0;
  const forward = { x: Math.sin(player.angle), z: -Math.cos(player.angle) };
  const right = { x: Math.cos(player.angle), z: Math.sin(player.angle) };
  if (inputKeys['KeyW']) { moveX += forward.x; moveZ += forward.z; }
  if (inputKeys['KeyS']) { moveX -= forward.x; moveZ -= forward.z; }
  if (inputKeys['KeyA']) { moveX -= right.x; moveZ -= right.z; }
  if (inputKeys['KeyD']) { moveX += right.x; moveZ += right.z; }

  const moving = moveX !== 0 || moveZ !== 0;

  // Sprint logic
  const wantsSprint = inputKeys['ShiftLeft'] || inputKeys['ShiftRight'];
  player.sprinting = moving && wantsSprint && player.stamina > 0;
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - 30 * dt);
  } else {
    const regenRate = moving ? 30 : 55;
    player.stamina = Math.min(100 * (game.staminaMult || 1), player.stamina + regenRate * dt);
  }
  if (player.stamina <= 0) player.sprinting = false;

  // Dash logic — Space to dash in movement direction
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  if (inputKeys['Space'] && player.dashCooldown <= 0 && player.stamina >= 20 && moving) {
    const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
    player.dashDirX = moveX / len;
    player.dashDirZ = moveZ / len;
    player.dashTimer = 0.15;
    player.dashCooldown = 1.5 * (game.dashCdMult || 1);
    player.stamina -= 20;
    triggerShake(0.006, 0.15); // V5: softer/longer dash shake
    playSound('footstep');
  }
  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
    const dashSpeed = 30 * dt; // very fast
    const result = moveWithCollision(player.x, player.y, player.dashDirX * dashSpeed, player.dashDirZ * dashSpeed);
    player.x = result.x; player.y = result.z;
  }


  if (moving) {
    const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
    if (len > 0) { moveX /= len; moveZ /= len; }
    const speedMult = player.sprinting ? CFG.SPRINT_MULT : 1;
    const speed = CFG.MOVE_SPEED * speedMult * dt;
    const result = moveWithCollision(player.x, player.y, moveX * speed, moveZ * speed);
    player.x = result.x; player.y = result.z;
    player.bobPhase += dt * (player.sprinting ? 15 : 10);
    player.bobActive = true;
    footstepTimer -= dt;
    if (footstepTimer <= 0) { playSound('footstep'); footstepTimer = player.sprinting ? 0.28 : 0.4; }
  } else {
    player.bobActive = false;
  }

  player.shootTimer -= dt;
  if (mouseDown && game.state === 'playing') {
    const w = WEAPONS[player.currentWeapon];
    if (w.auto || player.canShoot) { shoot(); if (!w.auto) player.canShoot = false; }
  }
  if (!mouseDown) player.canShoot = true;

  if (weaponRecoil > 0) { weaponRecoil -= dt * 0.5; if (weaponRecoil < 0) weaponRecoil = 0; }
  if (muzzleFlash && muzzleFlash.material.opacity > 0) { muzzleFlash.material.opacity -= dt * 12; if (muzzleFlash.material.opacity < 0) muzzleFlash.material.opacity = 0; }

  const bobX = player.bobActive ? Math.sin(player.bobPhase) * 0.015 : 0;
  const bobY = player.bobActive ? Math.abs(Math.cos(player.bobPhase)) * 0.01 : 0;
  weaponGroup.position.set(0.35 + bobX, -0.3 + bobY - weaponRecoil, -0.5 + weaponRecoil * 0.5);

  if (weaponMeshes[0]?.userData.hammer) weaponMeshes[0].userData.hammer.rotation.x *= 0.9;
  if (weaponMeshes[1]) {
    if (player.currentWeapon === 1 && mouseDown) weaponMeshes[1].userData.spinAngle += dt * 20;
    weaponMeshes[1].children.forEach((c, i) => {
      if (i < 4) { const a = weaponMeshes[1].userData.spinAngle + (i / 4) * Math.PI * 2; c.position.x = Math.cos(a) * 0.06; c.position.y = Math.sin(a) * 0.06; }
    });
  }

  const cameraBobY = player.bobActive ? Math.sin(player.bobPhase * 2) * 0.04 : 0;
  // Reduce Motion: when enabled, skip the horror tremor AND screen shake —
  // both flash above 3 Hz and are unsafe for photosensitive players.
  let tremX = 0, tremY = 0;
  if (!reduceMotion) {
    // V5: horror tremor + screen shake are now low-pass-smoothed. Instead of
    // re-rolling white noise at 60Hz (visually nervous, can exceed 3Hz), we
    // re-roll a TARGET every ~80ms (horror) / ~50ms (shake) and lerp the actual
    // tremor toward it — the camera breathes at ~3-12Hz instead of jittering,
    // and amplitudes/fearFactor are reduced for a calmer feel.
    tremRetimer -= dt;
    if (tremRetimer <= 0) {
      tremRetimer = 0.08;
      const fearFactor = 1 + (1 - player.health / CFG.MAX_HEALTH) * 2;
      tremTargetX = (Math.random() - 0.5) * 0.0018 * fearFactor;
      tremTargetY = (Math.random() - 0.5) * 0.0018 * fearFactor;
      // Screen shake contribution to the target (exponential decay, not linear)
      if (screenShake.timer > 0) {
        const shakePct = screenShake.timer / screenShake.duration;
        const shakeAmt = screenShake.intensity * Math.exp(-3 * (1 - shakePct));
        tremTargetX += (Math.random() - 0.5) * shakeAmt;
        tremTargetY += (Math.random() - 0.5) * shakeAmt;
      }
    }
    // Smooth (lerp) toward the target — a low-pass at ~3Hz
    const k = 1 - Math.exp(-dt * 18);
    tremX += (tremTargetX - tremX) * k;
    tremY += (tremTargetY - tremY) * k;
    if (screenShake.timer > 0) {
      screenShake.timer -= dt;
      if (screenShake.timer <= 0) { screenShake.intensity = 0; screenShake.duration = 0; tremTargetX = 0; tremTargetY = 0; }
    }
  }
  camera.position.set(player.x, CFG.PLAYER_HEIGHT + cameraBobY, player.y);
  camera.rotation.set(player.pitch + tremY, -player.angle + tremX, 0, 'YXZ');

  // Per-lamp behavior
  const t = frameNow * 0.001;
  lampLights.forEach(({ light: l, behavior }, i) => {
    if (behavior === 'dead') { l.intensity = 0; return; }
    // Reduce Motion: hold each lamp at a steady intensity — no flicker, no
    // pulse, no random blackout. Falls back to a fixed value per behavior.
    if (reduceMotion) {
      if (behavior === 'flicker') { l.intensity = 55; return; }
      if (behavior === 'pulse') { l.intensity = 40; return; }
      if (behavior === 'dying') { l.intensity = 15; return; }
      l.intensity = 55; // normal
      return;
    }
    if (behavior === 'flicker') {
      // V5: was a hard on/off strobe (sin(t*30)+random ~5-60Hz) — a photosensitivity
      // hazard and visually aggressive. Now a slow ~0.95Hz sine breathing with a
      // gentle multiplicative modulation so the lamp dims/swells erratically but
      // smoothly instead of cutting to 0. Stays well under the 3Hz threshold.
      const base = 30 + Math.sin(t * 6 + i * 7) * 25;
      l.intensity = base * (0.7 + Math.random() * 0.3);
      return;
    }
    if (behavior === 'pulse') {
      // Slow breathe
      l.intensity = 30 + Math.sin(t * 1.5 + i * 2.3) * 25;
      return;
    }
    if (behavior === 'dying') {
      // Progressively dimmer with rare desperate flare
      const base = 15 + Math.sin(t * 0.5 + i) * 10;
      const flare = Math.random() < 0.005 ? 60 : 0;
      l.intensity = base + flare;
      return;
    }
    // Normal — gentle sway with rare blackout
    const base = Math.sin(t * 3 + i * 1.7) * 0.3 + 0.6;
    const blackout = Math.random() < 0.003 ? 0 : 1;
    l.intensity = 60 * base * blackout;
  });
  doors.forEach(d => {
    if (d.open) { d.openTimer += dt; d.mesh.position.y = d.origY + Math.min(d.openTimer * 3, 1) * CFG.TILE; if (d.mesh.position.y > d.origY + CFG.TILE) d.mesh.position.y = d.origY + CFG.TILE; }
  });

  // Random blackout event — biome-flavored. Reduce Motion disables this:
  // the blackout plunges the screen (especially deadly in the Abyss biome)
  // and is a flashing hazard.
  if (!reduceMotion && Math.random() < 0.0008) {
    const blackoutBiome = getBiome(game.level).name;
    lampLights.forEach(({ light: l }) => { l.intensity = 0; });
    playSound('hit');

    if (blackoutBiome === 'Laboratory') {
      // Electrical surge — flicker back quickly
      gameTimeout(() => {
        lampLights.forEach(({ light: l, behavior }) => { if (behavior !== 'dead') l.intensity = 80; });
        gameTimeout(() => {
          lampLights.forEach(({ light: l, behavior }) => { if (behavior !== 'dead') l.intensity = 40; });
        }, 100);
      }, 150);
    } else if (blackoutBiome === 'Abyss') {
      // Long darkness
      gameTimeout(() => {
        lampLights.forEach(({ light: l, behavior }) => { if (behavior !== 'dead') l.intensity = 20; });
      }, 800 + Math.random() * 1200);
    } else {
      // Default
      gameTimeout(() => {
        lampLights.forEach(({ light: l, behavior }) => { if (behavior !== 'dead') l.intensity = 40; });
      }, 300 + Math.random() * 700);
    }
  }

  // Lamps react to nearby shots — brief intensity spike
  if (muzzleLight && muzzleLight.intensity > 50) {
    lampLights.forEach(({ light: l, behavior }) => {
      if (behavior === 'dead') return;
      const dx = l.position.x - player.x, dz = l.position.z - player.y;
      if (dx * dx + dz * dz < (CFG.TILE * 4) ** 2) {
        l.intensity += 15;
      }
    });
  }

  updateEnemies(dt);
  updatePickups(dt);
  updateProjectiles(dt);
  updateParticles(dt);
  updateDamageNumbers(dt);
  updateCombo(dt);
  updateKillFeed(dt);
  updateDamageIndicators(dt);
  updateMuzzleLight(dt);
  updateImpactDecals(dt);
  wallDecorGears.forEach(g => { g.mesh.rotation.z += g.speed * dt; });
  // Chain sway
  wallDecorChains.forEach((chain, ci) => {
    chain.links.forEach((link, li) => {
      const sway = Math.sin(frameNow * 0.001 + ci * 2 + li * 0.5) * 0.01 * (li + 1);
      link.position.x = chain.basePositions[li] + sway;
    });
  });
  // Gauge needles oscillate
  wallDecorGauges.forEach(g => {
    g.needle.rotation.z = Math.sin(frameNow * 0.001 * g.speed) * g.range;
  });
  // Flickering screens
  wallDecorScreens.forEach(s => {
    // V4-8: the screen flicker can exceed 3 Hz and is a photosensitivity hazard —
    // freeze at a steady opacity in reduce motion.
    if (reduceMotion) { (s.face.material as THREE.MeshBasicMaterial).opacity = 0.9; return; }
    // V5: slowed the flicker from 5-20Hz (timer 0.05-0.2s) to ~1.1-2.5Hz
    // (timer 0.4-0.9s), with a shallower opacity dip and half the trigger proba,
    // so screens blink atmospherically rather than strobing.
    if ((s as any)._flickerTimer > 0) {
      (s as any)._flickerTimer -= dt;
      if ((s as any)._flickerTimer <= 0) (s.face.material as THREE.MeshBasicMaterial).opacity = 0.9;
    } else if (Math.random() < 0.01) {
      (s.face.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.random() * 0.3;
      s.line.position.y += (Math.random() - 0.5) * s.height * 0.8;
      (s as any)._flickerTimer = 0.4 + Math.random() * 0.5;
    }
  });
  checkArenaEntry();
  updateArena(dt);

  // Passive regen upgrade
  if (game.hasRegen && player.health < CFG.MAX_HEALTH) {
    player.health = Math.min(CFG.MAX_HEALTH, player.health + 1 * dt);
  }
  if (hitMarkerTimer > 0) hitMarkerTimer -= dt;
  checkExit();

  if (messageTimer > 0) { messageTimer -= dt; if (messageTimer <= 0) DOM.messageDisplay.style.opacity = '0'; }

  // Door interact hint — only on first level
  if (game.level === 0) {
    const nearDoor = doors.some(d => !d.open && !d.secret &&
      Math.sqrt((d.x * CFG.TILE + CFG.TILE / 2 - player.x) ** 2 + (d.y * CFG.TILE + CFG.TILE / 2 - player.y) ** 2) < CFG.TILE * 2);
    DOM.interactHint.style.opacity = nearDoor ? '1' : '0';
  } else {
    DOM.interactHint.style.opacity = '0';
  }

  updateHUD();
  updateMinimap();
}

// ═══════════════════════════════════════════
// SECTION: MENU BACKGROUND SCENE
// ═══════════════════════════════════════════
function buildMenuScene() {
  clearLevel();
  const menuLevel = Math.floor(Math.random() * 20);
  const menuMap = generateMap(menuLevel, []);
  const map = menuMap.floors[0];
  const biome = getBiome(menuLevel);
  const T = CFG.TILE;
  const W = map.width;
  const H = map.height;

  scene.fog = new THREE.FogExp2(biome.fog, CFG.FOG_DENSITY * 1.3);
  scene.background = new THREE.Color(biome.fog);
  scene.add(new THREE.AmbientLight(biome.ambient, biome.ambientI * 0.7));

  // Floor
  const floorGeo = new THREE.PlaneGeometry(W * T, H * T);
  floorGeo.rotateX(-Math.PI / 2);
  const floorTex = floorTexture.clone();
  floorTex.repeat.set(W * 2, H * 2); floorTex.needsUpdate = true;
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.position.set(W * T / 2, 0, H * T / 2);
  scene.add(floor);

  // Ceiling
  const ceilGeo = new THREE.PlaneGeometry(W * T, H * T);
  ceilGeo.rotateX(Math.PI / 2);
  const ceilTex = ceilingTexture.clone();
  ceilTex.repeat.set(W * 2, H * 2); ceilTex.needsUpdate = true;
  const ceil = new THREE.Mesh(ceilGeo, new THREE.MeshLambertMaterial({ map: ceilTex }));
  ceil.position.set(W * T / 2, T, H * T / 2);
  scene.add(ceil);

  // Walls
  const wallGeo = new THREE.BoxGeometry(T, T, T);
  menuWalkable = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cell = map.grid[y * W + x];
      if (cell === 1) {
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.set(x * T + T / 2, T / 2, y * T + T / 2);
        scene.add(wall);
      } else if (cell === 0) {
        menuWalkable.push({ x: x * T + T / 2, z: y * T + T / 2 });
      }
    }
  }

  // Gas lamps — simplified: just light + bulb
  let lampCount = 0;
  for (let y = 1; y < H - 1 && lampCount < 12; y++) {
    for (let x = 1; x < W - 1 && lampCount < 12; x++) {
      if (map.grid[y * W + x] !== 0) continue;
      if ((x + y * 3) % 10 !== 0) continue;
      const light = new THREE.PointLight(biome.lamp, 40, T * 5);
      light.position.set(x * T + T / 2, T * 0.75, y * T + T / 2);
      scene.add(light);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 6, 6),
        new THREE.MeshBasicMaterial({ color: CFG.COLORS.burnished })
      );
      bulb.position.copy(light.position);
      scene.add(bulb);
      lampCount++;
    }
  }

  // Initialize camera at a random walkable position
  if (menuWalkable.length > 0) {
    const start = menuWalkable[Math.floor(Math.random() * menuWalkable.length)];
    menuCameraState.current.set(start.x, 1.6, start.z);
    menuCameraState.target.set(start.x, 1.6, start.z);
    const lookAt = menuWalkable[Math.floor(Math.random() * menuWalkable.length)];
    menuCameraState.currentLook.set(lookAt.x, 1.4, lookAt.z);
    menuCameraState.targetLook.set(lookAt.x, 1.4, lookAt.z);
    menuCameraState.progress = 1; // trigger new target selection immediately
    camera.position.copy(menuCameraState.current);
    camera.lookAt(menuCameraState.currentLook);
  }
}

function updateMenuCamera(dt: number) {
  if (menuWalkable.length === 0) return;
  const state = menuCameraState;

  // Pick a new waypoint when we arrive at the current target
  if (state.progress >= 1) {
    state.current.copy(state.target);
    state.currentLook.copy(state.targetLook);

    // Prefer targets 3–8 tiles away for natural camera movement
    let best = menuWalkable[Math.floor(Math.random() * menuWalkable.length)];
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = menuWalkable[Math.floor(Math.random() * menuWalkable.length)];
      const dx = candidate.x - state.current.x;
      const dz = candidate.z - state.current.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > CFG.TILE * 3 && dist < CFG.TILE * 8) {
        best = candidate;
        break;
      }
    }
    state.target.set(best.x, 1.4 + Math.random() * 0.4, best.z);

    const lookCandidate = menuWalkable[Math.floor(Math.random() * menuWalkable.length)];
    state.targetLook.set(lookCandidate.x, 1.2 + Math.random() * 0.6, lookCandidate.z);

    state.progress = 0;
    state.speed = 0.08 + Math.random() * 0.1;
  }

  state.progress += state.speed * dt;
  if (state.progress > 1) state.progress = 1;

  // Smoothstep easing
  const t = state.progress * state.progress * (3 - 2 * state.progress);

  camera.position.lerpVectors(state.current, state.target, t);
  const lookPos = new THREE.Vector3().lerpVectors(state.currentLook, state.targetLook, t);
  camera.lookAt(lookPos);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  if (game.state === 'menu') {
    updateMenuCamera(dt);
  } else {
    update(dt);
  }
  renderer.render(scene, camera);
}

// ═══════════════════════════════════════════
// SECTION: GAME FLOW
// ═══════════════════════════════════════════
// V4-5/15: centralized reset of ALL transient player + FX state. Called at every
// boundary that starts a fresh play context (new run, new level, new floor) so no
// half-charged shot, mid-dash, screen shake, or lingering message can bleed across.
function resetTransients() {
  // Player movement/firing transients
  player.dashTimer = 0; player.dashCooldown = 0; player.dashDirX = 0; player.dashDirZ = 0;
  player.sprinting = false; player.bobActive = false; player.shootTimer = 0; player.canShoot = true;
  // FX / HUD transients (only decremented in update() during 'playing', so they
  // would otherwise linger into the next run/level and fire residual effects).
  screenShake = { intensity: 0, duration: 0, timer: 0 };
  messageTimer = 0;
  hitMarkerTimer = 0;
  weaponRecoil = 0;
  footstepTimer = 0;
  pointerLockGrace = 0;
  floorTransitionCooldown = 0;
}

function initGameState() {
  // Restore pristine WEAPONS / CFG before any other reset: ALL_UPGRADES mutate
  // these globals in place (e.g. w.damage *= 1.25, CFG.MAX_HEALTH += 30), so
  // without this a subsequent run would inherit the previous run's bonuses.
  WEAPONS.forEach((w, i) => { Object.assign(w, ORIG_WEAPONS[i]); });
  Object.assign(CFG, ORIG_CFG);
  game.level = 0; game.score = 0; game.timer = 0; game.totalTimer = 0; game.kills = 0; game.totalKills = 0;
  game.totalShots = 0; game.totalHits = 0; game.totalHeadshots = 0; game.bestCombo = 0; game.secretsFound = 0;
  game.weaponsDropped = [];
  game.hasRegen = false;
  game.dashCdMult = 1;
  game.headshotBonus = 0;
  game.comboTimerBonus = 0;
  game.staminaMult = 1;
  currentMapData = null;
  combo.count = 0; combo.timer = 0; combo.multiplier = 1;
  player.health = CFG.MAX_HEALTH; player.weapons = [true, false, false]; player.currentWeapon = 0; player.ammo = [12, 0, 0]; player.keys = 0; player.shootTimer = 0; player.stamina = 100; player.sprinting = false;
  // N14/N17 + V4-5/15: reset ALL transient state (movement, firing, FX, HUD)
  // so a new run can't start mid-dash, mid-cooldown, with a half-charged shot,
  // or with residual shake/message carried over from the previous run.
  resetTransients();
  buildLevel(0); buildWeaponModels();
}

function startGame() {
  initGameState();
  game.state = 'briefing';
  document.body.classList.add('in-game');
  DOM.splash.style.display = 'none';
  DOM.death.style.display = 'none';
  DOM.win.style.display = 'none';
  DOM.pause.style.display = 'none';
  // V4-10: close the leaderboard panel when leaving the splash for a run.
  const lbPanel = document.getElementById('leaderboard-panel'); if (lbPanel) lbPanel.style.display = 'none';
  DOM.hud.style.display = 'none';
  DOM.briefing.style.display = 'flex';
}

function deployFromBriefing() {
  if (game.state !== 'briefing') return;
  resetInputState();
  DOM.briefing.style.display = 'none';
  DOM.hud.style.display = 'block';
  game.state = 'playing';
  document.body.classList.add('in-game');
  pointerLockGrace = 1.0; requestPointerLock(); startAmbient(getBiome(game.level).name);
}

function nextLevel() {
  fadeTransition(() => {
    resetInputState();
    game.level++; game.timer = 0; game.kills = 0;
    currentMapData = null;
    player.ammo[player.currentWeapon] = WEAPONS[player.currentWeapon].ammoMax;
    buildLevel(game.level, 0); buildWeaponModels();
    startAmbient(getBiome(game.level).name);
    switchWeapon(player.currentWeapon);
    weaponMeshes.forEach((wm, i) => wm.visible = i === player.currentWeapon);
    DOM.levelComplete.style.display = 'none';
    DOM.upgrade.style.display = 'none';
    DOM.death.style.display = 'none';
    DOM.pause.style.display = 'none';
    DOM.hud.style.display = 'block';
    // N14 + V4-5/15: reset ALL transient state for the new level.
    resetTransients();
    game.state = 'playing'; document.body.classList.add('in-game');
    pointerLockGrace = 1.0; requestPointerLock();
  });
}

function restartGame() {
  DOM.death.style.display = 'none';
  DOM.win.style.display = 'none';
  DOM.pause.style.display = 'none';
  // V4-10: close the leaderboard panel so it doesn't linger over the splash menu.
  const lbPanel = document.getElementById('leaderboard-panel'); if (lbPanel) lbPanel.style.display = 'none';
  document.body.classList.remove('in-game');
  // N5: stop ambient audio so drones/percussion don't keep firing on the menu.
  stopAmbient();
  // N6/F-21: reset arena state and cancel pending game timeouts so an orphaned
  // arena wave or barrel chain can't fire on the menu / next run.
  arenaState = { active: false, roomIdx: -1, wave: 0, totalWaves: 0, spawnQueue: [], msgTimer: 0, wavePending: false };
  clearGameTimeouts();
  buildMenuScene();
  game.state = 'menu';
  DOM.hud.style.display = 'none';
  DOM.splash.style.display = 'flex';
}

// Reset all input state to prevent phantom movement / firing after a state
// transition (tab switch, blur, pause, level change, ...). Called at every
// transition boundary — never during normal 'playing' gameplay.
function resetInputState() {
  for (const k in inputKeys) inputKeys[k] = false;
  mouseDown = false;
  player.shooting = false;
}

function pauseGame() {
  if (game.state !== 'playing') return;
  resetInputState();
  document.body.classList.remove('in-game');
  game.state = 'paused';
  document.exitPointerLock();
  DOM.pause.style.display = 'flex';
  DOM.pauseLevel.textContent = game.level + 1;
  DOM.hud.style.display = 'none';
}

function resumeGame() {
  if (game.state !== 'paused') return;
  resetInputState();
  game.state = 'playing';
  document.body.classList.add('in-game');
  DOM.pause.style.display = 'none';
  DOM.hud.style.display = 'block';
  pointerLockGrace = 1.0; requestPointerLock();
}

// ═══════════════════════════════════════════
// SECTION: EVENT LISTENERS
// ═══════════════════════════════════════════
document.getElementById('btn-play').addEventListener('click', () => {
  if (game.state !== 'menu') return; // guard against double-click / double-init
  if (audioCtx.state === 'suspended') audioCtx.resume(); startGame();
});
document.getElementById('btn-briefing-start').addEventListener('click', deployFromBriefing);
document.getElementById('btn-controls').addEventListener('click', () => { const info = document.getElementById('controls-info'); info.style.display = info.style.display === 'none' ? 'block' : 'none'; });
// Leaderboard: read the saved high scores (previously written by saveHighScore
// but never displayed) and render them in the splash panel.
function renderLeaderboard() {
  const el = document.getElementById('leaderboard-entries');
  if (!el) return;
  let scores: any[] = [];
  try { const parsed = JSON.parse(localStorage.getItem('wolfenstom_scores') || '[]'); scores = Array.isArray(parsed) ? parsed : []; } catch { scores = []; }
  if (scores.length === 0) { el.innerHTML = '<div style="opacity:0.7">NO DESCENTS RECORDED — BEGIN YOUR FIRST RUN</div>'; return; }
  el.innerHTML = scores.map((s, i) => {
    const d = new Date(s.date || 0);
    const dateStr = d instanceof Date && !isNaN(d.getTime()) ? `${d.getDate()}/${d.getMonth() + 1}` : '—';
    return `<div><span style="color:#fff">${(i + 1).toString().padStart(2, '0')}.</span> ${s.score} pts — LVL ${s.level} — ${s.kills} kills — ${dateStr}</div>`;
  }).join('');
}
document.getElementById('btn-leaderboard').addEventListener('click', () => {
  const panel = document.getElementById('leaderboard-panel');
  if (!panel) return;
  if (panel.style.display === 'none') { renderLeaderboard(); panel.style.display = 'block'; }
  else panel.style.display = 'none';
});
document.getElementById('btn-restart').addEventListener('click', restartGame);
document.getElementById('btn-next-level').addEventListener('click', () => {
  DOM.levelComplete.style.display = 'none';
  showUpgradeScreen();
});
document.getElementById('btn-win-restart').addEventListener('click', restartGame);
document.getElementById('btn-resume').addEventListener('click', resumeGame);
document.getElementById('btn-pause-restart').addEventListener('click', restartGame);
// Reduce Motion toggle in the pause menu.
const reduceMotionLabel = document.getElementById('reduce-motion-state');
function syncReduceMotionLabel() { if (reduceMotionLabel) reduceMotionLabel.textContent = reduceMotion ? 'ON' : 'OFF'; }
document.getElementById('btn-reduce-motion').addEventListener('click', () => {
  setReduceMotion(!reduceMotion);
  syncReduceMotionLabel();
});
document.getElementById('swap-current').addEventListener('click', () => closeWeaponSwap(false));
document.getElementById('swap-new').addEventListener('click', () => closeWeaponSwap(true));
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ── Robustness listeners (sticky keys, audio leak, pointer lock) ────────────

// Auto-pause when the tab/window becomes hidden to avoid sticky keys and
// audio context leaks while the game keeps running in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'playing') pauseGame();
});

// When the window loses focus, reset all input state (a keyup may never fire)
// and auto-pause if the user was actively playing. This prevents phantom
// movement / firing when returning to the window.
window.addEventListener('blur', () => {
  resetInputState();
  if (game.state === 'playing') pauseGame();
});

// Surface pointer-lock failures (e.g. user agent blocked the lock) so they
// aren't silently swallowed.
document.addEventListener('pointerlockerror', () => {
  console.error('[Wolfenstom3D] Pointer lock request failed/refused.');
  showMessage('POINTER LOCK REFUSED — CLICK TO RESUME');
});

// Block the native context menu while in-game so a right-click doesn't break
// pointer lock.
document.addEventListener('contextmenu', e => {
  if (game.state === 'playing') e.preventDefault();
});

// ── Boot ─────────────────────────────────────────────────────────────────────
// Skip starting the render/menu loop entirely if WebGL init failed at boot.
if (!(document.body as any).__wolfenstomFatal) {
  // Apply the initial Reduce Motion state — setReduceMotion toggles BOTH the
  // reduce-motion and reduce-motion-off body classes (V4-9), so an explicit
  // OFF in localStorage correctly overrides the OS prefers-reduced-motion.
  setReduceMotion(reduceMotion);
  syncReduceMotionLabel();
  buildMenuScene();
  animate();
}
