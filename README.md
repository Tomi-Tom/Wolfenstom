<div align="center">

# ⚙️ WOLFENSTOM 3D ⚙️

### *~ A Steampunk Descent ~*

<br>

![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-990000?style=for-the-badge&logo=webgl&logoColor=white)

<br>

> **Un FPS rétro-steampunk dans ton navigateur.**
> Plonge dans les profondeurs d'une forteresse mécanique, élimine des hordes d'automates
> et survis à 30 niveaux de chaos cuivré — le tout propulsé par Three.js et du pur TypeScript.

<br>

---

<img src="https://img.shields.io/badge/STATUS-EN%20D%C3%89VELOPPEMENT-e8b84b?style=flat-square&labelColor=1e1610" />
<img src="https://img.shields.io/badge/VERSION-1.0.0-c8922a?style=flat-square&labelColor=1e1610" />
<img src="https://img.shields.io/badge/LICENCE-PERSO-9b5e2a?style=flat-square&labelColor=1e1610" />

---

</div>

<br>

## 📸 Captures d'écran

<div align="center">

> *Les captures d'écran seront ajoutées prochainement.*
>
> `[ Écran titre ]` &nbsp;&nbsp; `[ Gameplay ]` &nbsp;&nbsp; `[ Combat ]` &nbsp;&nbsp; `[ Écran d'upgrade ]`

</div>

<br>

## 🎮 Fonctionnalités

### 🗡️ Combat intense
- **3 armes uniques** — Aether Pistol, Steam Repeater & Void Cannon (hitscan + projectiles)
- **3 types d'ennemis** — Clockwork Grunt, Steam Hussar & Aether Sniper, chacun avec son cône de vision et sa portée d'acquisition
- **Détection orientée** — les automates ne voient que devant eux, mais le bruit des tirs et les cris d'alerte propagent l'alarme
- **Système de combo** avec score multiplicateur pour les chaînes de kills
- **Headshots** avec zone de précision améliorable
- **Indicateurs directionnels** de dégâts et hit markers

### 🏰 30 niveaux à traverser
- **Niveau 1 crafté à la main** pour l'apprentissage, puis **génération procédurale** progressive
- **6 biomes distincts** : Foundry, Laboratory, Catacombs, Void, Inferno & Abyss
- **Système multi-étages** avec escaliers montants et descendants
- **Portes normales & verrouillées** nécessitant des clés
- **Arènes verrouillées** avec système de vagues d'ennemis
- **Graine de partie** — un code de six caractères rejoue le même plan de descente, saisissable au menu et rappelé à la fin de la partie (le décor, lui, reste tiré au hasard)

### ⚡ Système de progression roguelite
- **10 améliorations** entre les niveaux : Brass Rounds, Iron Plating, Steam Pistons, Aether Siphon, Deep Magazines, Gear Overclock, Pressure Tank, Flash Step, Precision Gears, Chain Reaction
- **Swap d'armes** avec comparaison côte à côte
- **Statistiques de run** : précision, taux de headshot, meilleur combo, secrets trouvés

### 🎨 Ambiance steampunk immersive
- **Rendu 3D complet** via Three.js avec éclairage dynamique, brouillard par biome et particules
- **Textures procédurales** (pas un seul fichier image !)
- **Audio synthétisé** en temps réel via Web Audio API — aucun fichier son externe
- **Décors contextuels** par biome : tuyaux, engrenages, cristaux, crânes, jauges, câbles...
- **Effets visuels** : vignette, flash de dégâts, screen shake, muzzle flash, impact decals

### 🗺️ HUD complet
- **Minimap circulaire** avec légende couleur (joueur, ennemis, sortie, escaliers)
- **Barres de vie & stamina** stylisées
- **Compteur de munitions**, indicateur d'arme, système de clés
- **Cooldown de dash** visuel
- **Fil de kills** en temps réel

<br>

## 🛠️ Stack technique

