/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                         engine/audio/sfx.ts */
/*                                                                            */
/*   Banque des effets sonores ponctuels, decrite en donnees. Ajouter un son  */
/*   = ajouter une entree ici et son identifiant dans SoundId (core/types).   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import type { SoundId } from '../../core/types';
import { playSpec, resumeAudio, type SoundSpec } from './engine';

/** Hauteur tiree au hasard dans un intervalle, reevaluee a chaque tir. */
const between = (min: number, max: number) => () => min + Math.random() * (max - min);

/** Decroissance standard vers le silence : maintien puis chute exponentielle. */
const decayTo = (peak: number, duration: number): [number, number, 'set' | 'exp'][] => [
  [0, peak, 'set'],
  [duration, 0.001, 'exp'],
];

/**
 * Arpege de ramassage : quatre notes montantes, chacune decalee de 80 ms,
 * avec une attaque courte et une extinction douce.
 */
const PICKUP_ARPEGGIO: SoundSpec['layers'] = [440, 554, 659, 880].map((freq, i) => ({
  kind: 'osc' as const,
  type: 'sine' as const,
  freq,
  delay: i * 0.08,
  duration: 0.15,
  gainEnv: [
    [0, 0, 'set'],
    [0.02, 0.12, 'lin'],
    [0.15, 0.001, 'exp'],
  ],
}));

