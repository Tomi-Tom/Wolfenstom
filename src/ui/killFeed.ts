/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           ui/killFeed.ts   */
/*                                                                            */
/*   Journal des eliminations, en haut a droite. Les entrees s'effacent       */
/*   d'elles-memes et le journal ne depasse jamais quelques lignes.           */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { CFG } from '../config/constants';
import { DOM } from '../core/dom';

interface KillEntry {
  el: HTMLElement;
  timer: number;
}

const entries: KillEntry[] = [];

/** Duree de vie d'une ligne, et instant ou elle commence a s'effacer. */
const ENTRY_LIFE = 4;
const ENTRY_FADE = 1;

/** Ajoute une ligne au journal des eliminations. */
export function addKillFeedEntry(text: string, isHeadshot: boolean): void {
  const el = document.createElement('div');
  el.className = isHeadshot ? 'kill-entry headshot' : 'kill-entry';
  el.textContent = text;
  DOM.killFeed.appendChild(el);
  entries.push({ el, timer: ENTRY_LIFE });

  while (entries.length > CFG.MAX_KILL_FEED) entries.shift()!.el.remove();
}

export function updateKillFeed(dt: number): void {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    entry.timer -= dt;
    if (entry.timer < ENTRY_FADE) entry.el.style.opacity = String(entry.timer);
    if (entry.timer <= 0) {
      entry.el.remove();
      entries.splice(i, 1);
    }
  }
}

/** Vide le journal, au changement de niveau ou de partie. */
export function clearKillFeed(): void {
  for (const entry of entries) entry.el.remove();
  entries.length = 0;
}
