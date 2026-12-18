# Dossier du jeu « Trois Planètes » — version Three.js

Ce dossier décrit le jeu à construire et la façon de le construire avec la pile Three.js de l'usine Tree.js
(three r187, navigateur, JavaScript ES2023 + JSDoc). Il ne contient pas de code de production : la vision, la
stack, l'architecture, le plan, les leçons, la vérification, les correspondances, les décisions — et les contrats
du jalon 1 (`game-contrats-j1/`).

Le jeu existe aussi en version Godot 4.8, dans son propre dépôt (reference, **lecture seule**) : ses documents
(`docs/reference/`) et son code (`game/`) sont la référence de comportement. Les documents Godot de ce dossier
(`02-stack-godot.md`, `03-architecture-godot.md`, contrats en `.gd`) ont été supprimés : la stack Three.js les
remplace. Le fonctionnement de l'usine (format des tickets, rôles, prompts, lanceur, webui) est dans la doc de
l'usine (`docs/README.md` et `docs/THREEJS.md` du dépôt de l'usine Tree.js). Ce dossier-ci ne le redécrit pas.

---

## 1. Contenu

| Fichier | Contenu | Lecteur |
|---|---|---|
| `README.md` | Ce fichier : index, ordre de lecture, principes | Tous |
| `01-vision.md` | Le jeu final : monde, boucle, vol, économie, ennemis, combat, interface | Pilote, humain |
| `02-stack-threejs.md` | Versions, fichiers du projet, règles de code JS, API three interdites | Pilote, ouvriers, relecteurs |
| `03-architecture-threejs.md` | Couches, scène, flux d'une frame, bus d'événements, contrats, carte des modules | Pilote, relecteurs |
| `04-plan-jalons.md` | Jalons J0 → J14, tickets, critères de sortie, test humain | Pilote, humain |
| `05-lecons.md` | Décisions et pièges du projet d'origine, encore valables | Pilote, relecteurs |
| `06-verification.md` | `node --test`, `tools/check.sh`, scénarios du crochet de debug, captures, test humain, budget perf | Pilote, relecteurs |
| `07-correspondances.md` | Tables : spec d'origine (Three.js) → conventions du jeu ; et Godot → Three.js pour lire la référence | Pilote, ouvriers (extraits) |
| `DECISIONS.md` | Journal daté des décisions | Pilote, humain |
| `specs/S1-monde-rendu.md` | Relief, planètes, océan, atmosphère, nuages, ciel, géante, astéroïdes | Pilote |
| `specs/S2-vol-physique.md` | Entrées, vol, gravité, atterrissage, assistance, rentrée, caméra, vaisseau | Pilote |
| `specs/S3-combat-ennemis.md` | Combat, missiles, IA, menace, raids, tourelles, effets | Pilote |
| `specs/S4-economie-base-ui.md` | Minage, économie, base, défenses, ATH, menus, audio, sauvegarde | Pilote |
| `specs/S5-assets-3d.md` | Pipeline sculta et fiches des 26 modèles | Pilote, ouvriers « asset » |
| `game-contrats-j1/` | Contrats du J1 (J1-01) : `cfg.js`, `ids.js`, `events.js`, types, stubs, scénarios, tests — posés tels quels dans `game/` | Architecte, pilote |

Les specs S1 à S5 sont celles du jeu d'origine (Three.js, navigateur) : leur texte s'applique TEL QUEL à ce jeu.
Chaque spec commence par un encadré « Lecture pour l'usine Tree.js ». Lis-le en premier.

---

## 2. Ordre de lecture

### 2.1 Pilote (découpe et relit)

1. La doc de l'usine (`docs/README.md`) : ton rôle, le format des tickets.
2. `01-vision.md`.
3. `02-stack-threejs.md` en entier. Les règles de code y sont non négociables.
4. `03-architecture-threejs.md` en entier.
5. `05-lecons.md`.
6. `07-correspondances.md`.
7. `04-plan-jalons.md` : seulement le jalon en cours.
8. La spec `specs/S*.md` citée par le ticket en cours. Seulement les sections utiles.
9. `06-verification.md` avant chaque fin de jalon.
10. `DECISIONS.md` au début de chaque session.

### 2.2 Ouvrier (code un ticket)

L'ouvrier ne lit PAS ce dossier en entier.
Il lit son ticket, les fichiers de contrat cités, et les extraits joints par le pilote.
Le pilote recopie dans le ticket les valeurs, formules et critères utiles. Il ne renvoie pas à « voir la spec ».

### 2.3 Relecteur spécialisé

