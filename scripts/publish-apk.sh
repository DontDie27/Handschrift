#!/usr/bin/env bash
# Legt eine gebaute APK als neueste Version auf den Zweig „apk“ (für das Auto-Update der App).
# Aufruf: scripts/publish-apk.sh <pfad/zur.apk> <version>
# Der Zweig wird jedes Mal neu erzeugt (ein einziger Commit), damit das Repository nicht wächst.
set -euo pipefail
APK="$1"; VERSION="$2"
REPO_URL="${REPO_URL:-https://github.com/DontDie27/Handschrift.git}"
TMP="$(mktemp -d)"
cp "$APK" "$TMP/Handschrift.apk"
printf '{\n  "version": "%s",\n  "apk": "https://raw.githubusercontent.com/DontDie27/Handschrift/apk/Handschrift.apk"\n}\n' "$VERSION" > "$TMP/update.json"
cd "$TMP"
git init -q -b apk
git add Handschrift.apk update.json
git -c user.name="${GIT_NAME:-Handschrift}" -c user.email="${GIT_EMAIL:-noreply@example.com}" commit -q -m "APK $VERSION"
git push -q -f "$REPO_URL" apk:apk
echo "Veröffentlicht: $VERSION"
