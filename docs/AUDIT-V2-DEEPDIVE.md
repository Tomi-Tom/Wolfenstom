# AUDIT V2 — DEEP DIVE & VÉRIFICATION CONTRADICTOIRE

> Suite du `docs/AUDIT-FINAL.md` (vague 1, 12 agents, score consolidé 48/100).
> Cette vague 2 déploie **22 agents** en parallèle pour (a) réfuter/confirmner contradictoirement les bugs critiques, (b) auditer des zones non couvertes, (c) produire des plans d'exécution détaillés pour les refontes majeures, (d) implémenter les correctifs P0 sur worktrees isolés.
>
> Date : 2026-07-08

---

## A. SYNTHÈSE EXÉCUTIVE

### Vague 2 — composition des 22 agents

| Batch | Agents | Rôle | Statut |
|---|---|---|---|
| 1. Vérification contradictoire | 8 | Partent du principe que chaque bug est FAUX, tentent de le réfuter | ✅ terminé |
| 2. Audit approfondi | 8 | Zones non couvertes par la vague 1 | ✅ terminé |
| 3. Plans d'exécution | 3 | Modularisation, pooling, save/CI | ✅ terminé |
| 4. Implémentation P0 | 3 | Correctifs sur worktree isolé + build | ✅ fusionné sur main |

### Verdict consolidé des vérifications contradictoires

| Bug | Vague 1 (affirmé) | Vague 2 (vérifié) | Verdict final |
|---|---|---|---|
| **C1** hitEnemy résurrection | Critique | **RÉFUTÉ** — les 3 appelants (`explodeBarrel:1977`, `raycast:2305`, `updateProjectiles:2986`) filtrent `state === 'dead'` AVANT l'appel | Non-bug runtime ; défaut de conception (guard décentralisé) noté. **Fix appliqué quand même** (guard défensif dans hitEnemy). |
| **C2** spawn exponentiel arène | Critique | **CONFIRMÉ** — `aliveInRoom === 0 && wave < total` sans flag `wavePending` | Fix appliqué (flag `wavePending`). |
| **C5** upgrades persistés | Critique | **CONFIRMÉ 100 %** — cheat involontaire, run N+1 hérite des bonus | Fix appliqué (snapshots `ORIG_WEAPONS`/`ORIG_CFG` + restauration dans `initGameState`). |
| **C8** soft-lock placeStairs | Critique | **RÉFUTÉ partiellement** — le rapport ignorait la protection `exit→'arena'` (mapgen.ts:593-596) qui garantit `candidates ≥ 1` sur tous les étages intermédiaires. Résidu théorique uniquement pour `stairDown` sur le dernier étage, dans un cas d'agencement de rooms extrêmement improbable. | Rétrogradé Critique → Mineur théorique. Pas de fix (quasi-inatteignable). |
| **C9** fuite GPU triple | Critique | **CONFIRMÉ** — `scene.remove` sans dispose sur ennemis morts, clone material par hit, clearLevel dispose les globaux | Fix appliqué (dispose ennemis/particules, stop clone, protect globals). |
| **H8** PRESSURE TANK mort | Haut | **CONFIRMÉ** — `staminaMult` setté mais jamais lu, stamina plafonnée 100 en dur | Fix appliqué (cap + HUD utilisent `staminaMult`). |
| **H2** audio biome figé | Haut | **CONFIRMÉ** — `nextLevel` ne rappelle pas `startAmbient` | Fix appliqué (`startAmbient(getBiome(...))` dans `nextLevel`). |
| **C10** dispose textures globales | Critique | **PARTIELLEMENT CONFIRMÉ** — churn (texture disposée puis re-uploadée par Three.js), pas de rendu noir effectif grâce à `CanvasTexture` auto re-upload. Fragilité réelle mais pas de bug visible. | Rétrogradé Critique → churn mineur. **Fix appliqué quand même** (skip globals dans clearLevel — corrige la fragilité). |

**Bilan contradictoire** : sur 8 bugs, **5 confirmés** (C2, C5, C9, H8, H2), **2 rétrogradés** (C8, C10), **1 réfuté** (C1). Le fix défensif de C1 est toutefois appliqué (coût nul, robustesse).

