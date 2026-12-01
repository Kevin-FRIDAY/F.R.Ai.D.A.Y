#!/usr/bin/env bash
# Installiert die Vision-Laufzeit und beide EfficientDet-Lite-Modelle lokal.
# Einmalige Internetverbindung erforderlich; danach kann die Kamera-Wache offline starten.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

VERSION="0.10.14"
PACKAGE="$(npm pack "@mediapipe/tasks-vision@${VERSION}" --pack-destination "$TMP" | tail -n 1)"
tar -xzf "$TMP/$PACKAGE" -C "$TMP"

DEST="$ROOT/dashboard/vendor/mediapipe"
MODELS="$ROOT/dashboard/vendor/models"
mkdir -p "$DEST" "$MODELS"

cp "$TMP/package/vision_bundle.mjs" "$DEST/vision_bundle.mjs"
rm -rf "$DEST/wasm"
cp -R "$TMP/package/wasm" "$DEST/wasm"
if [[ -f "$TMP/package/LICENSE" ]]; then cp "$TMP/package/LICENSE" "$DEST/LICENSE"; fi
if [[ -f "$TMP/package/NOTICE" ]]; then cp "$TMP/package/NOTICE" "$DEST/NOTICE"; fi

curl -fL --retry 3 "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite" -o "$MODELS/efficientdet_lite0.tflite"
curl -fL --retry 3 "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite" -o "$MODELS/efficientdet_lite2.tflite"

echo "Friday Vision lokal installiert:"
echo "  $DEST"
echo "  $MODELS"
echo "Die Dateien werden lokal vom Friday-Dashboard ausgeliefert; Kamerabilder werden nicht zum Modellanbieter gesendet."
