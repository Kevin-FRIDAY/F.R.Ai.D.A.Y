#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

fail() { printf 'FEHLER: %s\n' "$*" >&2; exit 1; }
for tool in brew cmake node; do
  command -v "$tool" >/dev/null 2>&1 || fail "$tool fehlt. Bitte zuerst die offiziellen macOS-Entwicklertools installieren."
done
command -v clang++ >/dev/null 2>&1 || fail "clang++ fehlt. Installiere die Xcode Command Line Tools mit: xcode-select --install"

ARCH="$(uname -m)"
printf 'Friday Native CAD – macOS-Prüfung (%s)\n' "$ARCH"
printf 'Compiler: '; clang++ --version | head -n 1
printf 'CMake: '; cmake --version | head -n 1
printf 'Node: '; node --version

brew list --versions opencascade >/dev/null 2>&1 || fail "Open CASCADE fehlt. Einmalig ausführen: brew install opencascade"
brew list --versions nlohmann-json >/dev/null 2>&1 || fail "nlohmann-json fehlt. Einmalig ausführen: brew install nlohmann-json"
brew list --versions cmake >/dev/null 2>&1 || printf 'Hinweis: CMake stammt nicht aus Homebrew; vorhandene Version wird verwendet.\n'

OCCT_PREFIX="$(brew --prefix opencascade)"
JSON_PREFIX="$(brew --prefix nlohmann-json)"
CMAKE_PREFIX_PATH_VALUE="${OCCT_PREFIX};${JSON_PREFIX}"
if [[ -n "${CMAKE_PREFIX_PATH:-}" ]]; then CMAKE_PREFIX_PATH_VALUE="${CMAKE_PREFIX_PATH_VALUE};${CMAKE_PREFIX_PATH}"; fi

cmake -S "$ROOT" -B "$ROOT/build" -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH="$CMAKE_PREFIX_PATH_VALUE"
cmake --build "$ROOT/build" --parallel
ctest --test-dir "$ROOT/build" --output-on-failure

export FRIDAY_CAD_WORKER="$ROOT/build/friday_cad_worker"
node --test "$ROOT"/*.test.js

printf '\nERFOLG: Native OCCT-Build, STEP-Roundtrip-Smoke-Test und Worker-Integrationstests bestanden.\n'
printf 'Worker-Binary: %s\n' "$FRIDAY_CAD_WORKER"
