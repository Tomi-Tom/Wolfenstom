/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                            test/setup.ts   */
/*                                                                            */
/*   Bouchons navigateur pour les tests. jsdom ne fournit ni canvas 2D ni     */
/*   Web Audio ; sans eux, importer `game/flow.ts` — qui charge en cascade    */
/*   les textures procedurales et le moteur audio — leve une exception au     */
/*   chargement du module, avant meme le premier test.                        */
/*                                                                            */
/*   Aucun test de ce socle ne verifie un pixel dessine ou un son joue,       */
/*   seulement l'etat du jeu et le DOM : ces bouchons sont donc silencieux.   */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/**
 * Chaque methode du contexte renvoie le bouchon lui-meme : un degrade cree par
 * `createRadialGradient` accepte ainsi ses `addColorStop` sans rien dessiner.
 */
function make2dContextStub(): CanvasRenderingContext2D {
  const stub: Record<string, unknown> = new Proxy({} as Record<string, unknown>, {
    get(_target, prop) {
      if (prop === 'canvas') return undefined;
      return () => stub;
    },
    set() { return true; },
  });
  return stub as unknown as CanvasRenderingContext2D;
}

HTMLCanvasElement.prototype.getContext = function stubbedGetContext(type: string) {
  if (type === '2d') return make2dContextStub();
  // webgl/webgl2 : null, comme un navigateur sans acceleration materielle.
  // core/renderer.ts bascule alors sur son moteur de rendu inerte existant.
  return null;
} as typeof HTMLCanvasElement.prototype.getContext;

class FakeAudioParam {
  value = 0;
  setValueAtTime(): FakeAudioParam { return this; }
  linearRampToValueAtTime(): FakeAudioParam { return this; }
  exponentialRampToValueAtTime(): FakeAudioParam { return this; }
  setTargetAtTime(): FakeAudioParam { return this; }
}

class FakeAudioNode {
  connect<T>(destination: T): T { return destination; }
  disconnect(): void {}
}

class FakeGainNode extends FakeAudioNode { gain = new FakeAudioParam(); }

class FakeBiquadFilterNode extends FakeAudioNode {
  type = 'lowpass';
  frequency = new FakeAudioParam();
  Q = new FakeAudioParam();
}

class FakeScheduledSource extends FakeAudioNode {
  buffer: unknown = null;
  frequency = new FakeAudioParam();
  type = 'sine';
  onended: (() => void) | null = null;
  start(): void {}
  stop(): void { this.onended?.(); }
}

class FakeAudioContext {
  currentTime = 0;
  sampleRate = 44100;
  state: 'running' | 'suspended' = 'running';
  destination = new FakeAudioNode();
  createGain(): FakeGainNode { return new FakeGainNode(); }
  createDynamicsCompressor(): FakeAudioNode { return new FakeAudioNode(); }
  createBiquadFilter(): FakeBiquadFilterNode { return new FakeBiquadFilterNode(); }
  createOscillator(): FakeScheduledSource { return new FakeScheduledSource(); }
  createBufferSource(): FakeScheduledSource { return new FakeScheduledSource(); }
  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data, sampleRate, length, numberOfChannels: channels };
  }
  resume(): Promise<void> { this.state = 'running'; return Promise.resolve(); }
}

(window as unknown as { AudioContext: typeof FakeAudioContext }).AudioContext = FakeAudioContext;