export const SFX: Record<SoundId, SoundSpec> = {
  /** Pistolet : corps grave filtre en bande + claquement aigu. */
  pistol: {
    layers: [
      {
        kind: 'osc', type: 'sawtooth', freq: 800, freqEnv: [[0.1, 100, 'exp']],
        filter: { type: 'bandpass', freq: 2000, q: 2 },
        duration: 0.15, gainEnv: decayTo(0.3, 0.15),
      },
      {
        kind: 'osc', type: 'sine', freq: 3200, freqEnv: [[0.08, 1200, 'exp']],
        duration: 0.1, gainEnv: decayTo(0.15, 0.1),
      },
    ],
  },

  /** Repeteur : impulsion carree breve, hauteur variable pour eviter la mitraille monotone. */
  repeater: {
    layers: [
      {
        kind: 'osc', type: 'square', freq: between(400, 600), freqEnv: [[0.06, 80, 'exp']],
        duration: 0.06, gainEnv: decayTo(0.15, 0.06),
      },
    ],
  },

  /** Canon : detonation de bruit grave passe-bas. */
  cannon: {
    layers: [
      {
        kind: 'noise', duration: 0.5, decay: 0.15,
        filter: { type: 'lowpass', freq: 300 },
        gainEnv: decayTo(0.4, 0.5),
      },
    ],
  },

  /** Pas du joueur : impact sourd et court. */
  footstep: {
    layers: [
      {
        kind: 'osc', type: 'sine', freq: between(80, 110), freqEnv: [[0.08, 40, 'exp']],
        duration: 0.08, gainEnv: decayTo(0.08, 0.08),
      },
    ],
  },

  /** Mort d'automate : chute de hauteur longue + eclat metallique aigu. */
  enemy_death: {
    layers: [
      {
        kind: 'osc', type: 'sawtooth', freq: 600, freqEnv: [[0.5, 30, 'exp']],
        duration: 0.5, gainEnv: decayTo(0.2, 0.5),
      },
      {
        kind: 'noise', duration: 0.4, decay: 0.15,
        filter: { type: 'highpass', freq: 3000 },
        gainEnv: decayTo(0.15, 0.4),
      },
    ],
  },

  /** Porte : grincement par paliers de hauteur. */
  door: {
    layers: [
      {
        kind: 'osc', type: 'sawtooth', freq: 60,
        freqEnv: [[0.1, 80, 'set'], [0.2, 50, 'set'], [0.3, 70, 'set']],
        duration: 0.4, gainEnv: decayTo(0.15, 0.4),
      },
    ],
  },

  /**
   * Le souffle d'un seuil qui s'ouvre : de l'air qui passe sous la dalle, et
   * le coup sourd du contrepoids. Il double `door`, qui ne dit que le
   * mecanisme — c'est le souffle qui fait sentir le volume derriere.
   */
  doorOpen: {
    layers: [
      {
        kind: 'noise', duration: 0.3, decay: 0.12,
        filter: { type: 'lowpass', freq: 500 },
        gainEnv: [[0, 0.1, 'set'], [0.3, 0.001, 'exp']],
      },
      {
        kind: 'osc', type: 'sine', freq: 90, duration: 0.15,
        gainEnv: [[0, 0.08, 'set'], [0.15, 0.001, 'exp']],
      },
    ],
  },

  /** Le refus d'une grille verrouillee : un cliquetis sec, et rien d'autre. */
  doorRefused: {
    layers: [
      {
        kind: 'osc', type: 'square', freq: 220, duration: 0.06,
        gainEnv: [[0, 0.06, 'set'], [0.06, 0.001, 'exp']],
      },
    ],
  },

  /** Les engrenages d'un automate abattu qui roulent au sol. */
  gearsSpill: {
    layers: [
      {
        kind: 'osc', type: 'triangle', freq: 1800, duration: 0.08,
        gainEnv: [[0, 0.05, 'set'], [0.08, 0.001, 'exp']],
      },
      {
        kind: 'osc', type: 'triangle', freq: 2400, delay: 0.05, duration: 0.08,
        gainEnv: [[0, 0.04, 'set'], [0.08, 0.001, 'exp']],
      },
      {
        kind: 'osc', type: 'triangle', freq: 1500, delay: 0.11, duration: 0.1,
        gainEnv: [[0, 0.04, 'set'], [0.1, 0.001, 'exp']],
      },
    ],
  },

  pickup: { layers: PICKUP_ARPEGGIO },

  /** Degat subi : coup mat descendant. */
  hit: {
    layers: [
      {
        kind: 'osc', type: 'sawtooth', freq: 200, freqEnv: [[0.1, 50, 'exp']],
        duration: 0.1, gainEnv: decayTo(0.2, 0.1),
      },
    ],
  },

  /** Tir a la tete : craquement metallique, ping aigu et grondement bref. */
  headshot: {
    layers: [
      {
        kind: 'osc', type: 'square', freq: 1800, freqEnv: [[0.08, 200, 'exp']],
        duration: 0.1, gainEnv: decayTo(0.35, 0.1),
      },
      {
        kind: 'osc', type: 'sine', freq: 4000, freqEnv: [[0.15, 2000, 'exp']],
        duration: 0.2, gainEnv: decayTo(0.2, 0.2),
      },
      {
        kind: 'noise', duration: 0.12, decay: 0.04,
        gainEnv: decayTo(0.25, 0.12),
      },
    ],
  },

  /** Ennemi en alerte : jet de vapeur et cloche metallique. */
  enemy_alert: {
    layers: [
      {
        kind: 'noise', duration: 0.15, decay: 0.05,
        filter: { type: 'highpass', freq: 2000 },
        gainEnv: decayTo(0.08, 0.15),
      },
      {
        kind: 'osc', type: 'sine', freq: 1200, freqEnv: [[0.1, 400, 'exp']],
        duration: 0.12, gainEnv: decayTo(0.06, 0.12),
      },
    ],
  },

  /** Tir ennemi : version etouffee et lointaine du tir du joueur. */
  enemy_shoot: {
    layers: [
      {
        kind: 'osc', type: 'sawtooth', freq: 300, freqEnv: [[0.08, 60, 'exp']],
        duration: 0.1, gainEnv: decayTo(0.07, 0.1),
      },
    ],
  },

  /** Pas d'automate : plus lourd et plus grave que celui du joueur. */
  enemy_step: {
    layers: [
      {
        kind: 'osc', type: 'sine', freq: between(50, 70), freqEnv: [[0.06, 25, 'exp']],
        duration: 0.06, gainEnv: decayTo(0.04, 0.06),
      },
    ],
  },
};

/** Joue un effet sonore ponctuel. */
export function playSound(id: SoundId): void {
  const spec = SFX[id];
  if (!spec) return;
  resumeAudio();
  playSpec(spec);
}
