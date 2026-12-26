#!/usr/bin/env bash
set -euo pipefail

# Build the macOS on-device dictation helper. Must run on macOS with Xcode
# Command Line Tools (swiftc). The binary is bundled via electron-builder
# extraResources (resources/voice -> voice).

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "build-voice-macos.sh must run on macOS (swiftc / Speech framework required)." >&2
  exit 1
fi

if ! command -v swiftc >/dev/null 2>&1; then
  echo "swiftc was not found. Install Xcode Command Line Tools: xcode-select --install" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$ROOT/resources/voice/macos-dictation.swift"
OUTPUT="$ROOT/resources/voice/daycue-dictation-macos"

if [[ ! -f "$SOURCE" ]]; then
  echo "Missing source: $SOURCE" >&2
  exit 1
fi

swiftc -O -framework Speech -framework AVFoundation "$SOURCE" -o "$OUTPUT"
chmod +x "$OUTPUT"
echo "Built $OUTPUT"
