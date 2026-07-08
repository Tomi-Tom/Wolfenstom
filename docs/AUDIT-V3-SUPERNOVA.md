# AUDIT V3 — SUPERNOVA (vague 3, 22 agents en parallèle)

**Date :** 8 juillet 2026
**Base :** main `8e3daec` (post-vague-2, correctifs P0 fusionnés) → **main `d05beb5`** (post-vague-P0, voir section K)
**Méthode :** 22 agents lancés en parallèle — 2 implémentations P1 (worktree isolé), 10 audits de domaines, 2 vérifications contradictoires, 1 méta-vérification des réfutations, 1 fix doc/README (worktree), 6 audits de domaines non couverts (code quality, docs, build, feature discovery, testabilité, physics, animation, production).

Ce document agrège les résultats au fur et à mesure. Scores consolidés en fin de document.

---

## K. Vague P0 post-consolidation (commits `d05beb5` puis `20a6a7a`, 8 juil 2026)

Après consolidation du V3, implémentation de la roadmap P0 sur worktrees isolés, fusionnée sur main en deux vagues. **Build :** `tsc --noEmit` EXIT 0, `vite build` OK, **600/600 tests mapgen** (30 niveaux × 20 essais) OK.

| Bug | Sév. | Statut | Détail |
|-----|------|--------|--------|
| **M-3+ multi-floor soft-lock** | **CRITIQUE (non listé)** | **FIXÉ** | `validate()` exigeait un exit sur CHAQUE floor → 100% des maps lvl≥10 rejetées → fallback → stairs null → **jeu injouable au-delà du niveau 9**. Bug préexistant non détecté par les audits statiques. `validate()` prend `requireExit` (true seulement sur `placeExit=isLast`). |
| **N1** tirs à travers les murs | Critique | **FIXÉ** | `raycast(ignoreEnemy)` + appels IA passent `e` → fin du self-hit au 1er step. |
| **M-1** validate traverse portes verrouillées | Critique | **FIXÉ** | BFS à clés (bloque cell 3 jusqu'à atteindre un key_room). |
| **M-2** porte verrouillée sans clé | Élevée | **FIXÉ** | Porte posée seulement si un key_room est aussi placable avant. |
| **F-21** setTimeout orphelins | Bloquant | **FIXÉ** | `gameTimeout()`/`clearGameTimeouts()` tracker, cancellé dans `clearLevel`. Adress aussi N6, N13, C3, F-13, F-14. |
| **N2/N3/N4** fuites GPU | Haut | **FIXÉ** | `disposeProjectile`/`disposePickup`/`disposeSwapModel` (traverse + dispose geometry/material/lights). |
| **N5** audio en pause/post-mort | Haut | **FIXÉ** | `stopAmbient()` dans playerDeath/restartGame ; drone silencieux en pause. |
| **N6** arenaState non reset | Haut | **FIXÉ** | Reset dans playerDeath/restartGame. |
| **N7** stats mort incomplètes | Haut | **FIXÉ** | `playerDeath` accumule totalKills/totalTimer avant saveHighScore. |
| **N9** dash fantôme après changeFloor | Moyen | **FIXÉ** | `changeFloor` reset dashTimer/dashDir. |
| **N10** stairs écrasement | Moyen | **FIXÉ** | `placeStairs(exclude)` évite le room de l'autre stair. |
| **N11** validate traverse cell 7 | Moyen | **FIXÉ** | BFS bloque les murs secrets. |
| **N14** état transitoire joueur | Moyen | **FIXÉ** | nextLevel + initGameState reset dash/sprint/shootTimer/canShoot. |
| **N17** floorTransitionCooldown | Bas | **FIXÉ** | Reset dans initGameState. |
| **N18** pickup détruit si full | Bas | **FIXÉ** | collectPickup laisse le pickup sur place. |
| **F-17** ammo infini au swap | Exploit | **FIXÉ** | Guard `if (!player.weapons[wid])` avant refill. |

### K.2 — 2e vague P0 (commit `20a6a7a`, merge `56054f4`)

| Bug | Sév. | Statut | Détail |
|-----|------|--------|--------|
| **Toggle Reduce Motion** (photosensibilité G1/R-5.1) | **Critique accessibilité** | **FIXÉ** | 4 effets >3 Hz désactivables : flicker lampes (~4.8 Hz), glitch écran (~6.7 Hz), screen shake, tremor. Bouton `btn-reduce-motion` dans pause-screen, persisté via `localStorage['wolfenstom3d.reduceMotion']`, respecte aussi `prefers-reduced-motion`. CSS désactive l'animation `#death-screen h1`. |
| **Leaderboard UI** (F-19 partiel) | Haut | **FIXÉ** | `renderLeaderboard()` lit `localStorage['wolfenstom_scores']` (top 10), rend rank/score/level/kills/date. Bouton `btn-leaderboard` toggle panel dans le splash — les scores fantômes (sauvegardés mais jamais affichés) sont enfin visibles. |
| **F-07** lazy-init audioCtx | Bas | **LAISSÉ (volontaire)** | Méta-vérif C7 : `new AudioContext()` ne crash pas (crée un contexte suspended, resumed au clic). Pas un bug réel, juste un fix de robustesse — non risqué pour préserver l'audio. |

**État final : tous les P0 critiques sont traités et fusionnés sur main.** 14 commits non pushés sur origin.

---

## L. Vague 4 — Ré-audit régression post-P0 (commit `0f2ff71`, 8 juil 2026)

Workflow multi-agent (5 dimensions × review → verify adversariale) pour vérifier qu'aucun fix P0 n'a introduit de régression. **18 findings** remontés, **15 confirmés** après réfutation, consolidés en **7 causes racines**. Toutes corrigées. **Build :** `tsc --noEmit` EXIT 0, `vite build` OK, **350/350 tests mapgen** (niveaux 0-29 × 50 essais) OK — exit cell 4 jamais écrasée, stairs 5/6 valides, pas de collision.

| # | Cause racine | Findings | Sév. | Fix |
|---|-------------|----------|------|-----|
| 1 | **États/timeouts fantômes post-mort** | 3,4,11,13,14 | medium-high | `damagePlayer` guard `game.state==='playing'` ; `playerDeath`+`levelComplete` appellent `clearGameTimeouts()` + reset arenaState ; `spawnArenaWave` guard `state==='playing' && arenaState.active`. Cause racine des ennemis/barils/dégâts fantômes sur l'écran de mort. |
| 2 | **closeWeaponSwap re-entrance** | 12 | medium (exploit) | Guard en tête : si `state` ni `playing` ni `swapping`, cleanup sans restaurer l'état. Extraction `cleanupWeaponSwap()` appelée aussi par `playerDeath` (ferme l'overlay si mort mid-swap). Évite le double-comptage kills/leaderboard. |
| 3 | **Tirs/détection IA à travers alliés** | 1,2 | high/medium | N1 avait rendu vivante une branche morte autorisant le tir à travers un allié. Maintenant un allié bloque la LOS (tir + détection chase). La contagion reste via le check de proximité (l.2618). |
| 4 | **Reduce Motion incomplet/mismatch** | 8,9 | high/medium | (a) Flicker `wallDecorScreens` (>3 Hz) non couvert → figé à opacity fixe. (b) CSS `@media` ciblait `reduce-motion-off` jamais posée par le JS → `setReduceMotion` toggle maintenant les deux classes (`reduce-motion` + `reduce-motion-off`), au boot et au toggle. Les users OS-pref peuvent enfin réactiver le glitch. |
| 5 | **Leaderboard robustesse** | 7,10 | medium/low | (a) `renderLeaderboard` crash si localStorage non-tableau → guard `Array.isArray`. (b) Panel non fermé au restart → fermé dans `restartGame`+`startGame`. |
| 6 | **Resets transitoires partiels** | 5,15 | low | Extraction `resetTransients()` couvrant dash/sprint/shootTimer/canShoot/bobActive + FX globals (screenShake/messageTimer/hitMarkerTimer/weaponRecoil/footstepTimer/pointerLockGrace/floorTransitionCooldown). Partagé par `changeFloor`/`nextLevel`/`initGameState`. |
| 7 | **placeStairs nudge auto-défait** | 6 | low (conf moyen) | Le nudge aléatoire pouvait tomber sur le centre du room (cell 4 = exit), écrasant l'exit qu'il protégeait. Maintenant scanne le room pour une cell non-exit garantie. |