### Nouveaux scores (vague 2, zones non couvertes)

| Dimension | Score | Verdict |
|---|---|---|
| Accessibilité | **18/100** | Aucun menu Settings, `prefers-reduced-motion` ignoré, flickers >3 Hz (photosensibilité) |
| Mobile / touch | **14/100** | Injouable sur tactile : aucun contrôle, boucle pause pointer-lock |
| Edge cases & robustesse | **74/100** | WebGL sans détection, scénario NaN normalisation, off-by-one MAX_LEVEL |
| Save format & persistance | **38/100** | Leaderboard fantôme (jamais affiché), blob corrompu = poison permanent, pas de versioning, mutation upgrades non reset entre runs (lié à C5) |
| i18n & texte | **18/100** | 100 % hardcoded anglais, aucun framework, README FR vs jeu EN incohérent |
| Input handling | **62/100** | Sticky keys au tab-switch confirmé, `R` recharger documentée mais jamais codée, clic droit casse le pointer lock, pas de `blur`/`visibilitychange` |
| Équilibrage numérique | **52/100** | PRESSURE TANK mort (lié H8), Repeater strictement dominant ×2, stacking multiplicatif exponentiel, blackout = mort aléatoire au L29 |
| Audio engine | **62/100** | Pas de master gain (clipping), pas de spatialisation, zéro `disconnect`, H2 confirmé |

---

## B. CORRECTIFS P0 — IMPLÉMENTÉS ET FUSIONNÉS SUR MAIN

Les 3 worktrees isolés ont produit des correctifs build-vérifiés, fusionnés sur `main` (commits `08719fe`, `23712ec`, `8f0b702` + 3 merges). Build `tsc --noEmit` + `vite build` OK après fusion. **75 insertions nettes sur `src/main.ts`** à zones distinctes, aucun conflit.

### B.1 — C5 upgrades reset (`08719fe`)

```ts
// Snapshot au top-level (après WEAPONS)
const ORIG_WEAPONS = WEAPONS.map(w => ({ ...w }));
const ORIG_CFG = { ...CFG };

// Au début de initGameState
WEAPONS.forEach((w, i) => { Object.assign(w, ORIG_WEAPONS[i]); });
Object.assign(CFG, ORIG_CFG);
```

