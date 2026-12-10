#!/usr/bin/env bash
# Сборка: service/main.js (Node, со встроенным SDK) и panel/main.js (IIFE для панели)
set -euo pipefail
cd "$(dirname "$0")"
ESB=${ESBUILD:-npx esbuild}
$ESB src/service.js --bundle --platform=node --target=node20 --format=cjs --outfile=service/main.js --log-level=warning
$ESB src/panel.js --bundle --format=iife --target=es2020 --outfile=panel/main.js --log-level=warning
echo "Готово"
