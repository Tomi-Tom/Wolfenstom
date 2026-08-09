/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                            core/angles.ts  */
/*                                                                            */
/*   Convention d'angle du jeu (sin / -cos) et repliement dans ]-PI, PI],     */
/*   jusqu'ici reecrits a la main a chaque usage. Isoles ici sans aucune      */
/*   dependance graphique : c'est la seule facon de les verifier hors         */
/*   navigateur, et un decalage de convention se voit alors immediatement.    */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/** Ramene un ecart d'angle dans ]-PI, PI] pour tourner par le plus court chemin. */
export function shortestAngle(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Angle monde d'un vecteur (dx, dz) : meme convention que raycast. */
export function angleTo(dx: number, dz: number): number {
  return Math.atan2(dx, -dz);
}

/**
 * Rotation Y a poser sur un modele dont l'avant local est +Z, pour qu'il
 * regarde vraiment dans la direction du cap.
 *
 * `rotation.y = cap` enverrait ce +Z sur (sin, +cos) : juste en X, miroite en
 * Z par rapport a la convention du jeu. L'automate montrerait alors son dos a
 * ce qu'il vise. Le demi-tour retablit l'accord.
 */
export function facingToRotationY(facing: number): number {
  return Math.PI - facing;
}
