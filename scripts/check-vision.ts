/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                     scripts/check-vision.ts */
/*                                                                            */
/*   Verifications de la perception des automates, hors navigateur.           */
/*                                                                            */
/*   Un cone mal oriente ou un enroulement d'angle oublie ne leve aucune      */
/*   erreur : l'ennemi devient simplement aveugle par intermittence, bug      */
/*   quasi impossible a reproduire a la main. Ces assertions verrouillent la  */
/*   convention d'angle, les bornes du cone et les invariants de bestiaire.   */
/*                                                                            */
/*   Usage: npm run check:vision                                              */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

import { angleTo, facingToRotationY, shortestAngle } from '../src/core/angles';
import { hearsNoise, isInVisionCone, perceives } from '../src/gameplay/perception';
import { CFG } from '../src/config/constants';
import { ENEMY_TYPES } from '../src/config/enemies';

let failures = 0;

function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  const mark = passed ? 'ok  ' : 'ECHEC';
  console.log(`  ${mark} ${label}${detail ? ` — ${detail}` : ''}`);
}

const RAD = Math.PI / 180;

console.log('\nConvention d\'angle');
// Doit rester accordee a raycast : dirX = sin(a), dirZ = -cos(a).
check('droit devant (0, -1) donne 0', angleTo(0, -1) === 0);
check('vers la droite (1, 0) donne PI/2', angleTo(1, 0) === Math.PI / 2);
check('dans le dos (0, 1) donne PI en valeur absolue', Math.abs(angleTo(0, 1)) === Math.PI);

console.log('\nCone de vision');
const FOV = 140;
check('cible pile en face vue', isInVisionCone(0, 0, FOV));
check('cible pile dans le dos non vue', !isInVisionCone(0, Math.PI, FOV));
for (const side of [1, -1]) {
  const label = side > 0 ? 'a gauche' : 'a droite';
  check(`juste en deca de la demi-ouverture ${label} vue`,
    isInVisionCone(0, side * (FOV / 2 - 1) * RAD, FOV));
  check(`juste au-dela de la demi-ouverture ${label} non vue`,
    !isInVisionCone(0, side * (FOV / 2 + 1) * RAD, FOV));
}

console.log('\nEnroulement');
// Le cap d'un automate est accumule avec `+=` : il sort de [-PI, PI] des que
// le joueur tourne autour de lui. Une soustraction brute rendrait alors
// l'ennemi aveugle sans le moindre symptome visible.
for (const facing of [6.5, -12.7]) {
  const replie = shortestAngle(facing);
  // Deux assertions : l'accord avec le facing replie, et le fait que la cible
  // soit bien vue — sans quoi l'egalite serait vraie a vide.
  check(`facing = ${facing} rad se comporte comme ${replie.toFixed(4)} rad`,
    isInVisionCone(facing, 0.3, FOV) === isInVisionCone(replie, 0.3, FOV));
  check(`facing = ${facing} rad voit bien la cible`, isInVisionCone(facing, 0.3, FOV));
}

console.log('\nPortee');
const RANGE = 15;
check('cible en face au-dela de la portee non vue',
  !perceives(0, 0, RANGE + 0.1, FOV, RANGE));
check('cible en face en deca de la portee vue',
  perceives(0, 0, RANGE - 0.1, FOV, RANGE));

console.log('\nProximite');
check('cible dans le dos a bout portant vue',
  perceives(0, Math.PI, CFG.ENEMY_PROXIMITY_RANGE - 0.1, FOV, RANGE));
check('cible dans le dos juste au-dela non vue',
  !perceives(0, Math.PI, CFG.ENEMY_PROXIMITY_RANGE + 0.1, FOV, RANGE));

console.log('\nPortee sonore');
check('bruit juste dans la portee entendu', hearsNoise(9.9, 0, 10));
check('bruit juste hors de portee ignore', !hearsNoise(10.1, 0, 10));

console.log('\nRotation vers la cible');
// Le meme couple angle/distance doit basculer du hors-cone au dans-cone selon
// le seul cap. Le nouveau cap est tire du demi-tour, jamais de l'angle vise :
// le reaffecter a `angleJoueur` reduirait l'assertion a isInVisionCone(0, 0).
{
  const ex = 0, ez = 0;
  const px = 0, pz = 8;
  const angleJoueur = angleTo(px - ex, pz - ez);
  const dist = Math.sqrt((px - ex) ** 2 + (pz - ez) ** 2);
  const dos = angleTo(0, -1);
  check('automate dos au joueur : rien percu',
    !perceives(dos, angleJoueur, dist, FOV, RANGE));
  check('apres demi-tour : joueur percu',
    perceives(shortestAngle(dos + Math.PI), angleJoueur, dist, FOV, RANGE));
}

console.log('\nCap vers rotation du modele');
// L'avant local du modele d'automate est +Z. Une rotation d'angle r envoie ce
// +Z sur (sin r, cos r), miroite en Z par rapport a la convention du jeu :
// sans `facingToRotationY`, l'automate montre son dos a ce qu'il vise et le
// temoin d'etat de l'oeil devient illisible. Bug invisible hors navigateur.
for (const facing of [0, 1.2, -2.4, Math.PI]) {
  const r = facingToRotationY(facing);
  const avantX = Math.sin(r);
  const avantZ = Math.cos(r);
  const ecart = Math.max(
    Math.abs(avantX - Math.sin(facing)),
    Math.abs(avantZ - -Math.cos(facing)),
  );
  check(`cap ${facing.toFixed(2)} rad : l'avant du modele suit (sin, -cos)`,
    ecart < 1e-12, `ecart ${ecart.toExponential(1)}`);
}

console.log('\nInvariants de bestiaire');
let minSight = Infinity;
for (const type of ENEMY_TYPES) {
  minSight = Math.min(minSight, type.sightRange);
  check(`${type.name} : cone large, sans etre aveugle de dos`,
    type.fovDeg >= 90 && type.fovDeg < 180, `${type.fovDeg} deg`);
  check(`${type.name} : voit plus loin qu'il ne frappe`,
    type.sightRange > CFG.ENEMY_ATTACK_RANGE, `${type.sightRange} > ${CFG.ENEMY_ATTACK_RANGE}`);
  check(`${type.name} : le bruit porte au moins aussi loin que sa vue`,
    type.sightRange <= CFG.SHOT_ALERT_RANGE, `${type.sightRange} <= ${CFG.SHOT_ALERT_RANGE}`);
}
check('le reveil a bout portant reste sous la plus courte vue',
  CFG.ENEMY_PROXIMITY_RANGE < minSight, `${CFG.ENEMY_PROXIMITY_RANGE} < ${minSight}`);
check('un cri ne porte pas plus loin qu\'un coup de feu',
  CFG.ENEMY_SHOUT_RANGE <= CFG.SHOT_ALERT_RANGE,
  `${CFG.ENEMY_SHOUT_RANGE} <= ${CFG.SHOT_ALERT_RANGE}`);

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
