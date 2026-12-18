# 05 — Leçons du projet d'origine (à appliquer dès le départ)

Source : le jeu Three.js d'origine (88 tickets, 748 tests) et sa version Godot (reference). Format : décision ou
incident, cause, consigne.
Les leçons de physique, de gameplay et les réglages chiffrés restent TOUTES valables avec la pile Three.js.

---

## 1. Processus et outillage

| Incident | Cause | Consigne |
|---|---|---|
| Une vague entière bloquée | Boucle infinie synchrone dans un test | Chaque commande de test a un `timeout`. `tools/check.sh` est borné (délais par étape). Un test `node --test` qui boucle = ticket rejeté |
| Faux rejets de périmètre | Analyse des chemins trop stricte | Les chemins autorisés du ticket sont écrits un par ligne, en entier (`game/src/...`) |
| Un ouvrier a modifié une config | Fichier de config non réservé | Fichiers réservés : `03-architecture-threejs.md` § 6.1. `game/index.html`, `game/src/core/` et `tools/` en font partie |
| Fichiers temporaires oubliés → rejet | L'ouvrier ne nettoie pas | L'ouvrier supprime ses scripts, captures et scènes de debug avant de finir |
| Ticket lancé avec un identifiant court | Le lanceur cherche le nom exact | Toujours l'identifiant complet `T-NNNN` |
| Modèle par défaut introuvable | Nom supposé | Vérifié au J0 (fait) |
| Stubs qui ne passent pas le lint | Paramètres inutilisés en erreur | ESLint ignore les paramètres préfixés `_` (`no-unused-vars`, `02-stack-threejs.md` § 3.1) |
| Le serveur de dev de l'humain tué | Le script de capture prenait son port | Ne jamais tuer un processus qu'on n'a pas lancé. Les captures tournent sous Chromium headless (SwiftShader), sur un port dédié |

## 2. Contrats et revue

- **Pool de workers créé avec 0 worker par défaut** : les tests passaient toujours un nombre explicite.
  → Le ticket écrit **la valeur par défaut exacte**, et un test vérifie le comportement **par défaut**. Vaut pour tout paramètre optionnel.
- **ATH, libellés absents** : les helpers renvoyaient l'élément de valeur, seul celui-ci était ajouté. Train affiché à l'envers.
  Clé de cache sans la distance. → Pour une ligne de l'ATH (DOM), un test vérifie la **structure** : chaque ligne contient un
  libellé PUIS une valeur (test de structure en Node, sinon capture). Le train « SORTI » est vérifié posé.
- **Fronts montants lus après le vidage des entrées** : la touche G n'a jamais marché pendant des jalons.
  → L'ordre « fronts d'abord » est dans le contrat de `main.js` (`03-architecture-threejs.md` § 4.1). Test de régression.

## 3. Vol et physique

