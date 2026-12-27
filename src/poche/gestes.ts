/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          poche/gestes.ts   */
/*                                                                            */
/*   La grammaire des deux pouces, sans DOM ni horloge : lecture du manche,   */
/*   courbe du regard, coup de piston. Tout ce qui se regle au ressenti est   */
/*   ici, donc tout ce qui se teste aussi.                                    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/* ---------- Le manche ---------- */

/** Course utile du pouce, en pixels CSS. */
export const RAYON = 48;
/** Fraction du rayon en dessous de laquelle on ne bouge pas. */
const ZONE_MORTE = 0.2;
/** On sprinte en poussant au-dela de la bague, jamais par accident dedans. */
const SPRINT = 1.3;
/**
 * Au-dela, la base suit le pouce. Sans cela, un pouce parti loin doit refaire
 * tout le chemin avant que le demi-tour ne soit lu.
 */
const SUIVI = 1.55;

export interface LectureManche {
  /** Direction de longueur 1, ou nulle dans la zone morte. */
  avant: number;
  droite: number;
  sprint: boolean;
  /** Base eventuellement tiree par le pouce. */
  baseX: number;
  baseY: number;
  /** Position du pommeau par rapport a la base, bridee a la course utile. */
  pommeauX: number;
  pommeauY: number;
}

export function lireManche(baseX: number, baseY: number, x: number, y: number): LectureManche {
  let dx = x - baseX;
  let dy = y - baseY;
  let distance = Math.hypot(dx, dy);
  const limite = RAYON * SUIVI;
  if (distance > limite) {
    const trop = (distance - limite) / distance;
    baseX += dx * trop;
    baseY += dy * trop;
    dx = x - baseX;
    dy = y - baseY;
    distance = limite;
  }
  const nx = distance > 0 ? dx / distance : 0;
  const ny = distance > 0 ? dy / distance : 0;
  const bride = Math.min(distance, RAYON);
  const actif = distance >= RAYON * ZONE_MORTE;
  return {
    avant: actif ? -ny : 0,
    droite: actif ? nx : 0,
    sprint: distance >= RAYON * SPRINT,
    baseX,
    baseY,
    pommeauX: nx * bride,
    pommeauY: ny * bride,
  };
}

/* ---------- Le regard ---------- */

export const SENSIBILITE_MIN = 1;
export const SENSIBILITE_MAX = 10;
export const SENSIBILITE_DEFAUT = 5;

/** Radians par pixel au cran du milieu : la valeur du jeu depuis l'origine. */
const REGARD_BASE = 0.0055;
/** Chaque cran ajoute ou retire environ un sixieme. */
const PAR_CRAN = 1.18;
/** La course verticale utile est courte : la meme vitesse y serait nerveuse. */
const PART_VERTICALE = 0.62;

/**
 * Gain selon la vitesse du doigt, en pixels par milliseconde. Un geste lent
 * vise, un geste vif retourne : le meme pouce doit savoir poser le reticule
 * sur un oeil d'automate et regarder derriere lui sans s'y reprendre.
 */
export function gainRegard(vitesse: number): number {
  const t = Math.min(1, Math.max(0, (vitesse - 0.12) / 1.5));
  return 0.75 + 1.25 * t * t * (3 - 2 * t);
}

/** Rotation a appliquer pour un deplacement du doigt. */
export function tourner(
  dx: number, dy: number, dtMs: number, cran: number,
): { lacet: number; tangage: number } {
  const vitesse = Math.hypot(dx, dy) / Math.max(4, dtMs);
  const sens = REGARD_BASE * PAR_CRAN ** (cran - SENSIBILITE_DEFAUT) * gainRegard(vitesse);
  return { lacet: dx * sens, tangage: -dy * sens * PART_VERTICALE };
}

/* ---------- Le coup de piston ---------- */

/** Temps laisse au pouce pour se reposer apres s'etre leve. */
const REPOSE_MS = 240;
/** Temps laisse au second coup pour atteindre la bague. */
const FRAPPE_MS = 150;

/**
 * Le geste signature : relacher le manche et le repousser d'un coup sec, comme
 * un piston. Le personnage esquive dans la direction poussee, sans que le
 * pouce droit quitte la visee.
 *
 * Deux conditions, parce qu'une esquive coute de l'endurance : le pouce doit
 * se reposer aussitot apres s'etre leve, **et** traverser toute la course en
 * un instant. Un pouce qu'on recentre tranquillement ne remplit jamais la
 * seconde.
 */
export class CoupDePiston {
  private leveA = -Infinity;
  private poseA = -Infinity;
  private arme = false;
  private pousse = false;

  poser(t: number): void {
    this.arme = t - this.leveA <= REPOSE_MS;
    this.poseA = t;
    this.pousse = false;
  }

  /** Vrai une seule fois, a l'instant ou le second coup touche la bague. */
  pousser(distance: number, t: number): boolean {
    if (distance >= RAYON * 0.6) this.pousse = true;
    if (!this.arme) return false;
    if (t - this.poseA > FRAPPE_MS) { this.arme = false; return false; }
    if (distance < RAYON * 0.85) return false;
    this.arme = false;
    return true;
  }

  /** Le premier coup ne compte que si le manche a vraiment ete pousse. */
  lever(t: number): void {
    this.leveA = this.pousse ? t : -Infinity;
    this.arme = false;
  }
}

/* ---------- La finesse d'image ---------- */

/** Densites de rendu essayees, de la plus nette a la plus legere. */
const PALIERS = [2, 1.6, 1.3, 1.1, 0.9, 0.75];
/** Images observees avant de decider. La mediane ignore les a-coups isoles. */
const FENETRE = 40;
/** Au-dela de 21 ms par image (48 images par seconde), on allege. */
const TROP_LENT = 21;
/** Un allegement qui ne fait pas gagner 8 % n'est pas la bonne reponse. */
const GAIN_UTILE = 0.92;

/**
 * Choisit la densite de rendu d'apres les images reellement produites. Un
 * telephone ne dit pas ce que vaut sa puce ; il le montre en deux secondes.
 *
 * Baisser la densite ne sert que si c'est la puce graphique qui peine : quand
 * un allegement ne change rien, on revient d'un cran et on n'insiste pas.
 */
export class Finesse {
  private readonly durees: number[] = [];
  private index: number;
  private avant = 0;
  private bloque = false;

  constructor(private readonly max: number) {
    const depart = PALIERS.findIndex((p) => p <= Math.min(max, 1.6));
    this.index = depart < 0 ? PALIERS.length - 1 : depart;
  }

  get densite(): number { return Math.min(this.max, PALIERS[this.index]); }

  /** Repart de zero : changement d'etage, retour de pause, rotation. */
  oublier(): void { this.durees.length = 0; }

  /** Note une duree d'image ; vrai si la densite vient de changer. */
  noter(ms: number): boolean {
    this.durees.push(ms);
    if (this.durees.length < FENETRE) return false;
    const mediane = this.durees.sort((a, b) => a - b)[FENETRE >> 1];
    this.durees.length = 0;
    if (this.bloque) return false;

    if (this.avant > 0 && mediane > this.avant * GAIN_UTILE) {
      this.bloque = true;
      this.avant = 0;
      this.index -= 1;
      return true;
    }
    this.avant = 0;
    if (mediane <= TROP_LENT || this.index >= PALIERS.length - 1) return false;
    this.avant = mediane;
    this.index += 1;
    return true;
  }
}
