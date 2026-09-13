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
import { decodeSeed, encodeSeed, getRunSeed } from '../core/seed';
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
  return `<br>PRÉCISION : ${accuracy}%`
    + `<br>TAUX DE TIRS À LA TÊTE : ${headshotRate}%`
    + `<br>MEILLEURE CHAÎNE : x${Math.max(1, game.bestCombo)}`
    + `<br>SECRETS : ${game.secretsFound}`
    // Injecte en innerHTML par les deux ecrans de fin : la graine vient donc
    // de encodeSeed (chiffres et majuscules), jamais d'une saisie relayee.
    + `<br>GRAINE : ${encodeSeed(getRunSeed())}`;
}

/** Enregistre la partie courante dans le tableau des scores. */
/**
 * Meilleur score enregistre avant la partie courante, ou `null` s'il n'y en a
 * aucun. A lire **avant** saveHighScore(), sinon la descente qu'on vient de
 * terminer s'y trouve deja et se compare a elle-meme.
 */
export function bestScoreBeforeThisRun(): number | null {
  const scores = loadHighScores();
  if (scores.length === 0) return null;
  // Le tri est fait a l'ecriture, mais un fichier migre depuis l'ancien
  // format peut arriver dans n'importe quel ordre : on prend le maximum.
  return scores.reduce((best, entry) => Math.max(best, entry.score), 0);
}

export function saveHighScore(): void {
  const scores = loadHighScores();
  scores.push({
    score: game.score,
    level: game.level + 1,
    kills: game.totalKills,
    date: Date.now(),
    seed: encodeSeed(getRunSeed()),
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
    empty.textContent = 'AUCUNE DESCENTE ENREGISTRÉE — LANCEZ VOTRE PREMIÈRE PARTIE';
    DOM.leaderboardEntries.appendChild(empty);
    return;
  }

  DOM.leaderboardEntries.replaceChildren();
  scores.forEach((entry, i) => {
    const date = new Date(entry.date || 0);
    const label = Number.isNaN(date.getTime())
      ? '—'
      : `${date.getDate()}/${date.getMonth() + 1}`;

    // La graine vient du stockage local : elle est relue par decodeSeed avant
    // affichage, pour ne jamais montrer un code qui ne redonnerait pas la
    // carte annoncee.
    const decoded = entry.seed ? decodeSeed(entry.seed) : null;
    const seedLabel = decoded === null ? '—' : encodeSeed(decoded);

    const row = document.createElement('div');
    const rank = document.createElement('span');
    rank.style.color = '#fff';
    rank.textContent = `${String(i + 1).padStart(2, '0')}.`;
    row.appendChild(rank);
    // Construit en noeuds de texte plutot qu'en HTML : les valeurs viennent du
    // stockage local et ne doivent jamais etre interpretees comme du markup.
    row.appendChild(document.createTextNode(
      ` ${entry.score} pts — NIV ${entry.level} — ${entry.kills} élim. — ${seedLabel} — ${label}`,
    ));
    DOM.leaderboardEntries.appendChild(row);
  });
}
