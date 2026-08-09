/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     engine/audio/ambient.ts */
/*                                                                            */
/*   Nappe sonore de fond : bourdon permanent, evenements d'horreur           */
/*   aleatoires et signatures propres a chaque biome. Chaque piste se         */
/*   replanifie elle-meme avec un delai variable pour ne jamais devenir       */
/*   previsible.                                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { game } from '../../core/state';
import { playSpec, type SoundSpec } from './engine';

const between = (min: number, max: number) => () => min + Math.random() * (max - min);

/**
 * Piste d'ambiance : se declenche toutes les `everyMs` (+ jusqu'a `jitterMs`)
 * et tire une option au sort. La probabilite non couverte par `options` est du
 * silence — l'absence de son fait partie de l'ambiance.
 */
interface AmbientTrack {
  id: string;
  everyMs: number;
  jitterMs: number;
  /** Restreint la piste a un biome ; absent = toutes les profondeurs. */
  biome?: string;
  options: { chance: number; spec: SoundSpec }[];
}

/* ---------- Bourdon permanent ---------- */

const DRONE: SoundSpec = {
  layers: [
    {
      kind: 'osc', type: 'sine', freq: between(28, 36), duration: 3,
      gainEnv: [[0, 0.06, 'set'], [1.5, 0.08, 'lin'], [3, 0, 'lin']],
    },
    {
      // Harmonique dissonante, decalee d'une demi-seconde.
      kind: 'osc', type: 'sine', freq: between(55, 60), delay: 0.5, duration: 2.5,
      gainEnv: [[0, 0, 'set'], [1, 0.03, 'lin'], [2.5, 0, 'lin']],
    },
  ],
};

/* ---------- Evenements d'horreur ---------- */

const CLANG: SoundSpec = {
  layers: [{
    kind: 'osc', type: 'triangle', freq: between(800, 1400),
    freqEnv: [[0.3, 100, 'exp']], duration: 0.4,
    gainEnv: [[0, 0.04, 'set'], [0.4, 0.001, 'exp']],
  }],
};

const WHISPER: SoundSpec = {
  layers: [{
    kind: 'noise', duration: 1.5, decay: 0.6,
    filter: { type: 'bandpass', freq: between(600, 1000), q: 5 },
    gainEnv: [[0, 0, 'set'], [0.3, 0.04, 'lin'], [1.5, 0, 'lin']],
  }],
};

const STEAM_BURST: SoundSpec = {
  layers: [{
    kind: 'noise', duration: 0.6, decay: 0.2,
    filter: { type: 'highpass', freq: 2000 },
    gainEnv: [[0, 0.06, 'set'], [0.6, 0.001, 'exp']],
  }],
};

/* ---------- Signatures de biome ---------- */

const WATER_DRIP: SoundSpec = {
  layers: [{
    kind: 'osc', type: 'sine', freq: between(2000, 3000),
    freqEnv: [[0.05, 800, 'exp']], duration: 0.1,
    gainEnv: [[0, 0.03, 'set'], [0.08, 0.001, 'exp']],
  }],
};

const ELECTRIC_BUZZ: SoundSpec = {
  layers: [{
    kind: 'osc', type: 'sawtooth', freq: between(60, 80), duration: 0.8,
    gainEnv: [[0, 0.02, 'set'], [0.3, 0.04, 'lin'], [0.8, 0, 'lin']],
  }],
};

const ETHEREAL_SWEEP: SoundSpec = {
  layers: [{
    kind: 'osc', type: 'sine', freq: between(200, 400),
    freqEnv: [[1.5, between(800, 1200), 'lin']], duration: 1.5,
    gainEnv: [[0, 0, 'set'], [0.8, 0.03, 'lin'], [1.5, 0, 'lin']],
  }],
};

const DEEP_RUMBLE: SoundSpec = {
  layers: [{
    kind: 'noise', duration: 1, decay: 0.4,
    filter: { type: 'lowpass', freq: between(200, 300) },
    gainEnv: [[0, 0.04, 'set'], [1, 0.001, 'exp']],
  }],
};

const METAL_GROAN: SoundSpec = {
  layers: [{
    kind: 'osc', type: 'triangle', freq: between(40, 70),
    freqEnv: [[2.5, 20, 'lin']], duration: 2.5,
    gainEnv: [[0, 0, 'set'], [1, 0.05, 'lin'], [2.5, 0, 'lin']],
  }],
};

/**
 * Toutes les pistes d'ambiance. Ajouter une signature de biome = ajouter une
 * entree ici ; le moteur ci-dessous n'a pas besoin d'etre touche.
 * Foundry n'a pas de piste dediee : il s'appuie sur les evenements d'horreur.
 */
const AMBIENT_TRACKS: AmbientTrack[] = [
  { id: 'drone',  everyMs: 3000, jitterMs: 0,    options: [{ chance: 1, spec: DRONE }] },
  {
    id: 'horror', everyMs: 4000, jitterMs: 6000,
    options: [
      { chance: 0.30, spec: CLANG },
      { chance: 0.20, spec: WHISPER },
      { chance: 0.15, spec: STEAM_BURST },
    ],
  },
  { id: 'drip',   everyMs: 3000, jitterMs: 4000, biome: 'Catacombs',  options: [{ chance: 0.60, spec: WATER_DRIP }] },
  { id: 'buzz',   everyMs: 3000, jitterMs: 4000, biome: 'Laboratory', options: [{ chance: 0.40, spec: ELECTRIC_BUZZ }] },
  { id: 'sweep',  everyMs: 3000, jitterMs: 4000, biome: 'Void',       options: [{ chance: 0.30, spec: ETHEREAL_SWEEP }] },
  { id: 'rumble', everyMs: 3000, jitterMs: 4000, biome: 'Inferno',    options: [{ chance: 0.50, spec: DEEP_RUMBLE }] },
  { id: 'groan',  everyMs: 3000, jitterMs: 4000, biome: 'Abyss',      options: [{ chance: 0.15, spec: METAL_GROAN }] },
];

/* ---------- Ordonnanceur ---------- */

const pending = new Set<ReturnType<typeof setTimeout>>();
let active = false;

/** Tirage pondere : un seul jet, le reliquat de probabilite reste silencieux. */
function pickOption(track: AmbientTrack): SoundSpec | null {
  let roll = Math.random();
  for (const option of track.options) {
    if (roll < option.chance) return option.spec;
    roll -= option.chance;
  }
  return null;
}

function schedule(track: AmbientTrack): void {
  if (!active) return;
  const delay = track.everyMs + Math.random() * track.jitterMs;
  const id = setTimeout(() => {
    pending.delete(id);
    if (!active) return;
    // Le jeu peut etre en pause ou sur un ecran de fin : on continue a
    // planifier, mais sans emettre — la nappe reprend seule a la reprise.
    if (game.state === 'playing') {
      const spec = pickOption(track);
      if (spec) playSpec(spec);
    }
    schedule(track);
  }, delay);
  pending.add(id);
}

/** Demarre la nappe correspondant au biome donne. */
export function startAmbient(biomeName?: string): void {
  stopAmbient();
  active = true;
  for (const track of AMBIENT_TRACKS) {
    if (track.biome && track.biome !== biomeName) continue;
    schedule(track);
  }
}

/** Coupe la nappe et annule toutes les emissions en attente. */
export function stopAmbient(): void {
  active = false;
  pending.forEach((id) => clearTimeout(id));
  pending.clear();
}
