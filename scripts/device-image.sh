#!/usr/bin/env bash
# Usage: scripts/device-image.sh <input.jpg|png> <deviceId> [<widthCells> <heightCells>]
# Cuts the device out of a render (the flat background connected to the image border becomes transparent), caps the
# long side at 1024px and writes public/devices/<deviceId>.webp. With the catalog width and height in cells, the device
# is also trimmed, given a 4% margin per side and padded to the catalog aspect ratio (the app stretches the image over the device
# box). Without them the framing is kept as-is. FUZZ (default 8%) sets how far from the corner colour still counts as
# background: lower it if dark device edges get eaten on a dark background. HOLES="x,y x,y" (input pixels) also clears
# background seen through holes in the device, which the fill from the border cannot reach.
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

out="$(dirname "$0")/../public/devices/$id.webp"
bg=$("$im" "$in" -format '%[pixel:p{0,0}]' info:)
# Flood fill from a 1px border of the corner colour so every background region touching the edge is reached;
# a 1px alpha erode plus a slight blur removes the light/dark fringe left by anti-aliasing.
fills=(-draw 'color 0,0 floodfill')
for h in ${HOLES:-}; do fills+=(-draw "color $((${h%,*} + 1)),$((${h#*,} + 1)) floodfill"); done
cut=("$im" "$in" -alpha set -bordercolor "$bg" -border 1 -fuzz "${FUZZ:-8%}" -fill none "${fills[@]}"
  -shave 1x1 -channel A -morphology Erode Disk:1 -blur 0x0.7 +channel)
if [ $# -eq 4 ]; then
  # Trimmed size plus a 4% margin on each side, then grown in one direction to the catalog aspect.
  size=$("${cut[@]}" -trim -format '%w %h' info:)
  canvas=$(echo "$size" | awk -v W="$3" -v H="$4" '{
    w = $1 * 1.08; h = $2 * 1.08
    if (w / h > W / H) h = w * H / W; else w = h * W / H
    printf "%dx%d", w + 0.5, h + 0.5 }')
  "${cut[@]}" -trim +repage -background none -gravity center -extent "$canvas" -resize '1024x1024>' -strip -quality 85 -define webp:alpha-quality=95 "$out"
else
  "${cut[@]}" -resize '1024x1024>' -strip -quality 85 -define webp:alpha-quality=95 "$out"
fi
echo "wrote $out"
