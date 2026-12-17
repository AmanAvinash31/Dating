#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TEMP_DIR"' EXIT

flutter create --platforms=android,ios --project-name dating_mobile "$TEMP_DIR/dating_mobile"
mkdir -p "$PROJECT_DIR/android" "$PROJECT_DIR/ios"
cp -R "$TEMP_DIR/dating_mobile/android/." "$PROJECT_DIR/android/"
cp -R "$TEMP_DIR/dating_mobile/ios/." "$PROJECT_DIR/ios/"

python3 - "$PROJECT_DIR/ios/Runner/Info.plist" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
content = path.read_text()
key = "<key>NSPhotoLibraryUsageDescription</key>"
if key not in content:
    content = content.replace(
        "</dict>",
        "  <key>NSPhotoLibraryUsageDescription</key>\n"
        "  <string>Choose profile photos to share on your Dating profile.</string>\n"
        "</dict>",
        1,
    )
path.write_text(content)
PY

echo "Generated Android and iOS platform projects under $PROJECT_DIR."
