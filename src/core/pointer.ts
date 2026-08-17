/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                           core/pointer.ts  */
/*                                                                            */
/*   Verrouillage du pointeur, et detection de l'appareil tactile. Ce module   */
/*   ne depend de rien : il est importe aussi bien par le deroulement de la    */
/*   partie que par la couche tactile, qui elle en depend.                     */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/**
 * Vrai sur un appareil ou le doigt est le seul pointeur.
 *
 * `(hover: none) and (pointer: coarse)` plutot que `maxTouchPoints > 0` : un
 * portable a ecran tactile a bien des points de contact, mais il a aussi une
 * souris, un clavier et un verrouillage du pointeur qui marche. Lui poser des
 * joysticks a l'ecran serait une regression. La question n'est pas « peut-on
 * toucher cet ecran », c'est « le doigt est-il le seul moyen de viser ».
 *
 * Evalue une fois : la valeur ne change pas en cours de partie, et un
 * `matchMedia` reevalue a chaque image couterait pour rien.
 */
export const TOUCH_DEVICE: boolean =
  typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(hover: none) and (pointer: coarse)').matches;

/**
 * Verrouille la souris sur un element, si tant est que ca ait un sens.
 *
 * Deux gardes, et chacune couvre un plantage reel : Safari iOS n'expose pas du
 * tout `requestPointerLock` — l'appeler y leve une TypeError qui remonte
 * jusqu'a la boucle de jeu —, et sur un appareil tactile le verrouillage n'a de
 * toute facon rien a verrouiller.
 */
export function lockPointer(element: Element): void {
  if (TOUCH_DEVICE) return;
  if (typeof element.requestPointerLock !== 'function') return;
  // Le navigateur peut refuser (page non focalisee, geste utilisateur absent) :
  // `pointerlockerror` s'en charge, mais certaines versions rejettent la
  // promesse au lieu d'emettre l'evenement, et un rejet non capture salit la
  // console a chaque niveau.
  const result = element.requestPointerLock() as unknown;
  if (result instanceof Promise) result.catch(() => { /* signale par pointerlockerror */ });
}

/** Relache la souris. Meme raison d'exister que `lockPointer`. */
export function unlockPointer(): void {
  if (typeof document.exitPointerLock !== 'function') return;
  document.exitPointerLock();
}
