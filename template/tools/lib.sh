# Fonctions communes aux scripts de tools/ (sourcé). Fonctionne dans le dépôt du jeu comme dans un worktree,
# et dans le gabarit lui-même (auquel cas .tooling et .bin sont ceux de la racine de l'usine, un niveau au-dessus).
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Dépendances partagées (three, typescript, eslint, @types/three…) : .tooling à la racine du dépôt, lié par le
# workspace prepare de l'usine (ln -sfn {usine}/.tooling {wt}/.tooling). Le gabarit validé sur place retombe sur
# la racine de l'usine.
TOOLING=""
for d in "$ROOT/.tooling" "$ROOT/../.tooling"; do
  [ -d "$d/node_modules/three" ] && { TOOLING="$(cd "$d" && pwd)"; break; }
done
[ -n "$TOOLING" ] || { echo ".tooling absent (three, typescript, eslint) : lance tools/setup.sh à la racine de l'usine" >&2; exit 3; }

TSC="$TOOLING/node_modules/typescript/bin/tsc"
ESLINT="$TOOLING/node_modules/eslint/bin/eslint.js"
[ -f "$TSC" ] || { echo "typescript absent de $TOOLING/node_modules" >&2; exit 3; }
[ -f "$ESLINT" ] || { echo "eslint absent de $TOOLING/node_modules" >&2; exit 3; }

# Navigateur : trouvé par tools/web/browser.mjs (CHROME_BIN, .bin/chrome du jeu ou de l'usine, cache Playwright,
# chrome système). Rien à vérifier ici : les scripts web échouent proprement s'il est absent.

# Chemins des fichiers de test unitaires (jeu = game/tests/unit/*.test.js), du plus récent au plus récent.
test_files() { find "$ROOT/game/tests" -name '*.test.js' | sort; }
