#!/usr/bin/env bash
# Smoke test de rendu : charge le jeu dans Chromium headless, avance 60 images mesurées (simulation, rendu,
# appels de dessin, triangles, géométries, textures), puis dispose() et vérifie qu'il ne reste rien.
# Option : --out <fichier.json> pour exporter les métriques.
# Variables d'environnement (seuils, optionnels) : MAX_SIM_MS, MAX_RENDER_MS (moyennes en ms par image).
set -uo pipefail
. "$(dirname "$0")/lib.sh"
cd "$ROOT"

OUT_JSON=""
while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT_JSON="${2:-}"; shift 2 ;;
    *) echo "Usage : tools/smoke.sh [--out metrics.json]" >&2; exit 2 ;;
  esac
done

LOG="$ROOT/.cache/check"; mkdir -p "$LOG"
SM_LOG="$LOG/smoke.log"
rm -f "$SM_LOG"

timeout 180 node tools/web/smoke.mjs >"$SM_LOG" 2>&1
code=$?
json=$(grep '^SMOKE-JSON ' "$SM_LOG" | tail -n 1 | sed 's/^SMOKE-JSON //')
ok=$(grep -c '^SMOKE-OK$' "$SM_LOG" || true)

if [ $code -ne 0 ] || [ "$ok" -eq 0 ] || [ -z "$json" ]; then
  echo "✘ smoke échec (code $code)"
  tail -n 25 "$SM_LOG"
  exit 1
fi

if [ -n "$OUT_JSON" ]; then
  mkdir -p "$(dirname "$OUT_JSON")"
  printf '%s\n' "$json" >"$OUT_JSON"
fi

# Vérifie les seuils éventuels, sans dépendance externe. Le déchet GPU après dispose() est déjà exigé nul
# par tools/web/smoke.mjs (SMOKE-KO sinon) ; on recontrôle ici par sécurité.
node -e '
const m = JSON.parse(process.argv[1]);
const maxSim = Number(process.env.MAX_SIM_MS || 0);
const maxRender = Number(process.env.MAX_RENDER_MS || 0);
const fail = [];
const left = m.left ?? {};
if (left.geometries > 0 || left.textures > 0) fail.push(`déchet après dispose() : ${left.geometries} géométrie(s), ${left.textures} texture(s)`);
if (maxSim > 0 && m.sim_ms_avg > maxSim) fail.push(`sim_ms_avg ${m.sim_ms_avg} > ${maxSim}`);
if (maxRender > 0 && m.render_ms_avg > maxRender) fail.push(`render_ms_avg ${m.render_ms_avg} > ${maxRender}`);
console.log(`✔ smoke (${m.frames} images · sim ${m.sim_ms_avg} ms moy / ${m.sim_ms_max} ms max · rendu ${m.render_ms_avg} ms moy · ${m.draw_calls} appels · ${m.triangles} triangles · déchet ${left.geometries ?? "?"}/${left.textures ?? "?"})`);
if (fail.length) { console.error("✘ Budget smoke dépassé : " + fail.join(", ")); process.exit(1); }
' "$json"
