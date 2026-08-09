/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           ui/runStats.ts   */
/*                                                                            */
/*   Bilan de partie et tableau des meilleures descentes.                     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { DOM } from '../core/dom';
import { game } from '../core/state';
import { loadHighScores, saveHighScores } from '../core/storage';

/** Recapitulatif de precision affiche sur les ecrans de fin. */
export function buildRunStats(): string {
  const accuracy = game.totalShots > 0
    ? Math.round(game.totalHits / game.totalShots * 100)
    : 0;
  const headshotRate = game.totalHits > 0
    ? Math.round(game.totalHeadshots / game.totalHits * 100)
    : 0;
  return `<br>ACCURACY: ${accuracy}%`
    + `<br>HEADSHOT RATE: ${headshotRate}%`
    + `<br>BEST COMBO: x${Math.max(1, game.bestCombo)}`
    + `<br>SECRETS: ${game.secretsFound}`;
}

/** Enregistre la partie courante dans le tableau des scores. */
export function saveHighScore(): void {
  const scores = loadHighScores();
  scores.push({
    score: game.score,
    level: game.level + 1,
    kills: game.totalKills,
    date: Date.now(),
  });
  saveHighScores(scores);
}

/** Remplit le panneau des meilleures descentes de l'ecran titre. */
export function renderLeaderboard(): void {
  const scores = loadHighScores();
  if (scores.length === 0) {
    DOM.leaderboardEntries.replaceChildren();
    const empty = document.createElement('div');
    empty.style.opacity = '0.7';
    empty.textContent = 'NO DESCENTS RECORDED — BEGIN YOUR FIRST RUN';
    DOM.leaderboardEntries.appendChild(empty);
    return;
  }

  DOM.leaderboardEntries.replaceChildren();
  scores.forEach((entry, i) => {
    const date = new Date(entry.date || 0);
    const label = Number.isNaN(date.getTime())
      ? '—'
      : `${date.getDate()}/${date.getMonth() + 1}`;

    const row = document.createElement('div');
    const rank = document.createElement('span');
    rank.style.color = '#fff';
    rank.textContent = `${String(i + 1).padStart(2, '0')}.`;
    row.appendChild(rank);
    // Construit en noeuds de texte plutot qu'en HTML : les valeurs viennent du
    // stockage local et ne doivent jamais etre interpretees comme du markup.
    row.appendChild(document.createTextNode(
      ` ${entry.score} pts — LVL ${entry.level} — ${entry.kills} kills — ${label}`,
    ));
    DOM.leaderboardEntries.appendChild(row);
  });
}