| Composant | Technologie |
|-----------|------------|
| **Moteur 3D** | [Three.js](https://threejs.org/) `v0.183` |
| **Langage** | TypeScript `v5.9` |
| **Bundler** | [Vite](https://vitejs.dev/) `v8.0` |
| **Audio** | Web Audio API (synthèse procédurale) |
| **Rendu** | WebGL via Three.js |
| **Assets** | 100% procédural — zéro fichier externe |

<br>

## 🚀 Installation & Lancement

### Prérequis

- [Node.js](https://nodejs.org/) (v18+)
- npm

### Démarrage rapide

```bash
# 1. Cloner le dépôt
git clone https://github.com/Tomi-Tom/Wolfenstom3D.git
cd Wolfenstom3D

# 2. Installer les dépendances
npm install

# 3. Lancer en mode développement
npm run dev
```

Le jeu sera accessible sur `http://localhost:5173` (port par défaut de Vite).

### Build de production

```bash
# Compiler le projet
npm run build

# Prévisualiser le build
npm run preview
```

Les fichiers compilés seront dans le dossier `dist/`.

<br>

## 🎮 Contrôles

| Touche | Action |
|--------|--------|
| `W A S D` | Se déplacer |
| `Souris` | Regarder autour |
| `Clic gauche` | Tirer |
| `1 / 2 / 3` | Changer d'arme |
| `E` | Interagir (portes) |
| `Shift` | Sprinter |
| `Espace` | Dash (esquive) |
| `Échap` | Pause |

<br>

## 📁 Structure du projet

```
Wolfenstom3D/
├── index.html              # Markup de l'interface (HUD, menus, écrans)
├── src/
│   ├── main.ts             # Amorçage (~40 lignes)
│   ├── mapgen.ts           # Générateur procédural — module pur, testable
│   ├── style.css           # Thème steampunk cuivré
│   ├── config/             # Données pures : constantes, armes, ennemis,
│   │                         biomes, niveaux dessinés à la main
│   ├── core/               # État, types, rendu, DOM, stockage, préférences
│   ├── engine/             # Textures procédurales, synthèse audio
│   ├── world/              # Construction de niveau, collision, décor, menu
│   ├── gameplay/           # Joueur, ennemis, objets, barils, portes, arènes
│   ├── weapons/            # Modèles d'armes, vue subjective, tir
│   ├── fx/                 # Particules, secousses, dégâts flottants, impacts
│   ├── ui/                 # HUD, minicarte, journal de kills, bilans
│   └── game/               # Boucle, états, entrées, boutons
├── scripts/                # Outillage de vérification (en-têtes, génération,
│                           lots de décor, perception)
├── docs/
│   ├── ARCHITECTURE.md     # Organisation du code et points d'extension
│   └── superpowers/        # Notes de conception et spécifications
├── package.json
├── tsconfig.json
└── vite.config.js
```

<br>

## 🧬 Architecture du code

Le jeu est découpé en modules dont le graphe de dépendances est **sans cycle**,
du plus stable au plus volatil :

```
config → core → engine → world/collision → fx → gameplay → weapons
       → world → ui → game → main
```

Chaque point d'extension est **piloté par les données** : ajouter une arme, un
ennemi, un biome, un objet, un son ou un décor revient à ajouter une entrée
dans une table, sans toucher à la logique.

👉 **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** détaille l'organisation,
la règle de gestion de l'état partagé et la marche à suivre pour chaque ajout.

Le **générateur de cartes** (`mapgen.ts`) ne dépend ni du DOM ni de Three.js :
il s'exécute hors navigateur (`npx vite-node`), ce qui le rend directement
testable.

<br>

## 🔍 Vérifications

```bash
npm run typecheck       # Vérification des types (mode strict)
npm run check:headers   # En-tête de chaque source
npm run check:mapgen    # Génération de niveaux, graine de partie, hors navigateur
npm run check:batches   # Équivalence géométrique et conservation des lots
npm run check:vision    # Cône, portées, invariants de bestiaire
npm run check:tint      # Teintes de biome, plancher de luminosité
npm run check:enemies   # Silhouette instanciée, orientation, hauteur de tête
npm run check:path      # Recherche de chemin : validité, angles, budget
npm run check:rng       # Graine d'habillage : reproductibilité et relâchement
npm run check:balance   # Courbe de puissance : plafond de cumul, dégâts par palier
npm run check:pace      # Durée estimée d'une descente complète, par simulation
npm run check           # Toute la chaîne, puis le build
```

Quatre vérifications ouvrent un vrai navigateur (Playwright) et montent leur
propre serveur de développement. Elles restent **hors de `npm run check`** :
elles ont besoin d'un Chromium installé, et la chaîne doit rester lançable là
où il n'y en a pas.

```bash
npm run check:lighting      # Luminance de l'image : l'arme est éclairée, le cadre reste sombre
npm run check:mobile-title  # Le titre de l'écran-titre ne déborde à aucune des trois tailles
npm run check:mobile        # Cibles tactiles < 44 px et débordement, six écrans joués, trois tailles
npm run check:full-run      # Un automate joue les 30 étages jusqu'à l'écran de victoire
```

<br>

## ✍️ Auteur

<div align="center">

Créé avec 🔧 et beaucoup de cuivre par

### **Tomi-Tom**

[![GitHub](https://img.shields.io/badge/GitHub-Tomi--Tom-1e1610?style=for-the-badge&logo=github&logoColor=e8b84b)](https://github.com/Tomi-Tom)

</div>

<br>

## 📜 Licence

Ce projet est un projet personnel. Tous droits réservés.

---

<div align="center">

*« Dans les entrailles de la machine, seul l'acier survit. »*

**⚙️ WOLFENSTOM 3D ⚙️**

</div>
