#!/usr/bin/env bash
# Usage: scripts/device-image.sh <input.jpg|png> <deviceId>
# Flattens a device render onto #050505, caps the long side at 1024px and writes public/devices/<deviceId>.png.
# Framing is kept as-is: renders arrive already framed with their margin.
set -euo pipefail

if [ $# -ne 2 ]; then
  echo "Usage: $0 <input.jpg|png> <deviceId>" >&2
  exit 1
fi
in=$1
id=$2
[ -f "$in" ] || { echo "Input not found: $in" >&2; exit 1; }

if command -v magick >/dev/null; then im=magick
elif command -v convert >/dev/null; then im=convert
else
  echo "ImageMagick is required (magick or convert not found). Install it and retry." >&2
  exit 1
fi

out="$(dirname "$0")/../public/devices/$id.png"
"$im" "$in" -background '#050505' -alpha remove -alpha off -resize '1024x1024>' -strip "PNG24:$out"
echo "wrote $out"
