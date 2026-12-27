/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                          poche/icones.ts   */
/*                                                                            */
/*   Les pictogrammes du telephone, en traits. Dessines ici parce que les     */
/*   emojis changent de tete d'un appareil a l'autre et que le jeu            */
/*   n'embarque aucun fichier image.                                          */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

const svg = (corps: string, boite = '0 0 24 24'): string =>
  `<svg class="ico" viewBox="${boite}" aria-hidden="true">${corps}</svg>`;

export const ICONES = {
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  porte: svg('<path d="M4 21V3h16v18"/><path d="M12 18V9m-4 4 4-4 4 4"/>'),
  esquive: svg('<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>'),
  viseur: svg('<circle cx="12" cy="12" r="6.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>'),
  reglages: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>'),
  scores: svg('<path d="M4 20V12h5v8M9.5 20V5h5v15M15 20v-5h5v5"/>'),
  graine: svg('<circle cx="8" cy="8" r="4.5"/><path d="M11.2 11.2 20 20M16 16l2.5-2.5"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.5"/>'),
  cle: svg('<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4"/>'),
};

/** Silhouettes des trois armes, dans l'ordre de WEAPONS. */
export const ARMES_ICONES = [
  svg('<path d="M3 5h22v5H13l-1 3H9l-2 7H3l2-8H3z"/>', '0 1 30 18'),
  svg('<path d="M2 7h13v-3h22M15 7h22M15 10h22M2 7v7h6l2 5h4l-1-5h5v-4"/>', '0 2 39 18'),
  svg('<path d="M3 6h14V3h20v13H17v-3h-4l-1 6H8l1-6H3zM31 3v13"/>', '1 1 38 20'),
];

/** Une icone par amelioration, par identifiant de ALL_UPGRADES. */
export const AMELIORATIONS_ICONES: Record<string, string> = {
  dmg: svg('<path d="M9 21V9c0-3 1.5-5 3-7 1.5 2 3 4 3 7v12zM9 17h6"/>'),
  hp: svg('<path d="M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6zM12 8v8M8 12h8"/>'),
  speed: svg('<path d="M4 4h16v5H4zM12 9v6M8 15h8v5H8zM3 13h2M3 17h2M19 13h2M19 17h2"/>'),
  regen: svg('<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14a3 3 0 0 0 3 3"/>'),
  ammo: svg('<path d="M6 3h12v18H6zM9 7h6M9 11h6M9 15h6"/>'),
  firerate: svg('<circle cx="12" cy="12" r="5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>'),
  stamina: svg('<path d="M7 6h10v15H7zM9.5 6V3h5v3M7 13h10"/><path d="M12 10v7"/>'),
  dash: svg('<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>'),
  headshot: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>'),
  combo: svg('<circle cx="7" cy="12" r="4"/><circle cx="17" cy="12" r="4"/><path d="M9 12h6"/>'),
};
