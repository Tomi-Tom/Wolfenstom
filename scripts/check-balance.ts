/* ************************************************************************** */
/*                                                                            */
/*   WOLFENSTOM 3D                                  scripts/check-balance.ts  */
/*                                                                            */
/*   Verifie que le plafond de cumul tient l'ecart de puissance loin des      */
/*   x20 mesures par l'audit.                                                 */
/*                                                                            */
/*   Le catalogue d'ameliorations vit dans un module qui touche le DOM et     */
/*   l'audio des son import : on pose donc des bouchons universels avant de   */
/*   le charger, puisque ce script tourne hors navigateur.                    */
/*                                                                            */
/*   Usage: npm run check:balance                                             */
/*                                                                            */
/*   By: Tomi-Tom <bariteaupeter.tom@gmail.com>                               */
/*                                                                            */
/* ************************************************************************** */

/** Bouchon attrape-tout : toute propriete lue ou appelee renvoie un bouchon. */
function stub(): unknown {
  const target = function stubbed(): unknown { return stub(); };
  return new Proxy(target, {
    get: (_t, key) => (key === Symbol.toPrimitive || key === 'length' ? 0 : stub()),
    apply: () => stub(),
    construct: () => stub() as object,
    has: () => true,
  });
}

const globals = globalThis as Record<string, unknown>;
globals.window ??= stub();
globals.document ??= stub();
globals.AudioContext ??= stub();
globals.localStorage ??= stub();

const { MAX_STACKS, eligibleIds } = await import('../src/gameplay/upgradeStacks');
const { ALL_UPGRADES } = await import('../src/gameplay/upgrades');
const { CFG, MAX_LEVEL } = await import('../src/config/constants');

let failures = 0;
function check(label: string, passed: boolean, detail = ''): void {
  if (!passed) failures++;
  console.log(`  ${passed ? 'ok  ' : 'ECHEC'} ${label}${detail ? ` — ${detail}` : ''}`);
}

// Pire cas : le joueur ne prend jamais que BRASS ROUNDS (+25% degats),
// jusqu'a son plafond.
const stacks: Record<string, number> = {};
const ids = ALL_UPGRADES.map((u) => u.id);
let taken = 0;
for (let screen = 0; screen < MAX_LEVEL - 1 && taken < MAX_STACKS; screen++) {
  if (eligibleIds(ids, stacks).includes('dmg')) {
    stacks.dmg = (stacks.dmg ?? 0) + 1;
    taken++;
  }
}
const dmgMultiplier = 1.25 ** taken;
const enemyMultiplier = 1 + (MAX_LEVEL - 1) * CFG.ENEMY_LEVEL_SCALE;

check(`BRASS ROUNDS pris au plus ${MAX_STACKS} fois`, taken === MAX_STACKS, `pris ${taken} fois`);
check(
  'ecart de puissance final loin du x20 mesure par l\'audit',
  dmgMultiplier / enemyMultiplier < 4,
  `x${(dmgMultiplier / enemyMultiplier).toFixed(2)} (degats x${dmgMultiplier.toFixed(2)}, automates x${enemyMultiplier.toFixed(2)})`,
);

// Le plafond doit aussi se voir dans le tirage reel : une fois une amelioration
// prise MAX_STACKS fois, elle ne peut plus sortir du sac.
const capped: Record<string, number> = { dmg: MAX_STACKS };
check(
  'une amelioration plafonnee quitte le sac',
  !eligibleIds(ids, capped).includes('dmg'),
  `${eligibleIds(ids, capped).length} ameliorations encore tirables sur ${ids.length}`,
);

console.log(failures === 0 ? '\nToutes les verifications passent.\n' : `\n${failures} verification(s) en echec.\n`);
process.exit(failures === 0 ? 0 : 1);
