#!/bin/zsh
set -euo pipefail

script_dir=${0:A:h}
module_cache=${TMPDIR:-/tmp}/promolingo-swift-module-cache
mkdir -p "$module_cache"
build_dir=$(mktemp -d "${TMPDIR:-/tmp}/promolingo-voiceover.XXXXXX")
trap 'rm -rf "$build_dir"' EXIT

xcrun swiftc \
  -parse-as-library \
  -module-cache-path "$module_cache" \
  -framework AVFoundation \
  "$script_dir/generate-azure-voiceover.swift" \
  -o "$build_dir/generate-azure-voiceover"

"$build_dir/generate-azure-voiceover" "$@"