**Bilan V4 :** aucune régression critique (les P0 n'ont pas cassé le build ni le mapgen), mais le fix N1 (le plus impactant) a introduit une nouvelle classe de bug (friendly-fire à travers alliés) en rendant vivante une branche de code qui était morte depuis toujours. C'est le type de régression qu'un test statique ne voit pas — seul le raisonnement causal sur le changement l'a révélé.

---



## A. Correctifs P1 implémentés (worktrees isolés)

### A.1 — Quick wins P1 robustesse (agent `a46bf1104f4c550be`, worktree)

**Build :** `tsc --noEmit` EXIT 0, `npm run build` OK (warning >500 kB préexistant).

8 correctifs appliqués dans `src/main.ts` (+111, -11) :

1. **Détection WebGL** (lignes 233-286) : probe `canvas.getContext('webgl') || canvas.getContext('experimental-webgl')` avant `new THREE.WebGLRenderer`. Si indisponible → message user-friendly dans `#splash-screen` + flag `document.body.__wolfenstomFatal`. Le `new THREE.WebGLRenderer` est enveloppé dans try/catch ; placeholder inerte créé en cas d'échec. Boot final skippé si WebGL a échoué. *(adresse audit UX #33 critique : écran noir silencieux)*
2. **Handlers visibilitychange + blur** (lignes 3983-3993) : `visibilitychange` → pause si `playing` ; `blur` → reset input + pause si `playing`. *(sticky keys + fuite audio)*
3. **`resetInputState()` helper** (ligne 3925) : `inputKeys` tous à false + `mouseDown` false + `player.shooting` false. Appelé dans `pauseGame`, `resumeGame`, `deployFromBriefing`, `nextLevel`, `closeWeaponSwap`. Jamais pendant `playing` normal.
4. **Garde d'état boutons** : `btn-play` (3957) → `if (game.state !== 'menu') return` ; `deployFromBriefing` (3884) → `if (game.state !== 'briefing') return`. *(double-clic = double init)*
5. **Fix off-by-one MAX_LEVEL** (ligne 3186) : `game.level + 1 >= MAX_LEVEL` au lieu de `game.level >= MAX_LEVEL`. Le HUD affiche `game.level + 1` (1-30) ; le win se déclenche maintenant après le niveau 30 affiché (indice 29), soit exactement 30 niveaux joués. Avant : 31 niveaux.
6. **Handler pointerlockerror** (3997-4000) : console.log + `showMessage('POINTER LOCK REFUSED — CLICK TO RESUME')`.
7. **contextmenu block en jeu** (4004-4006) : `preventDefault` si `game.state === 'playing'`.
8. **Guard e.repeat** (ligne 2601) : `if (e.repeat) return;` au début du bloc `playing` du keydown → couvre KeyE (interactDoor) + Digit1/2/3 (switchWeapon) contre le spam 60 Hz.

### A.2 — Quick wins P1 audio (agent `a881d3ef734266c63`, worktree)

**Build :** `tsc --noEmit` EXIT 0, `vite build` OK en 120 ms.

4 correctifs dans la section audio (~416-831) :

1. **Master GainNode + Compressor** (lignes 418-422) : `masterGain` (0.7) → `compressor` (DynamicsCompressor) → `audioCtx.destination`. Les 28 `.connect(audioCtx.destination)` remplacés par `.connect(masterGain)`. *(adresse audit audio H3 : clipping en combat)*
2. **disconnect() sur oscillateurs terminés** : `onended` sur les 27 nœuds (20 `createOscillator` + 7 `createBufferSource`) qui déconnecte source + gain + filter. *(zéro accumulation)*
3. **BufferSource .stop() explicite** : `src.stop(now + duration)` sur les 7 BufferSource.
4. **3e interval biome → setTimeout récursif** : pattern `scheduleBiome` qui re-randomise le délai à chaque tick. Cancellation via flag `ambientActive` + slot fixe `biomeSlotIdx` clearé dans `stopAmbient` (clearTimeout ET clearInterval sur chaque slot).

### A.3 — Fix README + viewport + dead code (agent `afc3da50fcc7ea63f`, worktree, en cours)

À l'écriture de ce document, cet agent est encore en cours. Résultats à reporter à la complétion.

---

## B. Audits de domaines approfondis

### B.1 — Sécurité & XSS → **78 / 100**

Projet client-only (zéro réseau, zéro télémétrie, zéro collecte). Surface d'attaque très réduite.

| # | Sévérité | Localisation | Problème |
|---|----------|--------------|----------|
| S1 | **Haute** | `package.json` | Dépendances vulnérables (vite 8.0.1, picomatch, postcss) — `npm audit` signale 2 high + 1 moderate. `npm audit fix` suffit. |
| S2 | **Haute** | `index.html` / `vite.config.js` | Aucune Content-Security-Policy. XSS non mitigée si faille introduite. |
| S3 | **Moyenne** | `main.ts:3248` | `JSON.parse(localStorage)` sans validation du schéma. Crash/DoS si corrompu. |
| S4 | **Moyenne** | `main.ts:3248-3252` | Pas de gestion `QuotaExceededError` (catch trop large, silent fail). |
| S5 | **Moyenne** | `main.ts:3225` | `innerHTML` avec interpolation — source en dur MAIS pattern fragile (leaderboard futur). |
| S6 | **Moyenne** | `index.html:7` | Google Fonts sans `crossorigin` ni `integrity`. |
| S7 | **Basse** | `main.ts` multiple | `innerHTML` alimentés par `game.score`/`game.kills` (`any` typé) — 0 risque actuel (nombres). |
| S8 | **Basse** | `dist/` | Pas de header `X-Content-Type-Options`/`X-Frame-Options`. Clickjacking possible si embarqué. |
| S9 | **Basse** | `index.html` | Inline `style="..."` partout → nécessiterait `unsafe-inline` si CSP. |
| S10 | Info | `main.ts:423` | `AudioContext` au module-load (sera suspended). Pas un trou. |
| S11 | Info | `main.ts` | Pointer lock sans `pointerlockerror` (adresse A.1 #6). |

**XSS** : 10 `innerHTML`, 0 `eval`/`new Function`/`document.write`. Toutes les sources actuelles sont des constantes en dur ou des nombres calculés → **non exploitables en l'état** mais fragiles. `textContent` dominant = bonne pratique. Point d'attention : `saveHighScore` écrit dans localStorage mais **n'affiche jamais** les scores relus — risque latent si un écran leaderboard est ajouté.

**Conclusion dimension 6 (données/télémétrie) : 100/100** — exemplaire. Zéro réseau, zéro collecte, moindre permission respectée.

**Top 3 actions :** (1) `npm audit fix`, (2) ajouter une CSP `default-src 'self'; connect-src 'none'; frame-ancestors 'self'`, (3) valider le schéma localStorage après `JSON.parse`.

### B.2 — Gameplay & boucle → **74 / 100**

Boucle solide et lisible, game feel au-dessus de la moyenne (screen shake, hitmarkers, damage numbers, muzzle flash, headshots, kill feed, damage direction indicators). Fondations techniques propres (BFS validation, dispose GPU, i-frames, cap particules).

| # | Sévérité | Localisation | Problème |
|---|----------|--------------|----------|
| G1 | **Critique** | `main.ts:3577, 2669` | Tremor + low-health vignette **non désactivables**. `fearFactor` jusqu'à ×4 à 1 HP gêne la visée au pire moment. |
| G2 | **Haut** | `main.ts:3205` | **PRESSURE TANK est un piège** — augmente le plafond stamina mais pas la conso/dash. Capacité sans valeur. |
| G3 | **Haut** | `main.ts:3199,3204` | BRASS ROUNDS (×1.25 dmg) + GEAR OVERCLOCK (×0.8 fireRate) stackent multiplicativement → +205% DPS sur 5 prises. Dominants. |
| G4 | **Haut** | `main.ts:2990,2995` | Pickups santé/ammo **détruits à plein** sans compensation. *(adresse A.1 — mais non, c'est H1 déjà fixé en vague 2)* |
| G5 | **Haut** | `main.ts:2314-2345` | Hitbox ennemi = cylindre 0.6 rayon **sans test de hauteur corporelle** → on peut toucher en visant au plafond. |
| G6 | **Moyen** | `main.ts:3520,2953` | Dash traverse les meubles mais peut coller contre une porte fermée en consommant quand même la stamina. |
| G7 | **Moyen** | `main.ts:2327` | Headshot zone étroite (`headY ± 0.25..0.35`), difficile >15m. |
| G8 | **Moyen** | `main.ts:3624-3648` | Blackouts aléatoires (~toutes les 20s) éteignent toutes les lampes. Quasi-aveugle en Abyss, mort sans feedback. |
| G9 | **Moyen** | `main.ts:3406,3419` | Arènes se déclenchent **sans vérifier les munitions** du joueur → soft-lock potentiel. |
| G10 | **Moyen** | `main.ts:1874-1894` | Scaling `1 + level×0.05` (×2.5 au L29). Sniper L29 = 49 dmg (quasi one-shot). Raid-boss brutal sans build DPS. |
| G11 | **Moyen** | `main.ts:3520` | Dash instantané (0→30 u/s en 1 frame), manque de weight. |
| G13 | **Moyen** | `main.ts:3438-3468` | Arène non-nettoyée = joueur bloqué (comportement ambigu). |
| G15 | **Bas** | `main.ts:2562-2620` | Aucun buffer d'input (clic rapide semi-auto peut être perdu). |
| G17 | **Bas** | `main.ts:2956-2957` | Damage flash via `setTimeout` 100ms (frame-rate dependent). |

**Score détaillé** (×20) : game feel 16, boucle 14, contrôles 12, difficulté 11, récompenses 10, feedback 13, bugs subtils 11, états de fin 13, sauvegarde 8, perf perçue 9 = **117/200 → 74/100**.

**Top 3 P0 :** (1) toggle "Reduce Motion" (tremor+shake+vignette), (2) fix G4 (ne pas détruire pickup à plein — *déjà fixé H1 vague 2*), (3) anti-répétition upgrades (max 3/upgrade).

### B.3 — IA ennemie → **56 / 100**

FSM 4 états fonctionnelle, détection par raycast, déplacement **sans pathfinding** (steering direct). Polish audiovisuel soigné mais problèmes structurels.

| # | Sévérité | Localisation | Problème |
|---|----------|--------------|----------|
| IA-PATH-1 | **Critique** | `main.ts:2899-2904` | **Aucun pathfinding** — les ennemis se coincent sur les murs (steering direct, pas de contournement). Le plus visible. |
| IA-TYPE-1 | **Critique** | `main.ts:2851-2950` | **3 types = reskins** — aucun branchement sur `e.subtype`. Grunt (melee) et Sniper (ranged) ont le même FSM. |
| IA-BUG-1 | **Haut** | `main.ts:2851` | **Superposition ennemis** — pas de séparation. 11 ennemis en arène convergent en 1 pile. |
| IA-PATH-2 | **Haut** | `main.ts:2900` | Pas de wall-sliding (asymétrie vs joueur qui slide). |
| IA-COMBAT-1 | **Haut** | `main.ts:2910-2914` | Sniper sans lead/anticipation — tire sur position actuelle, joueur qui sprint n'est jamais touché. |
| IA-COMBAT-2 | **Haut** | `main.ts:2906-2917` | **Pas de melee** — le Grunt (matraque) tire à 12 unités. Anti-thématique. |
| IA-SCALE-1 | **Haut** | `main.ts:1890-1894` | Scaling ×1.05/L vs upgrades exponentiels → late game trivial. |
| IA-PERF-1 | **Haut** | `main.ts:2314-2345` | O(N²) par frame via raycast (11 ennemis = 121 raycasts/frame). |
| IA-PERF-5 | **Moyen** | `main.ts:1821` | PointLight par ennemi (eyeLight) — 11 lumières dynamiques. |
| IA-DET-1 | **Moyen** | `main.ts:2889` | Pas d'angle de vue (360°) — le Sniper voit dans son dos. |
| IA-FSM-1 | **Moyen** | `main.ts:2893` | Pas d'état `search` (last known position). |
| IA-COMBAT-5 | **Moyen** | `main.ts:1894` | `attackTimer: 0` → tir immédiat sans windup (mort subite sans lecture). |
| IA-FB-1 | **Moyen** | `main.ts:1887` | Health bar invisible avant le 1er hit. |
| IA-FB-2 | **Moyen** | `main.ts:2891` | Pas d'indicateur visuel d'alerte (juste le son). |
| IA-TYPE-2 | **Moyen** | `main.ts:1809` | Sniper le plus rapide (5.5) — anti-thématique, devrait fuir. |

**Pathfinding réutilisable** : `mapgen.ts:221-233` (`bfsGraphDist`) + `309-325` (`bfsPath`) + `327-360` (`findChokepointBetween` avec BFS grid) existent déjà — `findChokepointBetween` reconstruit un chemin tile par tile. **Proposition : flow field précalculé par room** (O(rooms × W×H) une fois par niveau, lookup O(1) en runtime).

**Justification 56/100** : FSM +20, détection +10, feedback +10, pathfinding absent −20, types=reskins −10, superposition −5, scaling −3, sniper/melee −6. Pour passer à 75 : flow field + séparation + brancher subtypes. Pour 85 : lead sniper, melee grunt, scaling exponentiel, état search.

### B.4 — Rendu & graphismes → **64 / 100**

Vrai 3D Three.js (pas raycaster CPU). Tone mapping ACES + exposure 2.0. Ambiance biome réellement distincte (6 palettes). **Pas de post-processing** = défaut majeur.

| # | Sévérité | Dimension | Problème |
|---|----------|-----------|----------|
| R-2.1 | **Haute** | Lumières | Aucun culling par distance — 25-55 PointLight simultanées. |
| R-7.3 | **Haute** | Particules | Pas de billboard/additive — embers ressemblent à des billes grises. |
| R-9.1 | **Haute** | Post-prod | **Pas de bloom** — défaut majeur pour un steampunk bourré d'emissive. |
| R-10.1 | **Haute** | Perf GPU | Murs ~480 draw calls sans InstancedMesh. |
| R-7.2 | **Haute** | Particules | Pas de pooling — churn GPU par frame. |
| R-5.1 | **Haute** | A11y | Flicker à `Math.sin(t*30)` ≈ 4.8 Hz > seuil photosensible 3 Hz. |
| R-8.1 | **Haute** | A11y | Minimap couleur-seul — joueur et exit tous deux or, confusion daltonienne. |
| R-11.2 | **Haute** | Gameplay | Mur secret **non distinguable** visuellement (commentaire "one rivet missing" non codé). |
| R-2.5 | Haute | Fog | FogExp2 vs far plane fragile en Abyss. |
| R-3.2 | Haute | Textures | Tiling sol/plafond très visible (repeat W*2,H*2). |
| R-4.1 | Haute | Décors | ~400 meshes dédiés sans InstancedMesh. |

**Scores par dimension** : Raycaster 80, Matériaux/lumières 62, Textures 65, Décors 70, Lampes/ambiance 68, Viewmodels 82, Particules 55, Minimap 60, Post-prod 45, Perf GPU 50, Bugs visuels 70 = **moyenne 64/100**.

**Top 3 ROI** : (1) `UnrealBloomPass` (effet wow sur tout l'emissive), (2) `InstancedMesh` murs (480→1 draw call), (3) `THREE.Points` + `AdditiveBlending` + pooling pour particules. Ces 3 actions → ~80/100 sans toucher au style.

### B.5 — UX & menus → **42 / 100**

Direction artistique steampunk cohérente et soignée. **Accessibilité gravement déficiente**.

| # | Sévérité | Localisation | Problème |
|---|----------|--------------|----------|
| U-1 | **Critique** | `index.html:12-23` | Splash non navigable clavier (pas de `tabindex`/`keydown`). |
| U-2 | **Critique** | `index.html:91-104` | Briefing non navigable clavier (bloquant sans souris). |
| U-3 | **Critique** | `index.html:152-157` | Pause non navigable clavier. |
| U-4 | **Haut** | `index.html:106-130` | Death/Win/Level-complete au clic souris uniquement. |
| U-5 | **Haut** | `main.ts:3211-3234` | Upgrade : choix souris uniquement (pas de 1/2/3 clavier). |
| U-8 | **Haut** | `index.html:17-22` | Controls screen minimal (manque Sprint, Dash, brass keys). |
| U-10 | **Haut** | — | Pas de tutorial first-time UX. |
| U-13 | **Haut** | `style.css:188-194` | Minimap-legend à 0.55rem (~9px) illisible. |
| U-18 | **Haut** | `main.ts:2489` | Quadruple redondance headshot (showMessage + damage number + kill feed + hit marker). |
| U-31 | **Critique** | `main.ts:3246-3253` | **Leaderboard fantôme** — `saveHighScore` sauve en localStorage mais n'est jamais relu/affiché. |
| U-33 | **Critique** | `main.ts:241` | WebGL sans gestion d'erreur → écran noir silencieux. *(adresse A.1 #1)* |
| U-34 | **Haut** | `main.ts:423` | `new AudioContext()` sans try/catch. |
| U-35 | **Haut** | `main.ts:13` | Sensibilité souris `0.002` hardcodée. |
| U-36 | **Haut** | — | Pas de menu Settings (volume, sensibilité, shake, flash, FOV). |

**Scores** : Onboarding 5, Menus 2, HUD 4, Feedback 6, Weapon swap 9, Upgrade 5, Death/Win 4, Pause 6, Accessibilité 2, Cohérence visuelle 9, Robustesse 2 = **42/100**.

**Priorités top 3** : (1) rendre tous les menus navigables clavier (`tabindex`, `:focus`, listeners `keydown`), (2) try/catch WebGL + AudioContext + fallback, (3) afficher le leaderboard sauvegardé + menu Settings.

### B.6 — Performance → **52 / 100**

Base saine (antialias off, shared wallGeo/wallMat, dispose correct, furnitureGrid spatial hash, cap particules, cache Date.now). **3 problèmes CRITIQUES** non résolus.

| # | Sévérité | Localisation | Problème |
|---|----------|--------------|----------|
| P4 | **Critique** | `main.ts:887` | Murs = 1 draw call/mesh, pas d'InstancedMesh → ~140-480 draw calls. |
| P7 | **Critique** | `main.ts:971,3594` | ~25-35 PointLight non culled, coût GPU quadratique. |
| P9 | **Critique** | `main.ts:2352` | Allocation `new Mesh + new SphereGeometry + new Material` par particule → GC stutter. |
| P5 | Haute | `main.ts:1020-1250` | Décors non instanciés (~400 meshes). |
| P21 | Haute | `main.ts:2715-2846` | Minimap redraw complet à 60 fps. |
| P32 | Haute | `main.ts:243` | Pixel ratio mobile (cap 2, devrait être 1 sur low-end). |
| P2 | Moyen | `main.ts:3661-3716` | Tous les systèmes à 60 fps (killfeed/combo/indicators n'ont pas besoin de 60 Hz). |
| P12 | Moyen | `main.ts:2302` | `moveWithCollision` alloue `{x,z}` par appel. |
| P13 | Moyen | `main.ts:2296` | `doors.find` O(n) dans `isWalkable` (8 appels/mouvement). |
| P24 | Moyen | `main.ts:2657-2662` | `keysDiv.innerHTML = ''` + recréation par frame. |
| P25 | Moyen | `main.ts:2636,2665,2674` | `style.width` par frame → reflow. |
| P29 | Moyen | `main.ts:1` | `import * as THREE` (pas de tree-shaking). |
| P33 | Moyen | `main.ts:241` | `powerPreference: 'high-performance'` absent. |

**Top 5 ROI** : (1) InstancedMesh murs (140→1 draw call, +15-25 fps mobile), (2) culling PointLight par distance (-50-70% coût shader), (3) pooling particules 150 meshes (élimine GC stutter), (4) throttle minimap 30 fps + pixel ratio mobile (2 changements d'1 ligne), (5) HUD dirty-flag + `transform: scaleX`.

### B.7 — Mapgen & procédural → **62 / 100**

Structure saine (6 passes, Prim's MST, retry 10 + fallback) mais **couche de validation défaillante** — 3 bugs de soft-lock critiques.

| # | Sévérité | Localisation | Problème |
|---|----------|--------------|----------|
| M-1 | **Critique** | `mapgen.ts:520` | BFS `validate` traverse les **portes verrouillées** (cell 3) comme passables → peut valider une map où l'exit est derrière une porte sans clé. **Soft-lock garanti.** |
| M-2 | **Élevée** | `mapgen.ts:269-273` | `key_room` pas garantie si `candidates` vide → porte verrouillée posée sans clé. |
| M-3 | **Élevée** | `mapgen.ts:622` | `placeStairs` peut retourner null (résidu théorique, cf méta-vérif B.10). |
| M-4 | **Élevée** | `mapgen.ts:501` | Pas de validation stairs atteignable. |
| M-6 | Moyen | `mapgen.ts:282-298` | Trop d'arènes (10-15 à haut niveau) → spike de difficulté. |
| M-7 | Moyen | `mapgen.ts:375-389` | `findSpot` autorise cells spéciales (4/5/6) → exit/stairs obstrués. |
| M-8 | Moyen | `mapgen.ts` (tous) | `Math.random()` non seedé → bloque save mid-run et debugging. |
| M-9 | Moyen | `mapgen.ts:561-580` | Fallback 16×16 open trop visible (rupture immersion). |
| M-10 | Faible | `main.ts:68-71` | Biomes purement cosmétiques (pas d'effet sur la gen). |

**Solution PRNG seedé** proposée : `mulberry32` + `xmur3` — `const rng = mulberry32(xmur3('lvl'+level+'-run'+runId)())`. Pour une save : stocker `seed` + `level` suffit.

**Scores** : Architecture 16/20, Atteignabilité 6/20 (**3 bugs soft-lock**), Robustesse 8/10, Distribution 7/10, Reproductibilité 2/5, Biomes 3/5, Perf 5/5, Testabilité 5/10, Bugs subtils 6/10, Multi-floor 4/5 = **62/100**.

**Priorité absolue** : corriger `validate` (M-1) et garantir `key_room` (M-2) avant tout travail sur save/biomes. L'ajout d'un PRNG seedé (M-8) est le prérequis pour tout système de save mid-run.

---

## C. Vérifications contradictoires

### C.1 — Bugs C3 / C7 / C11 / C12

| Bug | Verdict | Résumé |
|-----|---------|--------|
| **C3** Barils chaîne | **CONFIRMÉ** | Timers chaîne non cancellés au `clearLevel`. Effets sonores/particules/dégâts s'appliquent après mort/level switch. Pas de crash, comportement incorrect. |
| **C7** AudioContext top-level | **RÉFUTÉ** | `new AudioContext()` ne crash pas sur Safari iOS — crée un contexte `suspended`. `resume()` au clic `btn-play` (3950) débloque. Pattern standard. |
| **C11** setTimeout orphelins | **CONFIRMÉ** (lignes fausses dans l'affirmation) | Vrais timers problématiques : 2010 (barils), 2957 (damageFlash), 3455 (spawnArenaWave → ennemis fantômes), 3478 (fadeTransition → buildLevel après mort). Blackout 3631-3644 inoffensifs (tableau vidé). |
| **C12** Code mort | **CONFIRMÉ** | `player.vz`, `formatWeaponStats`, `compareStats` jamais lus (grep). `GRAVITY` jamais lu. Restes de features abandonnées. Impact : confusion, pas de bug runtime. |

### C.2 — Bugs H3 / H5 / H6 / H9 / H10 / H11

| Bug | Verdict | Résumé |
|-----|---------|--------|
| **H3** Pas de master gain | **CONFIRMÉ** | Aucun master gain/compressor. Sommation pic ≈ 1.68 > 1.0 en headshot fatal. Pas de limiter spec W3C. *(adresse A.2 #1)* |
| **H5** Memory leak ennemis | **RÉFUTÉ** (déjà fixé `8f0b702`) | `updateEnemies` 2862-2871 dispose geometry+material des ennemis morts, guard `_disposed`. |
| **H6** Damage numbers fuite GPU | **PARTIEL** | Création canvas+texture par hit (2498-2513) CONFIRMÉE. Dispose à la fin de vie (2529-2530) → pas de fuite. Mais aucun cap → pic d'alloc en rafale. |
| **H9** update boucle hors playing | **RÉFUTÉ** | `update` 3490 : `if (game.state !== 'playing') return;` avant toutes les sous-boucles. |
| **H10** HUD innerHTML/style par frame | **PARTIEL** | 1 seul `innerHTML = ''` (reset, exagéré). Mais `style.width`/`style.background`(gradients)/`style.opacity` chaque frame sans dirty-flag → reflow/repaint 60fps réel mais modéré. |
| **H11** Minimap redraw 60fps | **CONFIRMÉ** | `minimapCanvas.width = SIZE` (reset contexte) + redraw complet à 60fps, aucun throttle. Coût réel mais faible (180×180). |

---

## D. Méta-vérification des réfutations vague 2

Agent `a6bfda02baa4c5ce5` — **6/6 réfutations/fixs corrects** (1 réserve de wording sans impact sur la conclusion).

| # | Réfutation/Fix vague 2 | Méta-verdict | Nuance |
|---|---|---|---|
| **C1** | RÉFUTÉ (guards aux call sites préexistaient) | **CORRECT** | Les 3 guards (`explodeBarrel` 1994, `raycast` 2322, `updateProjectiles` 3024) existaient avant le fix 23712ec. Bug originel non-exploitable. Fix défensif légitime mais non nécessaire. |
| **C8** | RÉFUTÉ partiellement (exit→arena garantit candidates≥1) | **CORRECT sur le fond, IMPRÉCIS dans le wording** | `placeStairs` n'exclut PAS `'arena'` (affirmation du rapport fausse) — c'est justement ce qui garantit candidates≥1 sur étages intermédiaires. Le "résidu" stairDown=null sur dernier étage est inoffensif (pas de stair placé = pas de soft-lock possible). |
| **C10** | PARTIELLEMENT CONFIRMÉ (churn, pas de noir) | **CORRECT** | Doc Three.js confirme : `dispose()` sur CanvasTexture + matériau → recréation auto au prochain rendu, pas de noir, juste churn GPU. Fix appliqué pour robustesse. |
| **H8** | CONFIRMÉ + fix appliqué | **Fix CORRECT et COMPLET** | Cap (3514) + HUD (2665) + reset (3871) utilisent `staminaMult`. Aucun `Math.min(100,` résiduel. |
| **H2** | CONFIRMÉ + fix appliqué | **Fix CORRECT et bien placé** | `startAmbient(getBiome(game.level).name)` à 3904, après `game.level++` (3900) et `buildLevel` (3903), dans `fadeTransition`. |
| **C5** | CONFIRMÉ + fix appliqué | **Fix CORRECT et ROBUSTE** | Snapshots après définition (53-54), restauration avant `player.health` (3862-3874), aucun upgrade n'ajoute de prop à CFG/WEAPONS, shallow clone sûr (`CFG.COLORS` jamais muté). |

**Conclusion :** la vague 2 a fait un travail rigoureux. La vague 1 avait sur-classé C1 (Critique → non-exploitable) et mal décrit C8/C10. Les fixes C5/H2/H8 sont solides.

---

## E. Vérification contradictoire F-01..F-34

Agent `a78000ebab17bf7df` — vérification de l'état courant des 34 bugs de la vague 1.

**Bilan : 12 FIXÉS, 20 CONFIRMÉS, 3 PARTIELS.**

| Verdict | Bugs |
|---------|------|
| **FIXÉS (12)** | F-01, F-02, F-04, F-05, F-06, F-09, F-10, F-11, F-12, F-15, F-16, F-23 — tous par les commits `08719fe`, `23712ec`, `8f0b702`, vérifiés en code courant |
| **CONFIRMÉS (20)** | F-03 (barils setTimeout), F-07 (audioCtx top-level), F-13 (spawnArenaWave orphelin), F-14 (fadeTransition orphelin), F-17 (weaponSwap refill arme possédée = exploit ammo infini), F-18 (raycast IA auto-détecte), F-19 (pas de save mid-run), F-20 (3 ennemis/30 niveaux), F-21 (setTimeout orphelins), F-22 (combo non reset entre niveaux), F-24 (code mort GRAVITY/vz), F-25 (MAX_LEVEL off-by-one — **désormais fixé par A.1/A.3**), F-26 (doors.find O(n)), F-28 (damageFlash race), F-29 (dépassement MAX_LIGHTS), F-30 (triple nommage), F-31 (pas de fallback WebGL — **désormais fixé par A.1**), F-32 (pas de gestionnaire d'erreur global), F-33 (Math.random non seedé) |
| **PARTIELS (3)** | F-08 (changeFloor soft-lock stairs null — résidu théorique inoffensif), F-27 (clé string furnitureGridKey — grid spatial existe mais clé string persiste), F-34 (weaponsDropped reset OK mais spawn hardcoded) |

**Points notables :**
- F-25 et F-31 sont désormais fixés par les fusions P1 de cette vague (A.1, A.3).
- F-07 (audioCtx) : la méta-vérif C7 a réfuté le "crash Safari iOS" — `new AudioContext()` crée un contexte suspended, pas d'exception. Le lazy-init n'est donc pas un bloquant crash, mais un fix de robustesse reste recommandé (geste utilisateur avant resume).
- F-17 (weaponSwap ammo infini) : **exploit réel non fixé** — `player.ammo[wid] = WEAPONS[wid].ammoMax` s'exécute même si l'arme était déjà possédée. Guard `if (!player.weapons[wid])` manquant.

---

## F. Audits de domaines approfondis (suite)

### F.1 — Code quality → **62 / 100**

| # | Sév. | Localisation | Problème |
|---|------|-------------|----------|
| 1 | Critique | `main.ts:1-3970` | Monolithe 3970 lignes, 39 sections `// SECTION:`, 86 fonctions, 43 globals mutables |
| 2 | Critique | `main.ts:145` | `game: Record<string,any>` — état non typé, 9 états string sans union, props dynamiques ajoutées à runtime |
| 3 | Critique | `main.ts:3489-3721` | `update(dt)` boucle-dieu 232 lignes touchant ~45 globals, ~33 systèmes/frame inline |
| 4 | Critique | `main.ts:836-1811` | `buildLevel` 975 lignes, 13 sous-responsabilités, switch 13 cases + chaîne 6 branches |
| 5 | Élevé | `tsconfig.json:6` | `strict: false` — **353 erreurs** si activé (vérifié `tsc --strict`), ~300 paramètres `any` implicites (TS7006), corrections mécaniques |
| 7 | Élevé | `main.ts:3198-3238` | `ALL_UPGRADES` mute en place `WEAPONS`/`CFG` — pattern fragile (snapshot/restore `ORIG_*`) |
| 8 | Élevé | `main.ts:211-218` | Tableaux d'entités non typés (`enemies = []`, etc.) |
| 10 | Élevé | `main.ts:156-175` | Naming trompeur : `player.z` = hauteur (Y three.js), `player.y` = profondeur (Z three.js) |
| 11 | Moyen | `main.ts:2133-2150` | Dead code `formatWeaponStats`, `compareStats` jamais appelés |
| 12 | Moyen | `main.ts:16,157` | Dead code `GRAVITY`, `player.vz` jamais lus |
| 24 | Info | `package.json` | Zéro test — `mapgen.ts` est pur et parfaitement testable |

**Top 5 refactors par ROI** : (1) `strict: true` + 353 annotations mécaniques, (2) extraire `audio.ts` (421-783), (3) extraire `entities.ts`/`collision.ts`/`weapons.ts` (modèle `mapgen.ts`), (4) pattern immuable pour upgrades, (5) helper `disposeMesh(obj)` partagé.

### F.2 — README & documentation → **62 / 100**

README visuellement soigné, honnête sur le statut, features toutes réelles (zéro fantôme). **En retard de ~3 mois** sur le code.

| # | Sév. | Localisation | Problème |
|---|------|-------------|----------|
| D1 | Haute | `README.md:143` | `R — Recharger` documenté mais jamais codé — **désormais fixé par A.3** |
| D2 | Haute | `main.ts:3520` | `Space` (dash) codé mais non documenté — **désormais fixé par A.3** |
| D4 | Haute | `README.md:107` | URL de clone erronée `Wolfenstom3D.git` vs remote réel `Wolfenstom.git` |
| D9 | Haute | `README.md:34-42` | Captures d'écran entièrement placeholder |
| D12 | Haute | global | README 100% FR mais jeu 100% EN — incohérence i18n |
| D18 | Haute | `docs/superpowers/specs/2026-03-20-enemy-overhaul-design.md` | Spec 6 ennemis vs 3 livrés — non implémentée |
| D21 | Haute | (absent) | Aucun `CONTRIBUTING.md` |
| D23 | Haute | (absent) | Aucun `CHANGELOG.md` |
| D24 | Haute | (absent) | Aucun fichier `LICENSE` — statut juridique ambigu (repo public GitHub) |

**Points forts** : features 95/100 (toutes réelles), docs d'audit 90/100 (`AUDIT-FINAL.md` + `AUDIT-V2-DEEPDIVE.md` exemplaires), stack technique vérifiée conforme. Gouvernance 10/100 (0 LICENSE/CONTRIBUTING/CHANGELOG/ARCHITECTURE).

### F.3 — Build & tooling → **62 / 100**

| # | Sév. | Localisation | Problème |
|---|------|-------------|----------|
| 2.1 | Haute | `tsconfig.json:6` | `strict: false` — code non type-safe |
| 12.1 | Haute | `package.json:8` | `build` sans `tsc --noEmit` — build peut réussir malgré erreurs de type |
| 1.1 | Haute | `package.json:7-9` | Scripts `typecheck`/`lint`/`format`/`test` manquants |
| 1.7 | Haute | `package.json:11-15` | Pas d'ESLint/Prettier/Vitest |
| 6.2 | Haute | `src/main.ts:1` | `import * as THREE` empêche le tree-shaking — bundle embarque 639 kB three quasi-entier |
| 3.5 | Haute | `vite.config.js` | Pas de `manualChunks` — three non isolé, cache busting intégral |
| 3.6 | Haute | `vite.config.js` | Pas de code-splitting par écran — écrans post-start en bundle initial |
| 10.1 | Moyenne | (absent) | Pas de `vercel.json` |
| 1.3 | Moyenne | `package.json` | Pas d'`engines.node` |

**Top 10 actions (~1 j-h) pour passer 62 → ~85** : `tsc --noEmit && vite build`, scripts typecheck/lint/test, `strict: true`, imports nommés THREE (gain -150 à -200 kB), `manualChunks`, `sourcemap: false` explicite, `engines.node`, viewport+theme-color+favicon (fait en A.3), `vercel.json`, `.gitignore` étendu.

### F.4 — Testabilité & QA → **18 / 100** (critique)

| # | Sév. | Localisation | Problème |
|---|------|-------------|----------|
| T1-T6 | Bloquant | `main.ts:241,240,423,308-414,2562-3967,3969` | WebGL/DOM/Audio/Textures/EventListeners/Loop instanciés au top-level → `main.ts` **crash immédiatement** à l'import dans Vitest/jsdom |
| T7 | Critique | `main.ts:9-3487` | ~76 globals mutables → état partagé, pas d'isolation |
| T8 | Critique | `main.ts:145` | `game: Record<string,any>` — pas de type safety |
| T13 | Haut | `mapgen.ts:501,561,612,309,221` | Fonctions pures (`validate`, `fallbackMap`, `placeStairs`, `bfsPath`, `bfsGraphDist`) non exportées → tests indirects only |
| T15-T16 | Bloquant | `package.json` | Zéro test, zéro framework, zéro CI |
| T19-T22 | Haut | `main.ts` (0 hit) | Aucun debug overlay, FPS counter, cheat code, level skip, seed RNG, `window.__debug` → QA manuel bloqué à "jouer 30 niveaux pour reproduire" |

**`mapgen.ts` est le seul module testable** (pur, 665 lignes, déterministe avec `Math.random` mockable). **~15% du code est pur mais prisonnier du monolithe.**

**Stratégie priorisée** : P0 Vitest + `export` mapgen + 10 tests (`mapgen.ts` 100% couvert, ~1 j-h) ; P1 extraire `lib/combat.ts`/`lib/scaling.ts`/`lib/format.ts` + 25 tests + 13 tests de non-régression bugs P0 + CI ; P2 intégration + debug tools dev-only ; P3 E2E Playwright + modularisation. **Total réaliste : ~20-30 j-h pour 60% coverage avec CI verte.**

### F.5 — Physics & collisions → **61 / 100**

Modèle hybride 2.5D (3 couches : tuiles grid, meubles spatial hash + cercles, entités distance ponctuelle). Le joueur est un cercle (4 coins bbox), les ennemis sont des **points** (pas de rayon).

| # | Sév. | Localisation | Problème |
|---|------|-------------|----------|
| 6.1 | Haute | `main.ts:16,157,1798` | `GRAVITY`/`player.vz`/`player.z` **code mort** — jeu purement 2D-plan, aucun gameplay vertical |
| 9.1 | Haute | `main.ts:2898,2903,2909` | **Ennemis se superposent** (pas de séparation) — pile infligeant N attaques simultanées |
| 10.4 | Haute | `main.ts:2007-2010` | **Chaîne barils ignore LOS** — explosion traverse les murs |
| 2.3 | Moyenne | `main.ts:3533,3543` | Pas de substepping → tunneling dash à basse FPS |
| 4.1 | Moyenne | `main.ts:2314-2344` | Raycast : ennemi testé avant meuble → tir travers meuble fin |
| 4.3 | Moyenne | `main.ts:2327` | Headshot ignore `cameraBobY` → visée inconsistante à la marche |
| 10.1 | Moyenne | `main.ts:1973` | **Barils non solides** (pas dans `furnitureGrid`) |
| 10.3 | Moyenne | `main.ts:3022-3031` | Projectiles traversent barils — cannon ne peut pas exploser barils à distance |
| 13.2 | Moyenne | `main.ts:2290,2296` | `doors.find` O(n) par `isWalkable` |

**Points corrects** : dash respecte les collisions (i-frames séparées), portes fermées bloquent raycast, meubles bloquent joueur+ennemis, knockback direction correcte, `dt` plafonné à 0.05.

### F.6 — Animation & FX → **72 / 100**

Système FX riche et thématique (viewmodel bob/recoil/hammer/spin, damage numbers canvas, hit markers, indicateurs directionnels, decals, lumière de tir, particules ambient biome-spécifiques, flicker lampes, blackouts, tremor peur, fade transitions, menu camera smoothstep). 99% frame-independent.

| # | Sév. | Localisation | Problème |
|---|------|-------------|----------|
| P1 | **Critique** | `main.ts:3598` | **Lamp `flicker` ~3-10 Hz > seuil photosensible 3 Hz** — crise épilepsie possible |
| P2 | Haute | `style.css:526` | **Death glitch 6.7 Hz > 3 Hz** — risque photosensible |
| P3 | Haute | `main.ts:3624-3648` | Blackout aléatoire ~toutes les 21s, Abyss 2s → mort aléatoire |
| P4 | Haute | global | **Aucun `prefers-reduced-motion`** — shake/flicker/glitch/tremor/pulse non désactivables |
| P5 | Moyenne | `main.ts:3577-3579` | Tremor peur permanent non désactivable (4× à bas health) |
| P6 | Moyenne | `main.ts:182-186` | `triggerShake` rallonge durée si shake en cours (bug) |
| P7 | Moyenne | `main.ts:2350-2358,2497-2518` | Pas de pooling particules + canvas 256×64 par damage number → GC pressure |
| P8 | Faible | `main.ts:3567` | Martelet pistol `*= 0.9` non-dt (framerate-dependent) |

**Points forts** : menu camera smoothstep (excellent), damage numbers headshot différenciés, cap decals 30 + dispose propre, cap particules 150 + dispose, dt clamp. **Verdict : 2 violations photosensibles critiques (flicker + glitch) + blackout punitif non désactivable doivent être corrigés avant diffusion publique.**

### F.7 — Production & release → **41 / 100**

MVP abouti et techniquement remarquable pour 5426 LOC, jouable de bout en bout sur desktop WebGL. **Non prêt pour release publique large.**

| # | Sév. | Catégorie | Problème |
|---|------|-----------|----------|
| RR-02 | BLOQ | Bug | **F-07** : `new AudioContext()` top-level — (méta-vérif C7 : pas un crash, mais fix de robustesse recommandé) |
| RR-03 | BLOQ | Bug | **F-21** : 9 `setTimeout`, 0 `clearTimeout` — race conditions après restart |
| V-01 | BLOQ | Versioning | Version `1.0.0` sans tag git correspondant |
| CI-01 | BLOQ | CI/CD | Aucun `.github/workflows/` — 0 automatisation |
| CI-02 | BLOQ | CI/CD | Pas de script `typecheck` — `vite build` ne typecheck pas |
| RR-08 | CRI | Perf | `MAX_LIGHTS` dépassé (~57 PointLight pire cas) — shader "too many uniforms" |
| A11-01 | BLOQ | A11y | Score 18/100 — bloquant release large (risque photosensibilité) |
| LG-01 | Haute | Legal | Pas de fichier `LICENSE` — statut ambigu |
| AN-01 | Haute | Monitoring | 0 tracking, 0 error reporting — crashes prod invisibles |

**États** :
- **Beta privée** (testeurs desktop avertis) : **prête en ~5 h** (F-07 + F-21 + push + LICENSE + typecheck script)
- **Release publique honnête** (desktop, audience large) : **~30-40 h** (~5-6 j) — a11y, save mid-run, CI, monitoring, legal, meta SEO
- **Release publique large** (desktop + mobile) : **~60-80 h** — input tactile, HUD responsive, i18n, PWA

**Top 3 actions immédiates (<1 h, bloquantes)** : (1) `git push origin main` (8 commits P0 non pushés), (2) fix F-07 lazy-init audioCtx, (3) créer `LICENSE`.

### F.8 — Feature discovery → **62 / 100**

FPS core mature (18/20 features existantes), code propre, juice solide. **Rogue-lite inachevé** (7/15 profondeur) : boucle meta-progression absente, thème steampunk cosmétique, standards du genre manquants (save, leaderboard UI, settings, difficulté, mobile).

| # | Sév. | Problème |
|---|------|----------|
| D11 | Info | Dead code `compareStats` jamais appelée |
| D12 | Info | `arenaState.spawnQueue` champ déclaré, jamais utilisé |
| D13 | Info | Commentaire "one rivet missing" mensonger (mur secret non distinguable) |
| §1.31 | Moyen | **Secrets ne contiennent aucun loot exclusif** — `secretsFound` cosmétique, aucune motivation à chercher |
| M2 | Moyen | **Leaderboard fantôme** — `saveHighScore` écrit en localStorage mais jamais affiché |
| §win | Faible | Victoire ne définit pas d'état distinct — `game.state` reste `'levelComplete'` |

**Top 3 ROI** : (1) implémenter leaderboard UI (fantôme explicite, ~2h), (2) brancher les secrets (loot + indice visuel + score bonus), (3) fondations meta-progression (monnaie de run + meta-shop entre runs).

### F.9 — Bug hunting exhaustif → **20 bugs NOUVEAUX**

Agent `a1458df08a1a0c15f` — lecture intégrale `main.ts` (3971 lignes) + `mapgen.ts` (664 lignes), croisée avec AUDIT-FINAL et AUDIT-V2-DEEPDIVE pour ne redocumenter que les bugs NOUVEAUX.

| # | Sév. | Catégorie | Titre | Fichier:ligne |
|---|------|-----------|-------|--------------|
| **N1** | **Critique** | Logic / IA | **Ennemis tirent à travers les murs** (raycast self-hit au 1er step) | `main.ts:2314-2334, 2913-2914` |
| N2 | Haut | Fuite GPU | `updateProjectiles` ne dispose pas geometry/material/PointLight des projectiles | `main.ts:3021, 3028, 3032` |
| N3 | Haut | Fuite GPU | `collectPickup` ne dispose pas geometry/material des pickups collectés | `main.ts:2990, 2995, 3007-3008` |
| N4 | Haut | Fuite GPU | `closeWeaponSwap` ne dispose pas les scènes/modèles de preview (seulement les renderers) | `main.ts:2250-2254` |
| N5 | Haut | Audio | `stopAmbient()` jamais appelé à `pauseGame`/`playerDeath`/`levelComplete`/`restartGame` → drones/percussions continuent en pause et après mort | `main.ts:3928-3945, 2962-2972, 3177-3193, 3917-3926` |
| N6 | Haut | State machine | `arenaState` non reset à `playerDeath`/`levelComplete`/`nextLevel` → `arenaState.active` reste true après mort, le `setTimeout(spawnArenaWave)` orphelin fire sur l'état réinitialisé | `main.ts:2962-2972, 3177-3193, 3898-3915, 3384, 3438-3469` |
| N7 | Haut | Save / Stats | `playerDeath` ne ajoute PAS `game.kills`→`totalKills` ni `game.timer`→`totalTimer` → leaderboard et stats de fin affichent des valeurs incomplètes à la mort | `main.ts:2962-2972, 3246-3253` |
| N8 | Moyen | Performance | Array `enemies` grossit indéfiniment (ennemis morts jamais splice jusqu'à `clearLevel`) → `raycast` et `updateEnemies` itèrent sur des centaines de morts | `main.ts:2851-2873, 2321-2334` |
| N9 | Moyen | Race condition | `changeFloor` ne sauvegarde pas `player.dashTimer`/`dashDirX/Z` → dash fantôme depuis la stair après transition d'étage | `main.ts:3128-3134, 3530-3535` |
| N10 | Moyen | Off-by-one / mapgen | `placeStairs` peut écraser un stair existant (stairUp→cell 6 sur le même tile qu'un stairDown→cell 5) sur les étages intermédiaires | `mapgen.ts:612-625, 654-656` |
| N11 | Moyen | Validation | `validate` (mapgen) considère cell 7 (secret wall) comme passable, mais `isWalkable` (main) la bloque → validate peut accepter un niveau injouable | `mapgen.ts:519-520`, `main.ts:2288-2292` |
| N12 | Moyen | Visual / collision | Portes non-collisionnées pendant l'animation d'ouverture : `isWalkable` retourne true dès `door.open=true`, mais le mesh est encore visuellement fermé | `main.ts:2293-2298, 3619-3621` |
| N13 | Moyen | Race condition | `setTimeout` du blackout capturent `lampLights` par live binding → après `changeFloor`/`restartGame`, ils écrasent l'intensité des NOUVELLES lampes pendant ~1 frame | `main.ts:3623-3648` |
| N14 | Moyen | Logic | `nextLevel` ne reset pas `player.dashCooldown`/`dashTimer`/`shootTimer`/`sprinting`/`bobActive` → le joueur peut démarrer le niveau suivant en plein dash | `main.ts:3898-3915` |
| N15 | Bas | Logic / design | `showUpgradeScreen` peut re-piocher l'upgrade `regen` (booléen) → l'upgrade slot est gaspillé si déjà possédé | `main.ts:3198-3209, 3216-3234` |
| N16 | Bas | Edge case | `spawnArenaWave` ne vérifie pas que le spawn n'est pas sur le joueur | `main.ts:3415-3434` |
| N17 | Bas | State machine | `floorTransitionCooldown` global non reset à `initGameState`/`restartGame` | `main.ts:3118, 3858-3876` |
| N18 | Bas | Edge case | `collectPickup` health/ammo détruit le pickup si full (sans score) au lieu de le laisser pour plus tard | `main.ts:2990, 2995` |
| N19 | Bas | Input / state | `Escape` n'a aucun handler dans les états `'dead'`, `'levelComplete'`, `'upgrading'`, `'menu'` | `main.ts:2562-2580` |
| N20 | Bas | Race condition | Double-clic sur `btn-next-level` → `showUpgradeScreen` appelé 2x → re-pioche 3 nouvelles cartes (reroll gratuit) | `main.ts:3954-3957, 3211-3234` |

**Détail N1 (Critique) — tirs à travers les murs :** Dans `raycast`, le 1er step teste le point à 0.2 unités de l'ennemi source. La boucle `for (const e of enemies)` (ligne 2321) ne skippe PAS l'ennemi source. `ex*ex + ez*ez = 0.04 < 0.6` → hit sur l'ennemi lui-même, `dist = 0.2`, retour immédiat sans tester les murs. À la ligne 2914, la condition `!hit || (hit.type === 'enemy' && hit.enemy !== e) || hit.dist >= dist - 0.5` est fausse (self-hit, `dist > 0.7`) → l'ennemi tire et `damagePlayer` est appelé **à travers les murs, à toute distance**. Plus grave que H10 (qui le notait "plausible à courte distance").

**Fix N1 suggéré** : `raycast(ox, oz, angle, maxDist, ignoreEnemy)` + `if (e.state === 'dead' || e === ignoreEnemy) continue;`. Appel ennemi : `raycast(e.x, e.z, angleToPlayer, dist + 1, e)`.

**Bugs déjà documentés vérifiés (non redocumentés) :** C1 (guard dead appliqué), C2 (wavePending appliqué), C4 (guard state dead appliqué), C5 (snapshots ORIG appliqué), C6 (pointerLockGrace appliqué), C9/H3/H4 (dispose ennemis appliqué), C10 (globalMats/globalTex sets appliqué), H1 (collected marqué appliqué), H2 (startAmbient rappelé appliqué), H7 (HUD dash cooldown appliqué), H8 (staminaMult appliqué). Non fixés : C3, H5/F-13 (setTimeout orphelins), H9 (weaponSwap refill), H10 (précisé par N1), F-21 (englobe C3/H5/H6 + N13), F-22/M7 (combo non reset), F-25/M6 (MAX_LEVEL — désormais fixé), sticky keys (désormais fixé A.1), KeyE repeat (désormais fixé A.1).

---

## G. Score global consolidé V3

| Dimension | Score V2 | Score V3 | Δ | Couverture |
|-----------|----------|----------|---|------------|
| Sécurité & XSS | (partiel) | **78** | NEW | 11 constats |
| Gameplay & boucle | (partiel) | **74** | NEW | 17 constats |
| IA ennemie | (non couvert) | **56** | NEW | 15 constats |
| Rendu & graphismes | (partiel) | **64** | NEW | 11 dimensions |
| UX & menus / a11y | 18 | **42** | NEW | 36 constats |
| Performance | 52 | **52** | = | 13 constats |
| Mapgen & procédural | (partiel) | **62** | NEW | 10 constats |
| Code quality | (partiel) | **62** | NEW | 26 constats |
| README & docs | (partiel) | **62** | NEW | 27 constats |
| Build & tooling | (partiel) | **62** | NEW | 37 constats |
| Testabilité & QA | (non couvert) | **18** | NEW | 25 constats |
| Physics & collisions | (partiel) | **61** | NEW | 25 constats |
| Animation & FX | (partiel) | **72** | NEW | 15 constats |
| Production & release | (non couvert) | **41** | NEW | 60 constats |
| Feature discovery | (partiel) | **62** | NEW | inventaire features |

**Score global V3 (moyenne pondérée 15 dimensions) : 59 / 100**

vs V2 : 42-44 → **+15 à +17 points** grâce aux correctifs P0/P1 fusionnés et à la couverture élargie (15 dimensions vs 8).

**Verdict global V3 :** MVP techniquement solide et fonctionnellement riche, code propre sur les marqueurs explicites (0 TODO, style cohérent, `mapgen.ts` exemplaire). Faiblesses structurelles : monolithe 3970 lignes, `strict: false`, zéro test, zéro CI, 2 violations photosensibles critiques, save mid-run absente, meta-progression inexistante. **Jouable maintenant en beta privée desktop** après ~5 h de fixes (F-07, F-21, push, LICENSE, typecheck). **Non prêt pour release publique large** (a11y, mobile, monitoring, legal).

---

## H. Correctifs P1 fusionnés sur main (cette vague)

3 worktrees isolés, tous build-OK, fusionnés sur `main` (commit `46c531b`) :

| Worktree | Correctifs | Build |
|----------|-----------|-------|
| `agent-a881d3ef734266c63` (audio) | Master GainNode + Compressor, `onended` disconnect (27 nœuds), `src.stop()` explicite (7 BufferSource), 3e biome interval → setTimeout récursif cancellable | `tsc` EXIT 0, `vite build` OK |
| `agent-afc3da50fcc7ea63f` (off-by-one+README) | README contrôles (retirer R, ajouter Space dash), MAX_LEVEL off-by-one (`>= MAX_LEVEL - 1`), viewport meta complet, theme-color, apple-mobile-web-app-capable, `touch-action: none` | `tsc` EXIT 0 |
| `agent-a46bf1104f4c550be` (robustesse) | Détection WebGL + fallback user-friendly, handlers visibilitychange/blur, `resetInputState()` helper (sticky keys), guards d'état boutons, handler pointerlockerror, contextmenu block, guard `e.repeat` | `tsc` EXIT 0 |

**Conflit résolu :** `levelComplete()` — les worktrees robustesse et off-by-one modifiaient la même condition `if (game.level >= MAX_LEVEL)`. Résolu en faveur de la version commentée `game.level >= MAX_LEVEL - 1` (équivalente, mieux documentée).

**Build production final :** `npm run build` OK en 115 ms (612 kB, warning >500 kB préexistant).

---

## I. Roadmap V3 priorisée

### P0 restants (bloquants release publique, ~1-2 j-h)

1. **N1 tirs à travers les murs** (`main.ts:2314-2334, 2913-2914`) — paramètre `ignoreEnemy` au raycast IA. **Critique gameplay.**
2. **M-1 mapgen soft-lock** (`mapgen.ts:520`) — BFS `validate` traverse portes verrouillées. **Critique.** Correction : exclure cell 3 du BFS.
3. **M-2 key_room garantie** (`mapgen.ts:269-273`) — porte verrouillée sans clé. Correction : nicher si `candidates` vide.
4. **F-21 setTimeout cleanup** — tracker IDs + `clearTimeout` dans `clearLevel`. 9 sites. (Adresserait aussi N6, N13, C3, F-13, F-14.)
5. **Toggle Reduce Motion** — `prefers-reduced-motion` + Settings menu (désactive tremor/shake/flicker/blackout/glitch). Adresse G1, R-5.1, P1, P2, P3, P4, P5.
6. **F-17 weaponSwap ammo infini** — guard `if (!player.weapons[wid])` avant refill. **Exploit réel.**
7. **N5 stopAmbient()** — appeler dans `pauseGame`/`playerDeath`/`levelComplete`/`restartGame`.
8. **N6 reset arenaState** — dans `playerDeath`/`levelComplete`/`restartGame`.
9. **N7 stats mort** — `game.totalKills += game.kills; game.totalTimer += game.timer;` avant `saveHighScore()` dans `playerDeath`.
10. **Leaderboard UI** — afficher les scores sauvegardés depuis le splash (M2/§feature).

### P1 (haut ROI, ~5-10 j-h)

11. **N2/N3/N4 fuites GPU** — `disposeProjectile`, `disposePickup`, `disposeSwapScenes` (traverser + dispose geometry/material/lights).
12. **F-07 lazy-init audioCtx** — `resume()` au 1er geste utilisateur (robustesse, pas crash).
13. **Pathfinding flow field** (IA-PATH-1) — réutiliser `bfsGraphDist`/`bfsPath`, lookup O(1).
14. **InstancedMesh murs** (P4) — 140-480 → 1 draw call, +15-25 fps mobile.
15. **Bloom** (R-9.1) — `UnrealBloomPass` sur tout l'emissive.
16. **Pooling particules** (P9) — 150 meshes pré-alloués, élimine GC stutter.
17. **Culling PointLight** (P7) — K lumières les + proches, eye lights → sprites emissive.
18. **Save mid-run** (F-19) — checkpoint début de niveau + PRNG seedé (M-8).
19. **CI GitHub Actions** (CI-01) — `tsc --noEmit` + `vite build` + (plus tard) Vitest.
20. **Vitest + `export` mapgen** (T15) — `mapgen.ts` 100% couvert, ~1 j-h, base CI.
21. **Sentry** (AN-01) — error reporting prod gratuit.
22. **LICENSE + vercel.json + .gitignore étendu + README clone URL** (LG-01, D4, 10.1).
23. **N10 placeStairs écrasement** — exclure le room déjà choisi par le 1er appel.
24. **N12 collision portes** — décaler la collision sur `openTimer > 0.3`.
25. **N14 reset état transitoire joueur** dans `nextLevel`.

### P2 (polish, ~10-20 j-h)

26. Imports nommés THREE (6.2) — gain bundle -150 à -200 kB.
27. `manualChunks` (3.5) — three chunk séparé, cache long-terme.
28. `strict: true` progressif (2.1) — 353 erreurs mécaniques.
29. Séparation ennemis (9.1, IA-BUG-1) — boids-style, anti-superposition.
30. Barils solides + LOS chaîne + projectiles vs barils (10.1, 10.4, 10.3).
31. Headshot + cameraBobY (4.3) — justesse visée.
32. `doors.find` → Map indexé (13.2, F-26) — perf.
33. Menu Settings complet (volume, sensibilité, shake, flash, FOV).
34. PWA (`vite-plugin-pwa`) — installable + offline (jeu 100% procédural, quasi-gratuit).
35. N8 splice ennemis morts (ou array séparé `deadEnemies`).
36. N9 sauvegarder/restaurer `dashTimer`/`dashDirX/Z` dans `changeFloor`.

### P3 (refactors long terme, ~20-30 j-h)

37. Modularisation `main.ts` → ~10 modules (`audio.ts`, `entities.ts`, `collision.ts`, `weapons.ts`, `upgrades.ts`, `arena.ts`, `gameLoop.ts`, `state.ts`).
38. Pattern immuable pour upgrades (supprime `ORIG_*`).
39. Extraction fonctions pures vers `lib/*.ts` (testabilité).
40. Meta-progression (monnaie de run + meta-shop entre runs).
41. 6-8 types d'ennemis + boss tous les 5 niveaux (F-20, IA-TYPE-1).
42. Mobile input + HUD responsive (mobile 14 → 60/100).
43. E2E Playwright.

---

## J. Méthodologie

- 22 agents lancés en parallèle via Agent tool (`run_in_background: true`), 3 sur worktree isolé (`isolation: "worktree"`) pour implémentation P1 sans conflit.
- Vérification contradictoire systématique : partir du principe que chaque bug est FAUX, tenter de réfuter avec le code courant.
- Méta-vérification des réfutations : vérifier que les réfutations vague 2 sont elles-mêmes correctes.
- Ancrage `fichier:ligne` pour chaque constatation.
- Build validation : `npx tsc --noEmit` + `npm run build` après chaque fusion.
- Conflit de fusion résolu manuellement avec justification (équivalence mathématique, choix de la version commentée).

---

*Document généré le 8 juillet 2026 par orchestration multi-agent Claude. Base : main `46c531b` (post-fusions P1).*
