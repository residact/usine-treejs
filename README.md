# three-factory — des agents qui conçoivent puis construisent un jeu

Une factory spécialisée **Three.js** : tu décris un jeu, elle le construit ticket par ticket avec un modèle local
(Qwen4-35B-A3B, vision), sur Three.js r187 et son outillage (Rapier, sculta, meshoptimizer, Material Maker,
Chromium headless + SwiftShader, WebAudio). Chaque jeu est **un dépôt git séparé** (par défaut `~/DEV/jeux/<nom>`),
créé et suivi depuis l'interface web de la factory.

## Socle partagé

Installer les dépôts **meta-factory** et **asset-factory** à côté de **three-factory**.
Le script de préparation installe les trois paquets. Les liens npm locaux propagent le socle,
les outils des agents et l’interface de meta-factory ainsi que l’atelier 3D de asset-factory.
Ce dépôt conserve les règles Three.js, son gabarit et les surcharges de prompts.
Voir [le guide des spécialisations](../meta-factory/docs/FACTORY.md).

Après une mise à jour commune, recharger l'interface et redémarrer les serveurs concernés pour le TypeScript.
Vérifier le lien avec `realpath factory/node_modules/meta-factory`. Les bases des projets restent à leur emplacement habituel.

L'atelier est actif par défaut. `FACTORY_ATELIER=0 tools/factory.sh` lance le serveur sans son ordonnanceur ni la délégation.
Réactiver le plugin pour reprendre les ateliers existants. Pour intégrer plusieurs factories dans un même processus,
passer un même `Network` et des adresses distinctes au constructeur de `Factory`. Le nœud
`<adresse>/atelier` expose les contrats `delegate` et `progress` de `factory/src/atelier-plugin.ts`.

## Démarrer
```bash
tools/setup.sh                       # une fois : three + types, Rapier, ESLint, TypeScript, chrome-headless-shell, gltfpack, référence d'API (aucun sudo)
/docker/compose/basalt/switch.sh     # le serveur du modèle (http://127.0.0.1:8003/v1), s'il ne tourne pas déjà
tools/factory.sh                       # la factory ; ouvrir http://127.0.0.1:4800 puis « Nouveau jeu »
```
Ctrl-C arrête proprement ; un relancement rouvre le dernier projet et reprend chaque run et chaque conversation.

## Comment un jeu se construit
1. **Nouveau jeu** : nom, description, et éventuellement des documents de référence (pitch, specs, images) qui
   pré-remplissent l'entretien. L'usine crée le dépôt depuis `template/`.
2. **Conception** : l'agent **concepteur** t'interroge par formulaires (pitch, gameplay, contrôles, caméra, monde, décor,
   personnages, direction artistique, interface, audio, technique, périmètre), te demande des **assets** (tu envoies un
   fichier, ou la factory le génère, ou on s'en passe), et écrit le document de conception (`docs/conception/`) et les jalons.
   Le code refuse de la soumettre tant qu'il manque une section, un jalon chiffré ou une réponse.
3. **Validation** : tu approuves (ou refuses avec une note).
4. **Architecture** : un ticket spécial pose les fondations (contrats, configuration chiffrée, premier rendu minimal,
   tests, `docs/architecture.md`, `docs/plan.md`, skills propres au jeu).
5. **Production** : le **superviseur** (pilote) découpe chaque jalon en petits tickets (1 à 4 fichiers) ; la factory les
   donne aux **ouvriers spécialisés** (contrat, code, intégration, shader, asset…), chacun dans son worktree, avec les
   skills de sa spécialité. **Le code valide** : périmètre des fichiers, `tools/check.sh` (modules chargés dans
   Chromium, types tsc, tests node --test, ESLint, noms obsolètes), captures d'écran ; puis des **relecteurs
   spécialisés** (périmètre, API Three.js, tests, visuel, performances).
   Tout vert → fusion. Fin de jalon → tu testes et valides.

## Où lire
| Pour | Lire |
|---|---|
| Utiliser la factory, l'interface, ce que fait l'humain | `docs/README.md` |
| Le manifeste d'un jeu (`usine.yaml`) | `docs/manifeste.md` |
| La pile Three.js imposée aux jeux | `docs/THREEJS.md` |
| Veille d'outils : candidats à intégrer dans la factory (agents qui jouent, graphisme, physique, perf, textures, monde, collision) | `docs/VEILLE-OUTILS.md` |
| L'API HTTP (serveur ↔ interface) | `factory/API.md` |
| Règles pour qui modifie la factory | `AGENTS.md` |
| Exemple : les documents de « Trois Planètes » (référence pour son entretien de conception) | `exemples/trois-planetes/` |

## Arborescence
```
factory/            la factory (TypeScript, pi-durable) : src/, prompts/ (agents, spécialités, relecteurs), skills/, web/, schema/, scripts/
template/           le gabarit copié dans chaque nouveau jeu : game/ (Three.js), tools/ (check, test, captures, assets), usine.yaml, AGENTS.md
tools/              setup.sh, usine.sh, versions.env, checksums.txt
docs/               documentation de la factory
exemples/           documents d'exemple (Trois Planètes)
vendor/ .bin/ .venv/ .cache/ .usine/   installés ou produits localement (ignorés par git) ; .usine/projets.json = registre des jeux
```
retravail la factory d'asset ajout moi un onglet personnel, le personel serras indépendant dans l'uisne  

ajout moi un pilot dans la factory les 3 chef d'atelier texture animation et model 3D dicute avec lutilisateur pour receuillir des informations et formalisé la demande a pilot qui lui créra le ticket et coordonera le travail comme le pilot de la factory 

il faut aussi ajouté des valider dans la factory qui capture regarde les images sous différent angle pour voir si ca a bien étét respecter 

les chef ne touche plus au model c'ets des ouvrié apres que les tache est été divisé par pilot et gréré dans des ticket 

je veux qu'il y est une amélioration sur les animation avec la posibilité de voir et lire le code des exemple dispo ici https://threejs.org/examples/ mais il faut créé un bibliotech local et quant un model est accepeté il rejoin la bibliotec