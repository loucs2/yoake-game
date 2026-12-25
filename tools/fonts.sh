#!/bin/sh
# 開発用: 使っている文字だけを抜き出したフォントを作り直す(遊ぶだけなら不要)
# 使い方: sh tools/fonts.sh <Zen Maru Gothic と Kaisei Decol のTTFがあるフォルダ>
set -e
cd "$(dirname "$0")/.."; mkdir -p public/fonts
python3 - <<'PY' > /tmp/yoake-chars.txt
import glob
s=set(chr(c) for c in range(0x20,0x7f))|set(chr(c) for c in range(0x3041,0x3097))|set(chr(c) for c in range(0x30a1,0x30ff))
for f in glob.glob('public/**/*.js',recursive=True)+glob.glob('public/*.html')+glob.glob('shared/*.js')+glob.glob('server/*.js'): s|=set(open(f,encoding='utf8').read())
print(''.join(sorted(c for c in s if c.isprintable())))
PY
for x in "ZenMaruGothic-Medium body-500" "ZenMaruGothic-Bold body-700" "KaiseiDecol-Bold head-700"; do set -- "$1" $x; f=$(ls "$1"/*"$2".ttf | head -1); pyftsubset "$f" --text-file=/tmp/yoake-chars.txt --flavor=woff2 --layout-features='kern,palt' --output-file="public/fonts/$3.woff2"; done
ls -la public/fonts
