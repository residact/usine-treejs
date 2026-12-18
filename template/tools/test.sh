#!/usr/bin/env bash
# Lance les tests unitaires (node --test, module node:test) : tous, ou un seul fichier
# (tools/test.sh game/tests/unit/smoke.test.js ou tests/unit/smoke.test.js).
# Code 0 seulement si des tests ont tourné et passent tous.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
cd "$ROOT"

args=()
if [ $# -ge 1 ] && [ -n "${1:-}" ]; then
  f="$1"; f="${f#game/}"; f="${f#res://}"
  [ -f "game/$f" ] || { echo "Fichier de test introuvable : $1"; exit 2; }
  args=("game/$f")
else
  mapfile -t args < <(test_files)
  [ "${#args[@]}" -gt 0 ] || { echo "Aucun fichier de test : game/tests/unit/*.test.js"; exit 1; }
fi

out=$(timeout 300 node --test --test-reporter=tap "${args[@]}" 2>&1)
code=$?
echo "$out"
[ "$code" -eq 124 ] && { echo; echo "DÉLAI DÉPASSÉ (300 s) : boucle infinie ?"; exit 124; }

tests=$(grep -m1 '^# tests ' <<<"$out" | awk '{print $3}')
fails=$(grep -m1 '^# fail ' <<<"$out" | awk '{print $3}')
if [ -z "$tests" ] || [ "$tests" = "0" ]; then
  echo; echo "ÉCHEC : aucun test n'a tourné (fichier vide, ou mauvais suffixe .test.js)."
  exit 1
fi
if [ "${fails:-0}" != "0" ]; then
  echo; echo "ÉCHEC : $fails test(s) en échec (voir ci-dessus)."
  exit 1
fi
exit 0
