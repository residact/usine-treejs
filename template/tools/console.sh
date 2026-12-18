#!/usr/bin/env bash
# Diagnostic headless : lance le jeu dans Chromium (SwiftShader), renvoie la console (erreurs et avertissements),
# renderer.info et la valeur d'une expression JavaScript.
# Usage : tools/console.sh [--eval "expression"] [--seconds N] [--scenario game/scenarios/f.json]
#   --eval      expression évaluée dans la page après le chargement (défaut : résumé du renderer).
#   --seconds   durée d'observation après le chargement (défaut 3).
#   --scenario  joue ce scénario avant de diagnostiquer (le résultat window.__usine est affiché).
# Code 0 si le jeu s'est chargé ; les problèmes console sont affichés, pas fatals (outil de diagnostic).
set -uo pipefail
. "$(dirname "$0")/lib.sh"
cd "$ROOT"
exec node tools/web/console.mjs "$@"
