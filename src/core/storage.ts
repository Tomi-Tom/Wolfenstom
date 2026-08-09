/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           core/storage.ts  */
/*                                                                            */
/*   Persistance locale : scores et preferences. Tout passe par un prefixe    */
/*   unique et tolere un localStorage indisponible (navigation privee,        */
/*   quota plein) sans jamais interrompre la partie.                          */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

const PREFIX = 'wolfenstom3d.';

/** Ancienne cle des scores, conservee le temps de migrer les sauvegardes. */
const LEGACY_SCORES_KEY = 'wolfenstom_scores';

const SCORES_KEY = `${PREFIX}scores`;
const REDUCE_MOTION_KEY = `${PREFIX}reduceMotion`;

/** Version du schema des scores — permet de rejeter les formats inconnus. */
const SCORES_VERSION = 1;

export interface HighScore {
  score: number;
  level: number;
  kills: number;
  /** Horodatage de fin de partie, en millisecondes epoch. */
  date: number;
  /**
   * Forme encodee, directement affichable et stable en JSON. Champ optionnel :
   * les entrees v1 restent valides.
   */
  seed?: string;
}

interface ScoresFile {
  v: number;
  entries: HighScore[];
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Stockage indisponible : la partie continue, seule la sauvegarde est perdue.
  }
}

/** Tableau des scores, du meilleur au moins bon. */
export function loadHighScores(): HighScore[] {
  const current = readRaw(SCORES_KEY);
  if (current) {
    try {
      const parsed = JSON.parse(current) as ScoresFile;
      if (parsed?.v === SCORES_VERSION && Array.isArray(parsed.entries)) return parsed.entries;
    } catch {
      // Contenu corrompu : on repart d'un tableau vide plutot que de planter.
    }
  }

  // Migration depuis l'ancien format : un tableau nu sous une autre cle.
  const legacy = readRaw(LEGACY_SCORES_KEY);
  if (legacy) {
    try {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed)) {
        saveHighScores(parsed as HighScore[]);
        return parsed as HighScore[];
      }
    } catch {
      // Ancien contenu illisible : on l'ignore.
    }
  }
  return [];
}

/** Enregistre les dix meilleurs scores. */
export function saveHighScores(entries: HighScore[]): void {
  const top = [...entries].sort((a, b) => b.score - a.score).slice(0, 10);
  writeRaw(SCORES_KEY, JSON.stringify({ v: SCORES_VERSION, entries: top } satisfies ScoresFile));
}

/** Preference « mouvement reduit », ou `null` si le joueur n'a jamais choisi. */
export function loadReduceMotion(): boolean | null {
  const stored = readRaw(REDUCE_MOTION_KEY);
  if (stored === null) return null;
  return stored === '1';
}

export function saveReduceMotion(enabled: boolean): void {
  writeRaw(REDUCE_MOTION_KEY, enabled ? '1' : '0');
}