Il lit : son prompt (doc de l'usine), le ticket, le diff, `02-stack-threejs.md` § 3 et § 4, `05-lecons.md`.

### 2.4 Humain

`01-vision.md`, `04-plan-jalons.md`, `06-verification.md` § 5 (test humain), `DECISIONS.md`.

---

## 3. Principes (non négociables)

1. **Les contrats d'abord.** Un ticket de type `contrat` écrit les signatures, les stubs
   (`console.error("non implémenté : ticket J1-NN")` puis une valeur neutre) et les clés `Cfg`.
   Les tickets d'implémentation viennent après. Ils ne changent jamais une signature.
   Les contrats du J1 sont écrits : `game-contrats-j1/` (son README donne la table de transposition).
2. **Une seule source pour les nombres** : `game/src/core/cfg.js` (objets gelés, déjà écrit :
   `Cfg.Ship.MAX_SPEED_SPACE`). Aucun nombre magique ailleurs.
3. **Simulation pure séparée de la scène.** Tout `game/src/sim/` est pur : aucune DOM, aucun renderer, aucune
   scène (seules les classes mathématiques de three). Tout se teste avec `node --test`, sans navigateur.
4. **Tickets petits, chiffrés, autonomes.** 1 à 3 fichiers. Exemples numériques. Liste des tests attendus.
   Un modèle d'environ 3 milliards de paramètres actifs réussit un ticket clair. Il échoue sur un ticket flou.
5. **Tickets indépendants en parallèle.** Deux tickets qui touchent le même fichier ne tournent jamais en même temps.
6. **Les fichiers d'intégration restent petits.** `game/src/main.js` ≤ 300 lignes. Au-delà : un nouveau module
   d'intégration.
7. **Vérification à chaque ticket** (`tools/check.sh`), **captures** à chaque changement visible
   (`tools/screens.sh`), **test humain** à chaque fin de jalon.
8. **La scène et les shaders s'écrivent en code.** La scène three est assemblée en JS (modules d'intégration) ;
   le GLSL vit en gabarits de chaîne (`src/**/shaders/*.js`). Pas de fichier de scène, pas d'import `?raw`.
9. **On ne touche jamais `.tooling/`, `.bin/`, `vendor/`** (code tiers) ni les fichiers réservés
   (`03-architecture-threejs.md` § 6.1).
10. **En cas de doute sur une API Three.js : outil `three_api`.** Jamais d'API devinée.

---

## 4. Ce qui reste ouvert (repris du projet d'origine)

| Sujet | État | Où c'est traité |
|---|---|---|
| Cargo de convoi dédié, nouveaux ennemis | Pas faits. L'humain fournira des images | J14, S5 § 5 |
| Performance sur vrai GPU | Jamais mesurée | J13, `06-verification.md` § 6 |
| Équilibrage de la menace | À valider sur une partie complète | J10 |
| Atmosphère sans profondeur (ennemis lointains trop voilés) | Corrigeable : three donne la profondeur de scène (`DepthTexture` d'une cible de rendu) | J3 |
| Perspective aérienne terrain et océan | Jamais faite | J3 (ticket neuf) |
| Délai alerte → destruction en rentrée | Réglé par simulation, jamais ressenti | J3, J13 |

### 4.1 Anomalies du code d'origine (décision à prendre par le pilote, puis DECISIONS.md)

| Spec | Anomalie | Décision proposée |
|---|---|---|
| S4 | Astéroïdes : le chrono de minage est MULTIPLIÉ par le facteur de foreuse (la foreuse ralentit) | Diviser |
| S4 | Les tests de minage codent 10 / 5 / 2 gisements ; Cfg donne 60 / 32 / 14 | Lire `Cfg` dans les tests |
| S4 | Sauvegarde : niveaux non bornés par le haut | Borner : `Math.min(niveau, max)` |
| S4 | Minicarte : un convoi est dessiné comme un récolteur | Icône de convoi |
| S2 | Tremblements de caméra non annulés pendant le gel à la mort | Décalage remis à zéro à chaque frame |
| S2 | Clés inutilisées : `camera.stiffness`, `camera.deathFreezeTime`, `wingPods.flipAngle`, `flipTime`, `brakeThreshold` | Ne pas les créer dans `Cfg` (déjà vérifié : absentes de `game-contrats-j1/src/core/cfg.js`) |
| S3 | État de fuite des chasseurs sans sortie | Ajouter « réparé → patrouille » |
| S3 | Escortes qui chassent le joueur dès 1500 m | Restreindre à 800 m (zone de menace, `Cfg.Enemy.Fighter.ESCORT_THREAT_RADIUS`) |
| S3 | Code mort (`missile:locked` jamais émis, point d'approche des raids) | Ne pas le recréer |
