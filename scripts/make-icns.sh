#!/usr/bin/env bash
set -euo pipefail

# Generate resources/icon.icns from resources/icon.png on macOS using sips + iconutil.
# Required before macOS packaging (electron-builder mac.icon points to icon.icns).

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "make-icns.sh must run on macOS (sips + iconutil required). On Windows, resources/icon.ico is already generated." >&2
  exit 1
fi

for tool in sips iconutil; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "$tool was not found; install Xcode Command Line Tools." >&2
    exit 1
  fi
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$ROOT/resources/icon.png"
ICONSET="$ROOT/resources/icon.iconset"
OUTPUT="$ROOT/resources/icon.icns"

if [[ ! -f "$SOURCE" ]]; then
  echo "Missing $SOURCE. Run: python scripts/generate-icons.py" >&2
  exit 1
fi

rm -rf "$ICONSET"
mkdir -p "$ICONSET"

make_icon() {
  local size="$1"
  local name="$2"
  sips -z "$size" "$size" "$SOURCE" --out "$ICONSET/$name" >/dev/null
}

make_icon 16 icon_16x16.png
make_icon 32 icon_16x16@2x.png
make_icon 32 icon_32x32.png
make_icon 64 icon_32x32@2x.png
make_icon 128 icon_128x128.png
make_icon 256 icon_128x128@2x.png
make_icon 256 icon_256x256.png
make_icon 512 icon_256x256@2x.png
make_icon 512 icon_512x512.png
make_icon 1024 icon_512x512@2x.png

iconutil -c icns "$ICONSET" -o "$OUTPUT"
rm -rf "$ICONSET"
echo "Built $OUTPUT"
