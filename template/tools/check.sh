#!/usr/bin/env bash
# Vérification complète du jeu : la même pour l'ouvrier (outil run_check) et pour l'usine (contrôle « check »).
# Étapes : types (tsc --checkJs) → tests (node --test) → ESLint → noms obsolètes (THREEJS.md §2)
#          → chargement de tous les modules dans Chromium headless (avertissements console = erreurs).
# Sortie courte : une ligne par étape, et seulement les erreurs utiles. Code 0 si tout passe.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
cd "$ROOT"
LOG="$ROOT/.cache/check"; mkdir -p "$LOG"
rm -f "$LOG"/*.log
FAIL=0
step() { printf '%s %-28s %s\n' "$1" "$2" "$3"; }
now() { date +%s; }

# 1. Types : tsc --noEmit avec checkJs sur game/src et game/tests (tsconfig du jeu ; les API inventées ou
#    supprimées de three r187 sont attrapées par @types/three de la même révision).
t=$(now)
if out=$(timeout 300 node "$TSC" -p game/tsconfig.json 2>&1); then
  step "✔" "types (tsc)" "($(( $(now) - t )) s)"
else
  code=$?
  if [ $code -eq 124 ]; then step "✘" "types (tsc)" "délai dépassé (300 s)"
  else step "✘" "types (tsc)" "($(( $(now) - t )) s)"; echo "$out" | head -40; fi
  FAIL=1
fi

# 2. Tests unitaires (node --test, simulation pure — sautés si les types sont cassés : mêmes erreurs).
if [ $FAIL -eq 0 ]; then
  t=$(now)
  if out=$(timeout 300 tools/test.sh 2>&1); then
    totals=$(grep -E '^# (tests|pass|fail) ' <<<"$out" | awk '{printf "%s %s ", $2, $3}')
    step "✔" "tests (node --test)" "$totals($(( $(now) - t )) s)"
  else
    step "✘" "tests (node --test)" "($(( $(now) - t )) s)"
    grep -E '^not ok|✖|ERR_|Error|expected|actual' <<<"$out" | head -40
    FAIL=1
  fi
else
  step "-" "tests (node --test)" "sautés (types en erreur)"
fi

# 3. ESLint (style et taille : 120 colonnes, 300 lignes par fichier, eqeqeq, prefer-const…).
t=$(now)
if out=$(timeout 180 bash -c "cd '$ROOT/game' && node '$ESLINT' src tests" 2>&1); then
  step "✔" "eslint" "($(( $(now) - t )) s)"
else
  code=$?
  if [ $code -eq 124 ]; then step "✘" "eslint" "délai dépassé (180 s)"
  else step "✘" "eslint" "$(grep -cE '^\s+[0-9]+:[0-9]+\s+error' <<<"$out") erreur(s)"; echo "$out" | head -40; fi
  FAIL=1
fi

# 4. Noms obsolètes ou supprimés de three (la mémoire des versions précédentes) : interdits par THREEJS.md §2.
#    (BufferGeometry et consorts ne matchent pas : \bGeometry\b exige une frontière de mot avant le G.)
GONE='\b(Face3|sRGBEncoding|outputEncoding|WebGLMultipleRenderTargets|mergeBufferGeometries|useLegacyLights)\b|\bTHREE\.Math\b|\bClock\b|examples/jsm/|\bGeometry\b|texture\.encoding|\.encoding\s*='
if hits=$(grep -rnE "$GONE" game/src game/tests --include='*.js' 2>/dev/null); then
  step "✘" "noms obsolètes" "(utilise three_api pour l'équivalent current)"
  echo "$hits" | head -20
  FAIL=1
else
  step "✔" "noms obsolètes" ""
fi

# 5. Chargement de TOUS les modules du jeu dans Chromium headless (WebGL logiciel SwiftShader) :
#    toute erreur ou avertissement console pendant l'import fait échouer (équivalent de l'import Godot).
t=$(now)
if out=$(timeout 240 node tools/web/check_modules.mjs 2>&1); then
  n=$(find game/src -name '*.js' | wc -l)
  step "✔" "modules (chromium)" "$n fichiers ($(( $(now) - t )) s)"
else
  code=$?
  if [ $code -eq 124 ]; then step "✘" "modules (chromium)" "délai dépassé (240 s)"
  else step "✘" "modules (chromium)" "($(( $(now) - t )) s)"; echo "$out" | head -40; fi
  FAIL=1
fi

echo
if [ $FAIL -eq 0 ]; then echo "CHECK OK"; else echo "CHECK ÉCHEC — journaux complets : .cache/check/*.log"; fi
exit $FAIL
