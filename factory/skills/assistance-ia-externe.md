---
titre: Assistance IA externe à l'usine (`usine-assist`)
description: Pour les agents IA externes (pi.dev, Gemini CLI, Claude Code, Codex, Cursor…) intervenant ponctuellement sur un dépôt de jeu : diagnostiquer via tools/assist.sh, décider soi-même ou déléguer aux ouvriers, clôturer proprement.
fichiers: ["tools/assist.sh", "tickets/**"]
mots: [assistance, externe, claim, bloqué, worktree, assist.sh]
---
# Assistance IA externe à l'usine (`usine-assist`)

Skill destiné aux agents IA externes (**pi.dev**, **Gemini CLI**, **Claude Code**, **Codex**, **Cursor**, **Antigravity**) intervenant ponctuellement sur un dépôt de jeu Three.js géré par l'usine.

## Commandes essentielles (`tools/assist.sh`)
- `tools/assist.sh status` → `GET /api/assist/context` : tickets bloqués, échecs récents, fichiers verrouillés, perfs.
- `tools/assist.sh ticket <ID>` → `GET /api/assist/tickets/<ID>` : détail complet, runs, dernier diff.
- `tools/assist.sh create --assign worker|self|draft ...` → `POST /api/assist/tickets` : crée un ticket délégué à un ouvrier ou pris en charge par l'IA dans un worktree dédié.
- `tools/assist.sh claim <ID> --agent <nom>` → `POST /api/assist/tickets/<ID>/claim` : reprend un ticket bloqué/existant.
- `tools/assist.sh complete <ID> --agent <nom> --summary "..."` → `POST /api/assist/tickets/<ID>/complete` : lance `check.sh` + `smoke.sh`, fusionne dans `main`, clôt le ticket et informe le pilote.
- `tools/assist.sh release <ID> --to worker` → `POST /api/assist/tickets/<ID>/release` : rend le ticket aux ouvriers de l'usine.

## Règle d'assignation selon la difficulté
- **Ouvrier (`worker`)** : correction simple et localisée (1–4 fichiers, contrat clair, test `node --test` évident).
- **Soi-même (`self` / `claim`)** : bug subtil/transversal, échecs répétés d'ouvriers (≥ 2 tentatives), fichier réservé (`src/core/`, `game/index.html`, `src/debug/debug_hook.js`), régression physique (Rapier)/shader/perf.

Voir [docs/ASSISTANCE-IA.md](../../docs/ASSISTANCE-IA.md) pour la documentation complète.
