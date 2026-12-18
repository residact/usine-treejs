#!/usr/bin/env bash
# Installe tout ce que la factory et le jeu utilisent, sans sudo. Idempotent : relancer ne retélécharge rien.
#
#   .tooling/                  npm : three 0.187, @types/three 0.187, rapier3d-compat, eslint 10, typescript 5.9,
#                              globals, @types/node (lié par le workspace prepare dans les dépôts de jeux)
#   .bin/chrome                chrome-headless-shell (cache Playwright sinon Chrome for Testing via @puppeteer/browsers)
#   .bin/gltfpack              meshoptimizer (optimisation des .glb)
#   .bin/material_maker/       Material Maker (matériaux procéduraux → textures)
#   .cache/three-api/          référence de l'API three r187 indexée depuis @types/three (outil three_api de la factory)
#   factory/node_modules       la factory (pi-durable)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
source tools/versions.env

DL=.cache/dl
mkdir -p "$DL" .bin .cache
say() { printf '\033[1;36m▸ %s\033[0m\n' "$*" >&2; }
die() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- prérequis
for cmd in curl unzip tar git node npm; do command -v "$cmd" >/dev/null || die "commande manquante : $cmd"; done
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || die "Node 22 ou plus requis (nvm install 22)"

# ---------------------------------------------------------------- téléchargements vérifiés
fetch() { # url → chemin local ; vérifie tools/checksums.txt (créé au premier téléchargement)
  local url="$1" f="$DL/$(basename "$1")"
  [ -s "$f" ] || { say "téléchargement $(basename "$url")"; curl -fL --retry 3 -m 900 -o "$f.part" "$url"; mv "$f.part" "$f"; }
  local sum; sum=$(sha256sum "$f" | cut -d' ' -f1)
  local known; known=$(grep -F " $(basename "$f")" tools/checksums.txt 2>/dev/null | cut -d' ' -f1 || true)
  if [ -z "$known" ]; then echo "$sum $(basename "$f")" >> tools/checksums.txt
  elif [ "$known" != "$sum" ]; then die "empreinte SHA-256 inattendue pour $(basename "$f") (attendu $known)"; fi
  echo "$f"
}

# ---------------------------------------------------------------- .tooling (npm partagé)
# Idempotent : réinstallé seulement si package.json (ou package-lock.json) a changé depuis la dernière installation.
stamp=.tooling/.install.stamp
if [ ! -f "$stamp" ] || [ .tooling/package.json -nt "$stamp" ] || [ .tooling/package-lock.json -nt "$stamp" ]; then
  say "dépendances partagées (.tooling : three, typescript, eslint…)"
  mkdir -p .tooling
  [ -f .tooling/package.json ] || cp /dev/null .tooling/package.json
  ( cd .tooling && npm install --no-audit --no-fund --loglevel=error )
  touch "$stamp"
fi
for pkg in three typescript eslint; do
  [ -d ".tooling/node_modules/$pkg" ] || die "$pkg absent de .tooling/node_modules : installe-le (npm install dans .tooling)"
done
say ".tooling : $(node -p "require('./.tooling/node_modules/three/package.json').version") (three)"

# ---------------------------------------------------------------- chrome-headless-shell (.bin/chrome)
# Méthode retenue (vérifiée, sans sudo) :
#   1. cache Playwright (~/.cache/ms-playwright/chromium_headless_shell-*) s'il existe ;
#   2. sinon téléchargement de la version épinglée de Chrome for Testing via @puppeteer/browsers, dans .cache/browsers.
# tools/web/browser.mjs cherche aussi le cache Playwright et le chrome système ; .bin/chrome est le chemin déclaré
# par le toolpack (usine.yaml) et utilisé comme CHROME_BIN.
if [ ! -e .bin/chrome ]; then
  pw="$HOME/.cache/ms-playwright"
  if [ -d "$pw" ]; then
    for d in $(ls -1 "$pw" 2>/dev/null | grep '^chromium_headless_shell' | sort -r); do
      bin="$pw/$d/chrome-headless-shell-linux64/chrome-headless-shell"
      if [ -x "$bin" ]; then ln -sfn "$bin" .bin/chrome; say "chrome-headless-shell : cache Playwright ($d)"; break; fi
    done
  fi
fi
if [ ! -e .bin/chrome ]; then
  say "téléchargement chrome-headless-shell $CHROME_HEADLESS_SHELL_VERSION (@puppeteer/browsers)"
  npx -y @puppeteer/browsers install "chrome-headless-shell@$CHROME_HEADLESS_SHELL_VERSION" --path "$ROOT/.cache/browsers" >/dev/null \
    || die "téléchargement de chrome-headless-shell échoué"
  bin=$(find "$ROOT/.cache/browsers" -name chrome-headless-shell -type f 2>/dev/null | head -1)
  [ -n "$bin" ] || die "chrome-headless-shell introuvable dans .cache/browsers"
  ln -sfn "$bin" .bin/chrome
fi
[ -x "$(readlink -f .bin/chrome)" ] || die ".bin/chrome n'est pas exécutable"
say "chrome : $(.bin/chrome --version 2>/dev/null | head -1)"

# ---------------------------------------------------------------- outils CLI
if [ ! -x .bin/gltfpack ]; then f=$(fetch "$GLTFPACK_URL"); unzip -oq "$f" -d .bin && chmod +x .bin/gltfpack; fi
if [ ! -x .bin/material_maker/material_maker.x86_64 ]; then
  f=$(fetch "$MATERIAL_MAKER_URL"); rm -rf .bin/material_maker && mkdir -p .bin/material_maker
  tar xzf "$f" -C .bin/material_maker --strip-components=1
fi

# ---------------------------------------------------------------- référence de l'API three (outil three_api)
# L'index est construit par la factory depuis @types/three (même révision que three) : on s'assure seulement que le
# dossier existe ; l'index lui-même est (re)généré par la factory au démarrage si besoin.
mkdir -p .cache/three-api

# ---------------------------------------------------------------- usine
say "dépendances de la factory"
[ -f ../meta-factory/package.json ] || die "Dépôt voisin meta-factory introuvable"
( cd ../meta-factory && npm ci --no-audit --no-fund --loglevel=error )
[ -f ../asset-factory/package.json ] || die "Dépôt voisin asset-factory introuvable"
( cd ../asset-factory && npm ci --no-audit --no-fund --loglevel=error )
( cd factory && npm ci --no-audit --no-fund --loglevel=error 2>/dev/null || npm install --no-audit --no-fund --loglevel=error )

say "installation terminée. Lance la factory : tools/factory.sh (web UI http://127.0.0.1:4800), puis « Nouveau jeu »."
