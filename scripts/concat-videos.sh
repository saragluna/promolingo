#!/bin/zsh
set -euo pipefail

inputs=()
output=''

usage() {
  cat <<'EOF'
Usage:
  scripts/concat-videos.sh \
    --input <first.mp4> \
    --input <second.mp4> \
    --output <combined.mp4>

Inputs are normalized to 1920x1080, 30 fps, and 48 kHz stereo, then joined in
the order supplied and exported as H.264/AAC MP4.
EOF
  exit "${1:-2}"
}

while (( $# )); do
  case "$1" in
    --input) inputs+=("$2"); shift 2 ;;
    --output) output=$2; shift 2 ;;
    --help|-h) usage 0 ;;
    *) print -u2 "Unknown option: $1"; usage ;;
  esac
done

(( ${#inputs[@]} >= 2 )) || usage
[[ -n $output && ${output:e:l} == mp4 ]] || { print -u2 'Output must use the .mp4 extension.'; exit 2; }
command -v ffmpeg >/dev/null || { print -u2 'FFmpeg is required. Install it with: brew install ffmpeg'; exit 1; }

ffmpeg_args=(-hide_banner -loglevel warning -y)
filters=()
concat_inputs=''

for index in {1..${#inputs[@]}}; do
  input=${inputs[$index]}
  [[ -f $input ]] || { print -u2 "Input not found: $input"; exit 1; }
  ffmpeg_args+=(-i "$input")
  zero_index=$((index - 1))
  filters+=("[${zero_index}:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p,setpts=PTS-STARTPTS[v$zero_index]")
  filters+=("[${zero_index}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a$zero_index]")
  concat_inputs+="[v$zero_index][a$zero_index]"
done

filters+=("${concat_inputs}concat=n=${#inputs[@]}:v=1:a=1[v][a]")
filter_graph=${(j:;:)filters}

mkdir -p "${output:h}"
ffmpeg "${ffmpeg_args[@]}" \
  -filter_complex "$filter_graph" \
  -map '[v]' -map '[a]' \
  -c:v libx264 -crf 20 -preset veryfast -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart \
  "$output"

print "Combined video: ${output:A}"