| Décision | Pourquoi | Consigne |
|---|---|---|
| **Newtonien avec assistance de vol** (choix de l'humain) | Sensation de pilotage | Vol final dès le J1 |
| Vitesse dans le vide 400 → 250 → 350 m/s | À 400 m/s : « hypervitesse », on quitte la planète en 10 s | Gravité et atterrissage AVANT l'océan et le ciel |
| Caméra : retard de rotation seulement, aucune dérive de position | Le ressort faisait dériver la caméra de dizaines de mètres à 150 m/s | Spec S2 § 10 à la lettre |
| Interpolation entre deux pas | Le décor tremblait à grande vitesse (60 Hz contre l'écran) | `FixedStepper` + alpha dès le J1 ; le rendu interpole position et orientation entre le pas précédent et le pas courant ; snap (pas d'interpolation) après chaque téléportation |
| **Garde au sol et suivi d'horizon** dans l'assistance | Décoller avec Z frottait le sol : vaisseau détruit en 2 s. Sur une planète de 2 km, voler droit éloigne du sol | Dans le ticket d'assistance du J2 |
| Décollage : poussée avant réduite sous la hauteur de sécurité | Le vaisseau doit d'abord se soulever | Idem |
| Limiteur de descente avec l'assistance | Impossible de s'écraser verticalement avec l'assistance | Idem |
| **Freinage intelligent** : décélération opposée à la vitesse réelle, jusqu'à 0 | Freiner selon le nez faisait reculer après un virage | Directement dans le vol final |
| Propulseurs orientés selon la force réelle ; retourné, freinage ×1,8 | Cohérence visuelle | Les nacelles reçoivent `PodDemand` (sim), jamais les touches |
| Deux physiques : air 80 m/s sans turbo ; vide 350 m/s, turbo ×4 | Demande de l'humain | Vitesse max selon la densité ; frottement de l'air avec ou sans assistance |
| Gravité sommée, ×3 hors atmosphère | Effet de fronde sensible | Test de fronde : déviation > 20° |
| Atmosphère épaissie (air 600 m, coque 1600 m), coefficients ×0,5 | Une atmosphère de 300 m se traverse en 0,3 s | Garder la même opacité si on change l'épaisseur |
| **Rentrée** : charge selon l'excès de vitesse, la pente, la profondeur | Il fallait des choix et des alertes | Régler par **simulation hors jeu** (grille vitesse × angle) avant le jeu |
| Plasma seulement quand l'air freine | Une onde sphérique visible à l'arrêt ne collait pas | Toujours borner un effet par l'état **instantané** |
| Crash au-delà de 10 m/s au sol, ou dans l'eau en vitesse radiale | Demande de l'humain | — |
| Le contact sol/eau est décidé par la sim | Le maillage des chunks approche le relief à ~0,5 m près | `LandingSim` + relief pur = autorité ; collisions maison (sphères) pour les bâtiments et les astéroïdes |

## 4. Rendu

- **Repère des modèles** : écrire les modèles directement dans le repère du jeu (repère glTF : nez vers **+Z** ;
  sculta : nez = −Y sculta, haut = +Z sculta — `02-stack-threejs.md` § 5).
  Tourner les modèles au chargement provoquait une erreur à chaque modèle.
- **Réglage du relief** : premier rendu à 33 % de neige et plaines à 14°. Après réglage : fonds 38 %, herbe 32 %, roche 13 %,
  neige 9 %, sable 8 %, pente médiane des plaines ≈ 7°. → Mesurer par **statistiques sur 20 000 points** dans un test.
  (Le bruit est un simplex maison seedé, `src/sim/noise.js`, port de l'algorithme `simplex-noise` de l'original
  (D-21) ; vérifier les stats jusqu'à ces chiffres, re-régler `Cfg.Terrain` seulement si le test s'écarte.)
- **Terrain aplani autour des bases DANS la fonction de relief**, avec un relief brut séparé (casse la dépendance site ↔ relief).
  Les chunks échantillonnent le relief aplani (même fonction) : concordance structurelle.
- **L'atmosphère n'avait pas de profondeur** : ennemis lointains trop voilés. Three donne la profondeur de scène
  (`DepthTexture` d'une cible de rendu) : l'atmosphère et la perspective aérienne (jamais faite) peuvent l'utiliser (J3).
- Intensité du soleil pour la diffusion 22 → 13 (ACES saturait le ciel en blanc). Ambiance 0,06 → 0,15.
- Couverture nuageuse allégée (Terra 0,38).
- Lasers : largeur et longueur minimales proportionnelles à la distance à la caméra (visibles de loin).
- Le ciel lointain est derrière tout : dôme `BackSide` (renderOrder −100), dessiné derrière la géante et les nuages.
- « Rubans de terrain dans le ciel » : artefact de téléportation (vaisseau resté posé). → `teleport` remet le vaisseau EN VOL.
- Après une téléportation, les chunks autour du nouveau point ne sont pas encore maillés (budget par image) :
  attendre `terrain_ready` avant une capture.

## 5. Combat et IA

- **Interception dans le repère du tireur** (le projectile hérite de sa vitesse). Sinon un chasseur à 150 m/s ratait 95 % de ses
  tirs. Test de régression obligatoire.
- **Passes de mitraillage au lieu d'orbites** : l'orbite gardait le nez à 45° de la cible, jamais dans le cône de tir.
  (La passe de mitraillage est une machine à états maison : « approche → alignement → tir → dégagement », `src/ai/fighter_states.js`.)
- **Approche des récolteurs** : point à 30 m (au-dessus de la garde au sol de 25 m) et freinage proportionnel. Sinon ils tournent.
- **Raiders** : visent les structures, tourelles d'abord ; engagent le joueur seulement sous 350 m. Pas de « joueur perdu →
  retour » pendant un raid.
- **Missiles** à 480 m/s (à 280 m/s ils ne rattrapaient pas les chasseurs à 350 m/s). Tir possible sans verrou.
- Chasseurs à 350 m/s dans le vide (le joueur les semait à 220).
- Équilibrage de l'économie ennemie par le **rythme de minage** (4 s par unité), pas par les seuils de menace (figés par les tests).
- Les décisions chiffrées restent dans `src/sim/*_ai_sim.js` (testées). Les machines à états (`src/ai/`) ne font qu'enchaîner.

## 6. Économie, base, interface

- **Minage en vol stationnaire** (≤ 50 m, ≤ 8 m/s) : le joueur n'arrivait pas à se poser à < 20 m d'un gisement.
  → Toujours une tolérance pour les actions de précision.
- **Aspiration automatique du butin** à 400 m : ramasser à la main était fastidieux.
- **Gisements** : 30 → 60 fer, 15 → 32 cristal, 6 → 14 plasma.
- **Le dôme ne protège que si son générateur est debout** (structure qu'on peut viser).
- **Le menu de base passe au-dessus de l'ATH** ; les messages sont masqués tant qu'il est ouvert.
- **Pause** : Échap, ou perte du focus (ex perte du pointer lock).
- **ATH** : panneaux à plat (l'humain a refusé l'inclinaison 3D) ; découpé en format, thème, composant (< 300 lignes).
- **Couleurs** : lasers du joueur rouges, lasers ennemis verts.

## 7. Méta-leçons

1. **L'humain teste tôt et souvent** : caméra, freinage, minage, rentrée ont été corrigés après un test de 5 minutes.
2. **Une phrase de l'humain vaut une spec** : la reformuler en critères chiffrés avant d'écrire les tickets.
3. **Simuler hors jeu** (script `node --test` ou script jetable `node <script.mjs>` sur la sim pure) avant d'ouvrir le jeu.
4. **Les captures sous Chromium headless sont lentes** (SwiftShader) : elles vérifient l'apparence et les messages, jamais les FPS.
   Pour une durée : lire l'état par une commande de debug.
5. **Garder les fichiers petits dès le début** évite les découpages de dernière minute.
6. **Doute sur une API three = outil `three_api`.** Les mémoires des versions précédentes de three sont piégeuses :
   liste des noms obsolètes dans `02-stack-threejs.md` § 4.
7. **Un seuil de durée écrit pour JavaScript** (ex. « 100 000 appels en 400 ms ») s'applique TEL QUEL ici (c'est du
   JavaScript — DECISIONS D-22) ; la valeur mesurée est notée dans `DECISIONS.md` au premier passage.
