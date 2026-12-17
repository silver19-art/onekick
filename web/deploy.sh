#!/bin/sh
# Puts this folder on playonekick.web.app. Run from Google Cloud Shell: sh deploy.sh
# The sounds are kept on the site, not in git, so fetch any that are missing: a deploy replaces everything that was there.
set -e
cd "$(dirname "$0")"
mkdir -p public/sfx
for c in crowd roar cheer groan kick doink whistle chant drums firework pads; do
  [ -s "public/sfx/$c.mp3" ] || curl -sf -o "public/sfx/$c.mp3" "https://playonekick.web.app/sfx/$c.mp3" || { echo "missing sound: $c"; exit 1; }
done
firebase deploy --only hosting --project playonekick
