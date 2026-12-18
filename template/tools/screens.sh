#!/usr/bin/env bash
# Captures d'écran de scénarios joués dans Chromium headless (WebGL logiciel SwiftShader), HUD DOM compris.
# Usage : tools/screens.sh [--out DOSSIER] [--max-seconds=N] game/scenarios/a.json [b.json…]
# Les PNG vont dans DOSSIER (défaut .cache/shots), avec le journal console de chaque scénario.
# Code 0 si chaque scénario se termine sans échec (format des scénarios : game/src/debug/debug_hook.js).
set -uo pipefail
. "$(dirname "$0")/lib.sh"
cd "$ROOT"
[ $# -ge 1 ] || { echo "usage : tools/screens.sh [--out DOSSIER] [--max-seconds=N] scenario.json…"; exit 2; }
exec node tools/web/scenario.mjs "$@"
