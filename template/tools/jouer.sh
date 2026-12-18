#!/usr/bin/env bash
# Pour l'humain : sert le jeu en HTTP local et affiche l'URL à ouvrir (Ctrl-C pour arrêter).
# Usage : tools/jouer.sh [port]   — défaut 8080. Les agents utilisent tools/screens.sh / tools/console.sh.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PORT="${1:-8080}"
echo "Jeu servi sur http://127.0.0.1:$PORT  (Ctrl-C pour arrêter)"
exec node tools/web/serve.mjs --port="$PORT"
