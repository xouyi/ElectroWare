#!/usr/bin/env bash
# Usage: scripts/device-image.sh <input.jpg|png> <deviceId> [<widthCells> <heightCells>]
# Flattens a device render onto #050505, caps the long side at 1024px and writes public/devices/<deviceId>.png.
# With the catalog width and height in cells, the render is also trimmed to the device, given a 4% margin and padded
# to the catalog aspect ratio (the app stretches the image over the device box). Without them framing is kept as-is.
set -euo pipefail

if [ $# -ne 2 ] && [ $# -ne 4 ]; then
  echo "Usage: $0 <input.jpg|png> <deviceId> [<widthCells> <heightCells>]" >&2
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
if [ $# -eq 4 ]; then
  # Trimmed size, then the smallest canvas of the catalog aspect that holds it with a 4% margin on the long side.
  size=$("$im" "$in" -background '#050505' -alpha remove -alpha off -fuzz 10% -trim -format '%w %h' info:)
  canvas=$(echo "$size" | awk -v W="$3" -v H="$4" '{
    m = ($1 > $2 ? $1 : $2) * 0.04; w = $1 + 2 * m; h = $2 + 2 * m
    if (w / h > W / H) h = w * H / W; else w = h * W / H
    printf "%dx%d", w + 0.5, h + 0.5 }')
  "$im" "$in" -background '#050505' -alpha remove -alpha off -fuzz 10% -trim +repage \
    -gravity center -extent "$canvas" -resize '1024x1024>' -strip "PNG24:$out"
else
  "$im" "$in" -background '#050505' -alpha remove -alpha off -resize '1024x1024>' -strip "PNG24:$out"
fi
echo "wrote $out"
