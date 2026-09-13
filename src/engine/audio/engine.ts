/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                      engine/audio/engine.ts */
/*                                                                            */
/*   Synthese sonore : tout le son du jeu est genere a la volee par Web Audio */
/*   (aucun fichier audio). Ce module fournit le contexte, la chaine maitre   */
/*   et un interpreteur de couches declaratives — les sons eux-memes sont     */
/*   decrits comme des donnees dans sfx.ts et ambient.ts.                     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/* ---------- Contexte et chaine maitre ---------- */

type WindowWithLegacyAudio = Window & { webkitAudioContext?: typeof AudioContext };

export const audioCtx: AudioContext = new (
  window.AudioContext || (window as WindowWithLegacyAudio).webkitAudioContext!
)();

/**
 * Chaine maitre : masterGain -> compresseur -> sortie. Le compresseur ecrete
 * les pics quand plusieurs sons se superposent (arene, chaine d'explosions).
 */
export const masterGain = audioCtx.createGain();
masterGain.gain.value = 0.7;

const compressor = audioCtx.createDynamicsCompressor();
masterGain.connect(compressor);
compressor.connect(audioCtx.destination);

/** Reprend le contexte suspendu — les navigateurs le gelent avant interaction. */
export function resumeAudio(): void {
  if (audioCtx.state === 'suspended') void audioCtx.resume();
}

/**
 * Regle le volume general, de 0 (coupe) a 1. C'est le point d'entree du
 * reglage partage de la collection (`tombp.volume`, voir arcade/volume.ts) :
 * le jeu ne decide plus seul de sa puissance sonore.
 *
 * La rampe evite le clic que produirait un saut de gain sur un son en cours.
 */
export function setMasterVolume(volume: number): void {
  const borne = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  masterGain.gain.setTargetAtTime(borne, audioCtx.currentTime, 0.05);
}

/* ---------- Description declarative d'un son ---------- */

/** Mode de transition vers une valeur d'enveloppe. */
type Ramp = 'set' | 'lin' | 'exp';

/**
 * Point d'enveloppe : [decalage en secondes depuis le debut de la couche,
 * valeur cible, mode de transition]. La cible accepte une fonction pour les
 * sons dont la hauteur est retiree au hasard a chaque declenchement.
 */
export type EnvelopePoint = [number, number | (() => number), Ramp];

/** Filtre optionnel insere entre la source et le gain. */
export interface FilterSpec {
  type: BiquadFilterType;
  /** Frequence de coupure ; une fonction la randomise a chaque declenchement. */
  freq: number | (() => number);
  q?: number;
}

interface BaseLayer {
  /** Decalage de demarrage par rapport au declenchement du son. */
  delay?: number;
  /** Duree de vie de la couche, en secondes. */
  duration: number;
  filter?: FilterSpec;
  gainEnv: EnvelopePoint[];
}

/** Couche oscillateur : une hauteur qui evolue. */
export interface OscLayer extends BaseLayer {
  kind: 'osc';
  type: OscillatorType;
  /** Frequence de depart, en Hz. Une fonction permet de la randomiser. */
  freq: number | (() => number);
  /** Evolution de la hauteur apres le depart. */
  freqEnv?: EnvelopePoint[];
}

/** Couche bruit : rafale de bruit blanc a decroissance exponentielle. */
export interface NoiseLayer extends BaseLayer {
  kind: 'noise';
  /** Constante de temps de la decroissance du bruit, en secondes. */
  decay: number;
}

export type SoundLayer = OscLayer | NoiseLayer;

/** Un son est simplement une pile de couches jouees ensemble. */
export interface SoundSpec {
  layers: SoundLayer[];
}

/* ---------- Interpreteur ---------- */

/**
 * Applique une enveloppe a un AudioParam.
 *
 * `exp` ne tolere ni zero ni valeur negative : on borne a une valeur infime,
 * ce qui correspond a l'usage historique (rampes vers 0.001).
 */
function applyEnvelope(param: AudioParam, env: EnvelopePoint[], start: number): void {
  for (const [dt, target, ramp] of env) {
    const at = start + dt;
    const value = typeof target === 'function' ? target() : target;
    if (ramp === 'set') param.setValueAtTime(value, at);
    else if (ramp === 'lin') param.linearRampToValueAtTime(value, at);
    else param.exponentialRampToValueAtTime(Math.max(value, 0.0001), at);
  }
}

function buildFilter(spec: FilterSpec): BiquadFilterNode {
  const filter = audioCtx.createBiquadFilter();
  filter.type = spec.type;
  filter.frequency.value = typeof spec.freq === 'function' ? spec.freq() : spec.freq;
  if (spec.q !== undefined) filter.Q.value = spec.q;
  return filter;
}

/** Bruit blanc a decroissance exponentielle, materialise dans un buffer. */
function buildNoiseBuffer(duration: number, decay: number): AudioBuffer {
  const length = Math.max(1, Math.floor(audioCtx.sampleRate * duration));
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  const decaySamples = audioCtx.sampleRate * decay;
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / decaySamples);
  }
  return buffer;
}

/**
 * Joue une couche et cable sa liberation : chaque noeud est deconnecte a la
 * fin, sinon le graphe Web Audio grossit indefiniment au fil de la partie.
 */
function playLayer(layer: SoundLayer, now: number): void {
  const start = now + (layer.delay ?? 0);
  const stop = start + layer.duration;

  const gain = audioCtx.createGain();
  applyEnvelope(gain.gain, layer.gainEnv, start);

  const filter = layer.filter ? buildFilter(layer.filter) : null;
  const tail: AudioNode[] = filter ? [filter, gain] : [gain];

  let source: AudioScheduledSourceNode;
  if (layer.kind === 'osc') {
    const osc = audioCtx.createOscillator();
    osc.type = layer.type;
    const base = typeof layer.freq === 'function' ? layer.freq() : layer.freq;
    osc.frequency.setValueAtTime(base, start);
    if (layer.freqEnv) applyEnvelope(osc.frequency, layer.freqEnv, start);
    source = osc;
  } else {
    const noise = audioCtx.createBufferSource();
    noise.buffer = buildNoiseBuffer(layer.duration, layer.decay);
    source = noise;
  }

  let node: AudioNode = source;
  for (const next of tail) node = node.connect(next);
  node.connect(masterGain);

  source.onended = () => {
    source.disconnect();
    for (const n of tail) n.disconnect();
  };
  source.start(start);
  source.stop(stop);
}

/** Joue toutes les couches d'un son, immediatement ou a une date donnee. */
export function playSpec(spec: SoundSpec, when = audioCtx.currentTime): void {
  for (const layer of spec.layers) playLayer(layer, when);
}
