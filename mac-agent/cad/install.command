#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
ARCH="$(uname -m)"
case "$ARCH" in
  arm64) PLATFORM="MacOSX-arm64" ;;
  x86_64) PLATFORM="MacOSX-x86_64" ;;
  *) echo "Nicht unterstützte Mac-Architektur: $ARCH"; exit 1 ;;
esac
BASE="$HOME/miniforge3"
if [ ! -x "$BASE/bin/conda" ]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  curl -L "https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-${PLATFORM}.sh" -o "$TMP/miniforge.sh"
  bash "$TMP/miniforge.sh" -b -p "$BASE"
fi
"$BASE/bin/conda" create -y -n friday-cad -c conda-forge python=3.12 cadquery calculix gmsh python-gmsh trimesh pymeshlab
echo
echo "Friday CAD-Kern ist installiert."
echo "Test:"
"$BASE/envs/friday-cad/bin/python" -c 'import cadquery as cq; print("CadQuery", cq.__version__)'
echo
echo "Starte danach Friday bzw. den Mac-Agenten neu."