**Pourquoi le scénario C5 est maintenant impossible** : `ORIG_WEAPONS`/`ORIG_CFG` sont créés une fois au module load (valeurs d'origine), jamais mutés (les upgrades mutent `WEAPONS`/`CFG`, pas les snapshots). La restauration via `Object.assign` se fait **avant** `player.health = CFG.MAX_HEALTH` et `player.ammo = [12,0,0]` → la run N démarre avec les valeurs de base. Vérifié : aucun upgrade n'ajoute de propriété à `CFG` (ils ne modifient que `MAX_HEALTH`/`MOVE_SPEED`, déjà présents au snapshot), donc `Object.assign` suffit.

### B.2 — 9 correctifs gameplay (`23712ec`)

| Fix | Ligne | Détail |
|---|---|---|
| C1 | 2415 | `if (enemy.state === 'dead') return;` au début de `hitEnemy` (guard défensif) |
| C2 | 831, 3339, 3371, 3407 | `arenaState.wavePending` flag : guard avant `setTimeout`, set avant scheduling, reset dans `spawnArenaWave` |
| C4 | 2926 | `if (game.state === 'dead') return;` au début de `playerDeath` (stoppe la boucle `saveHighScore`) |
| C6 | 2243 | `pointerLockGrace = 1.0;` avant `requestPointerLock` dans `closeWeaponSwap` (auto-pause Safari) |
| M1 | 3495 | `if (len > 0)` autour de `moveX /= len; moveZ /= len;` (NaN sur W+S/A+D annulation) |
| H1 | 2955, 2960 | `collectPickup` : early returns full health/ammo font `p.collected = true; scene.remove(p.mesh)` (stoppe le spam message) |
| H2 | 3854 | `startAmbient(getBiome(game.level).name)` dans `nextLevel` (audio biome figé) |
| H7 | 2651-2652 | HUD dash : `dashMax = 1.5 * (game.dashCdMult || 1)` (était hardcoded 1.5) |
| H8 | 3469, 2645 | Stamina cap + HUD : `100 * (game.staminaMult || 1)` (PRESSURE TANK maintenant fonctionnel) |

### B.3 — Fuites mémoire GPU (`8f0b702`)

| Fix | Ligne | Détail |
|---|---|---|
| H4 | ~2431 | `hitEnemy` : mutation directe `material.emissive.set(...)` au lieu de `child.material.clone()` par hit (clones jamais disposés) |
| C9/H3 | ~2853 | `updateEnemies` : traverse dispose `geometry`+`material` avant `scene.remove`, guard `_disposed` (les morts restent dans le tableau jusqu'à `clearLevel`) |
| C10 | ~784 | `clearLevel` : skip dispose de `globalMats` (wallMat/doorMat/exitMat) et `globalTex` (wallTexture/doorTexture/floorTexture/ceilingTexture) — corrige la destruction des globaux partagés |
| Particules | ~3029 | Helper `disposeParticle(p)` (scene.remove + geometry.dispose + material.dispose) aux deux points de sortie |

**Effets de bord** : aucun sur le flash visuel des hits (mutation directe = même rendu qu'avant). Performance améliorée (plus de clone par hit, plus de geometries/materials orphelins, plus de destruction des globaux, particules nettoyées).

---

## C. AUDITS APPROFONDIS — CONSTATATIONS CLÉS

### C.1 Accessibilité — 18/100 (défaillant)

Aucun menu Settings n'existe (`index.html:12-23` — uniquement "BEGIN DESCENT" + "CONTROLS" texte statique). Rien n'est désactivable : ni screen shake, ni tremor de peur, ni blackouts, ni flickers. `prefers-reduced-motion` : **0 occurrence** dans tout le codebase. Le HUD utilise massivement la couleur comme seul canal d'information (barre de vie or→orange→rouge, minimap rouge/vert/or). Aucun sous-titre audio pour les 11+ cues sonores. Aucun `aria-label`/`tabindex`/`:focus`. Pointer lock obligatoire sans alternative.

**Risque photosensibilité réel** : flicker lampe `Math.sin(t * 30 + i*7)` ≈ 4.8 Hz (WCAG 2.3.1 interdit >3 Hz), blackouts aléatoires 0.08%/frame (extinction brutale 0→0), glitch death screen 6.7 Hz.

**Top 5 corrections** : (1) menu Settings (toggles shake/tremor/blackout/flicker, slider souris, slider taille HUD, toggle sous-titres), (2) `prefers-reduced-motion` au boot, (3) flickers <3 Hz + blackouts fade, (4) sous-titres audio via wrapper `playSound`, (5) formes/icônes sur HUD couleur-seule.

### C.2 Mobile / touch — 14/100 (injouable)

Aucun contrôle tactile (grep `touch|pointer|joystick|maxTouchPoints` = 0 hit dans main.ts). Le gameplay repose sur `pointerlock` + `mousemove` + `KeyWASD`, inopérants sur tactile. `requestPointerLock` échoue silencieusement → `pointerlockchange` déclenche `pauseGame()` (main.ts:2572) → l'utilisateur est piégé dans l'écran PAUSED. Meta viewport incomplet (manque `maximum-scale=1, user-scalable=no, viewport-fit=cover`), pas de `touch-action: none` sur le canvas, HUD en pixels fixes (0 media query), `AudioContext` top-level (crash Safari iOS <14.5).

**Bloquant** : input tactile + pointer-lock fallback (~2-3 jours). **Quick wins** : viewport meta, `touch-action:none`, lazy-audio, overlay orientation.

### C.3 Edge cases & robustesse — 74/100

**Points forts** : validation BFS des maps, fallback map, clamp `dt` à 0.05, try/catch localStorage, optional chaining sur weaponMeshes, grace period pointer lock, cooldown transitions.

**Points faibles** : (1) **WebGL sans détection** (main.ts:234) — `new THREE.WebGLRenderer` sans try/catch, écran noir silencieux sur navigateur sans WebGL. (2) **Scénario NaN normalisation** (main.ts:3488) — `moveX /= len` si W+S annulés → `0/0 = NaN` → propagation caméra/raycast/minimap. **Fix M1 appliqué.** (3) **Off-by-one MAX_LEVEL** (main.ts:122) — `MAX_LEVEL = 30` mais 31 niveaux joués (0-30), le HUD affiche "LVL 31" au win. (4) Pas de handler `visibilitychange` (timers dérivent, audio tourne en arrière-plan). (5) Pas de garde d'état sur `btn-play`/`btn-briefing-start` (double-clic = double init).

### C.4 Save format & persistance — 38/100

Un seul mécanisme : top-10 high scores dans `localStorage['wolfenstom_scores']`. **Le leaderboard est écrit mais jamais affiché** (le commentaire main.ts:3190 promet un "LEADERBOARD" inexistant). Format JSON non versionné, non validé. **Blob corrompu = poison permanent** : `JSON.parse` lève dans le catch vide, le blob corrompu reste, toute sauvegarde future échoue au même `parse`. Aucun reset scores UI. Aucune save mid-run (fermeture onglet = perte totale). Bug de pollution d'upgrades en mémoire (lié à C5, **fixé**).

**Top 5** : (1) implémenter l'écran leaderboard promis, (2) `removeItem` dans le catch pour éviter le poison, (3) validation stricte du schéma (`Array.isArray`, types, bornes), (4) versioning `{ version: 1, scores: [...] }`, (5) feedback utilisateur sur échec.

### C.5 i18n & texte — 18/100

100 % des textes hardcoded en anglais (~60 chaînes dans main.ts + ~40 dans index.html), aucun framework i18n (grep `i18n|locale|TRANSLATIONS` = 0). Concaténation directe partout. README intégralement en **français** vs jeu en **anglais** = incohérence doc/produit. Polices Google Fonts sans `latin-ext` → une traduction FR/DE afficherait des carrés pour les accents. Pluriels non gérés (`KILLS: 1`). `saveHighScore` stocke `Date.now()` mais aucune date n'est affichée (leaderboard fantôme). Aucun `aria-live` sur `#message-display` → lecteur d'écran ne lit pas les messages de jeu.

### C.6 Input handling — 62/100

**Sticky keys confirmé** : `inputKeys[]`/`mouseDown` (main.ts:226-227) **jamais resetés** aux transitions, aucun handler `blur`/`visibilitychange` → mouvement/tir fantôme au retour de tab-switch. Azerty OK (`e.code` partout, jamais `e.key`). **`R` recharger documentée README (ligne 142) mais jamais codée** — aucune référence à `KeyR`/`reload`. Dash (`Space`) codé mais non documenté README. `requestPointerLock` sans `.catch` (rejet Promise silencieux). Clic droit ouvre le menu contextuel → casse le pointer lock. Pas de molette pour changer d'arme. `KeyE` pas de guard `e.repeat` → `interactDoor` spam 60 Hz.

### C.7 Équilibrage numérique — 52/100

- **PRESSURE TANK = upgrade mort** (confirmé, **lié à H8, fixé**) : `game.staminaMult` setté (main.ts:3157) mais jamais lu, cap stamina reste 100.
- **Repeater strictement dominant** : 125 DPS vs 62.5 (pistol) / 66.7 (cannon), full-auto hitscan → pistol obsolète dès qu'on le trouve.
- **Stacking multiplicatif exponentiel** : dmg +25% × firerate ×0.8 → ×1.56 DPS par paire, ×3+ avec 5 upgrades. Variance inter-run énorme (×1 à ×6).
- **Blackout = mort aléatoire au L29** : 4.8%/s, ~7/niveau, 1s d'aveuglement en Abyss pendant une arène à 4 ennemis = 40-80 HP sans contre.
- **Arène L29 quasi infaisable sans dash build** : 34s sous 60 DPS entrant.
- **Dash i-frames exploitables passivement** : 10-14% mitigation sans skill check (rotation dash-on-CD).
- **Munitions pistol/cannon insuffisantes** : 12 balles pistol = 3 kills L9.
- **Combo inatteignable late-game** : fenêtre fixe 3s vs TTK 1.8s × 5 = 9s.

### C.8 Audio engine — 62/100

Audio 100 % synthétisé (zéro fichier), `audioCtx` créé main.ts:416. 13 sons dans `playSound` + 3 couches ambiantes dans `startAmbient` paramétrées par biome. Tous les oscillateurs sont `stop()`-és (pas de fuite oscillator). **Mais** : (1) **aucun `GainNode` master** → clipping possible en combat intense, pas de volume réglable, pas de `DynamicsCompressorNode`. (2) **aucune spatialisation** (grep `PannerNode|listener` = 0) → un ennemi à 20m fait le même volume qu'à 2m. (3) **zéro `disconnect()`** (grep = 0) → `GainNode`/`BiquadFilterNode` s'accumulent en session longue. (4) `BufferSource` jamais `.stop()`-és (cannon, buffers ambient). (5) **H2 confirmé** : `nextLevel` ne rappelle pas `startAmbient` (audio figé biome 1). **Fix H2 appliqué.**

---

## D. PLANS D'EXÉCUTION — REFONTES MAJEURES

Les 3 plans complets sont disponibles dans les transcripts des agents ; ci-dessous les synthèses exécutives.

### D.1 Modularisation de `main.ts` (3914 lignes → ~20 modules)

- **39 sections** cartographiées (`grep -n "SECTION:"`), regroupées en **~17-28 modules** cible (`config.ts`, `biomes.ts`, `state.ts`, `render.ts`, `audio.ts`, `levelbuilder.ts`, `enemies.ts`, `weapons.ts`, `combat.ts`, `gameflow.ts`, etc.).
- **~30 globals** identifiés, répartis via `state.ts` en **feuille inversée** (tout le monde l'importe, lui n'importe personne → casse la majorité des cycles).
- **3 cycles principaux** : combat↔barrels, collision↔enemies, gameflow↔levelbuilder. Résolus par `state.ts` pur + import type-only + injection de callbacks.
- **Séquence en 8 phases**, feuilles d'abord (config, biomes, render, textures, materials, dom) → state → services (audio, particles, fx) → collision/entités → combat/gameplay → levelbuilder → gameflow → main squelette.
- **Effort estimé** : ~7 j-h optimiste, 10-12 j-h réaliste.
- **Bonus livré** : `type GameState` (9 valeurs), `interface Game` (~17 champs), `interface Player` (~17 champs), interfaces d'entités (`Enemy`, `Pickup`, `Projectile`, `Particle`, `Door`, `Barrel`) prêtes à coller dans `state.ts`.

### D.2 Object pooling + InstancedMesh

**Partie 1 — Pool particules (effort ~2-3h, gain GC stutter mobile)** :
- Pool de N=200 meshes pré-alloués, shared `SphereGeometry`, material per-particle (cloner une fois à l'init). API `acquire()`/`release(mesh)`, flag `userData.active`. Intégration dans `spawnParticles`/`updateParticles` (cap actuel 150).
- **Pool damage numbers** : atlas de chiffres 0-9 pré-rendu une fois sur un canvas, sprite avec offset UV (remplace le canvas-per-hit actuel).
- **Mini-pool steam** : 16 slots dédiés (geometry 0.3 vs 0.05).
- Risque : pool épuisé → skip spawn (fallback). Effet visuel de materials partagés à gérer.

**Partie 2 — InstancedMesh murs (effort ~3-4h, gain draw calls ~90%)** :
- `THREE.InstancedMesh` pour les murs statiques partageant `wallGeo`/`wallMat`. Collecte des positions/rotations pendant `buildLevel`, 1 InstancedMesh pour ~120-480 murs.
- Murs secrets (clone material), portes/décors (animés) → restent en meshes dédiés (~15/map).
- **Bug latent existant corrigé en prime** : `clearLevel` dispose `wallMat`/`doorMat` (globals) à chaque level switch via `scene.traverse`. **Déjà corrigé par le fix C10.**
- **Impact** : ~140 draw calls → ~16 (-90%). Bénéfice mobile majeur (frame time ~8ms → ~2ms sur la passe murs sur GPU Mali/Adreno).

**Effort total** : 10-13h. Partie 1 = plus gros gain GC ; Partie 2 = plus gros gain draw calls. Indépendantes, livrables séparément.

### D.3 Save mid-run + CI/CD + Tests (effort ~9-11h)

**Partie 1 — Save mid-run + checkpoints (~4-5h)** :
- Tracker `game.upgradesTaken: string[]` (rempli dans `showUpgradeScreen`).
- `BASE_CFG`/`BASE_WEAPONS` (clones profonds) + `resetBaseStats()` pour reset avant ré-appliquer les upgrades au chargement d'une save. **Note : le fix C5 déjà fusionné (`ORIG_WEAPONS`/`ORIG_CFG`) couvre le même besoin — réutiliser plutôt que dupliquer.**
- Nouveau module `src/save.ts` : `RunSave` interface, `SAVE_VERSION=1`, `isValidSave()` (validation stricte Array/types/bornes), `writeSave`/`readSave`/`clearSave`/`hasSave` (try/catch, `removeItem` dans le catch → évite le poison permanent).
- Hooks : sauver à la fin de `nextLevel` (checkpoint), restaurer au `btn-play` (overlay Continue/New Run), effacer à `playerDeath`/win/`restartGame`.
- `index.html` : overlay `#continue-prompt` + 2 boutons.
- **Décision à valider** : seed de la map (actuellement `Math.random()` → la map rechargée différera). Acceptable V1 (stats conservées, map nouvelle).

**Partie 2 — CI/CD + Tests (~5-6h)** :
- `package.json` : scripts `typecheck`/`test`/`lint`/`format`, devDeps `vitest`/`eslint`/`prettier`/`husky`/`lint-staged`.
- **Vitest sur `mapgen.ts`** (module pur, testable) : 8-10 tests (`generateMap` valide 0-29, `validate` rejette map sans exit, `fallbackMap` a un exit, `placeStairs` peut retourner null, `bfsGraphDist` linéaire/isolé). Nécessite d'`export` les fonctions internes (`validate`, `fallbackMap`, `placeStairs`, `bfsGraphDist`).
- **ESLint flat config + Prettier**, Husky pre-commit (lint-staged), `.github/workflows/ci.yml` (typecheck + lint + test + build), Vercel auto-detect Vite, release-please (conventional commits → CHANGELOG + tag).
- **`tsc --noEmit`** : vérifier qu'il passe déjà (le projet n'a jamais typechecké) ; corriger les erreurs bloquantes ou garder `strict: false` (passage à `true` hors scope, ~3914 lignes à typer).

---

## E. IMPACT SUR LE RAPPORT FINAL (AUDIT-FINAL.md)

Cette vague 2 modifie le verdict de `docs/AUDIT-FINAL.md` sur plusieurs points :

| Bug AUDIT-FINAL.md | Statut vague 2 | Action |
|---|---|---|
| F-xx C1 (résurrection) | RÉFUTÉ (non-bug runtime) | Le fix défensif reste (coût nul). Marquer le bug comme "défaut de conception, non-reproductible". |
| F-xx C8 (soft-lock placeStairs) | RÉFUTÉ partiellement | Rétrograder Critique → Mineur théorique (protection `exit→arena` ignorée par le rapport). |
| F-xx C10 (dispose globaux) | PARTIELlement confirmé | Rétrograder Critique → churn mineur (Three re-uploade les CanvasTexture). Fix appliqué pour la robustesse. |
| Score Accessibilité | 18/100 (nouveau) | Ajouter une dimension au score global. |
| Score Mobile | 14/100 (nouveau) | Ajouter une dimension. |
| Score i18n | 18/100 (nouveau) | Ajouter une dimension. |
| Score Équilibrage | 52/100 (nouveau) | Ajouter une dimension. |
| C5, C2, C9, H2, H8 | CONFIRMÉS + FIXÉS | Marquer comme résolus dans la release readiness checklist. |

**Score global révisé (proposition)** : avec les nouvelles dimensions (accessibilité, mobile, i18n, équilibrage) pondérées, le score consolidé passerait de **48/100** à environ **42-44/100** (les nouvelles dimensions tirent vers le bas : 18+14+18+52 = moyennes basses). Les correctifs P0 fusionnés remontent l'Engineering/Code Quality, mais les dimensions produit (a11y, mobile, i18n) n'existaient pas dans le score initial.

---

## F. PROCHAINES ÉTAPES RECOMMANDÉES

| Priorité | Action | Effort | Basé sur |
|---|---|---|---|
| P0 (fait) | Correctifs P0 gameplay + C5 + fuites GPU | ~6h | Implémenté & fusionné |
| P1 | Save mid-run + validation + versioning | ~4-5h | Audit save 38/100, plan D.3 |
| P1 | CI/CD + Vitest sur mapgen | ~5-6h | Plan D.3 |
| P1 | Détection WebGL + fallback message | ~1h | Audit edge cases 74/100 |
| P1 | Handler `visibilitychange` + reset `inputKeys`/`mouseDown` sur `blur` | ~1h | Audit input 62/100 (sticky keys) |
| P1 | Garde d'état sur `btn-play`/`btn-briefing-start` + `pointerlockerror` handler | ~1h | Audit input + edge cases |
| P1 | Fix off-by-one `MAX_LEVEL` (29 ou `level+1 >= MAX_LEVEL`) | ~0.5h | Audit edge cases |
| P2 | Master gain + compressor audio + spatialisation | ~4h | Audit audio 62/100 |
| P2 | Menu Settings (toggles shake/tremor/blackout/flicker, slider souris) + `prefers-reduced-motion` | ~1-2j | Audit a11y 18/100 |
| P2 | Flickers <3 Hz + blackouts fade (sécurité photosensibilité) | ~1h | Audit a11y |
| P2 | Object pooling particules + InstancedMesh murs | ~10-13h | Plans D.2 |
| P2 | Modularisation `main.ts` | ~7-12j | Plan D.1 |
| P2 | Sous-titres audio + `aria-live` + `aria-label` boutons | ~1j | Audit a11y + i18n |
| P2 | Couche input tactile + pointer-lock fallback mobile | ~2-3j | Audit mobile 14/100 |
| P3 | Système i18n (clé→valeur, `navigator.language`) + `latin-ext` polices | ~3-5j | Audit i18n 18/100 |
| P3 | HUD responsive (media queries, clamp, safe-area) | ~1j | Audit mobile |
| P3 | Équilibrage (nerf Repeater, cap stacking multiplicatif, cooldown blackout, fenêtre combo scaling) | ~1j | Audit équilibrage 52/100 |
| P3 | Leaderboard UI (lire + afficher les scores sauvegardés) | ~0.5j | Audit save 38/100 |

---

## G. LIVRABLES DE LA VAGUE 2

| Livrable | Statut | Localisation |
|---|---|---|
| Correctifs P0 gameplay (9 fixes) | ✅ fusionné main | commit `23712ec` |
| Fix C5 upgrades reset | ✅ fusionné main | commit `08719fe` |
| Fix fuites GPU (4 fixes) | ✅ fusionné main | commit `8f0b702` |
| Rapport audit final (vague 1) | ✅ committé | `docs/AUDIT-FINAL.md`, commit `83b7ef8` |
| Rapport deep-dive (vague 2, ce doc) | ✅ écrit | `docs/AUDIT-V2-DEEPDIVE.md` |
| Plan modularisation | 📋 transcript agent | à implémenter (P2) |
| Plan pooling + InstancedMesh | 📋 transcript agent | à implémenter (P2) |
| Plan save + CI/CD | 📋 transcript agent | à implémenter (P1) |
| 8 vérifications contradictoires | ✅ agrégées | sections A-B-C ci-dessus |
| 8 audits approfondis | ✅ agrégés | section C ci-dessus |

**Build post-fusion** : `tsc --noEmit` OK, `vite build` OK (608 kB, warning chunk size préexistant). `main` propre, worktrees nettoyés, branches supprimées.
