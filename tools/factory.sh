#!/usr/bin/env bash
# Lance la factory (le hub des jeux) : vérifie l'installation, puis démarre le serveur et la web UI.
# Usage : tools/factory.sh [--port=4800] [--paused] [--projet=<slug>] [--ajouter=<dossier d'un jeu existant>]
# Les jeux sont des dépôts séparés (par défaut ~/DEV/jeux-treejs/<slug>), créés depuis l'interface (« Nouveau jeu »).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -x .bin/chrome ] && [ -d factory/node_modules/meta-factory/node_modules ] && [ -d factory/node_modules/asset-factory/node_modules ] && [ -d .tooling/node_modules ] || { echo "Installation incomplète : lance d'abord tools/setup.sh"; exit 1; }
endpoint=$(grep -E '^\s*endpoint:' template/usine.yaml | head -1 | awk '{print $2}')
if ! curl -fsS -m 5 "$endpoint/models" >/dev/null 2>&1; then
  echo "⚠ Modèle injoignable sur $endpoint — la factory démarre quand même et attendra qu'il réponde."
fi
cd factory && exec node --import tsx src/main.ts "$@"
