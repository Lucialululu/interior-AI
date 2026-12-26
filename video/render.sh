#!/bin/sh
# Films the site and builds out/interior.mp4 and out/interior.webp.
# Needs Google Chrome, Node 23.6+, uv and node_modules. Uses the sample cards only: no server, no library.
set -e
cd "$(dirname "$0")"
mkdir -p out
PY="uv run --no-project --with imageio-ffmpeg --with numpy python"
FF=$($PY -c "import imageio_ffmpeg as i; print(i.get_ffmpeg_exe())")
node capture.mjs
$PY audio.py cues.json out/soundtrack.wav
"$FF" -y -loglevel error -framerate 60 -pattern_type glob -i 'frames/*.jpg' -i out/soundtrack.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -af "volume=-2.1dB" \
  -c:v libx264 -preset slow -crf 23 -maxrate 16M -bufsize 32M -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 256k -movflags +faststart -shortest out/interior.mp4
"$FF" -y -loglevel error -i out/interior.mp4 -an -vf "fps=12,scale=720:-1:flags=lanczos" \
  -c:v libwebp_anim -quality 62 -compression_level 5 -loop 0 out/interior.webp
"$FF" -y -loglevel error -ss 31.2 -i out/interior.mp4 -frames:v 1 -q:v 2 out/poster.jpg
ls -la out
