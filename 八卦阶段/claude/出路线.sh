#!/bin/bash
# 一步出路线：导出动作 → 修蹭步 → 过模拟器引擎 → 验分。用法 ./出路线.sh 方案.txt 输出.json
set -e
D="$(cd "$(dirname "$0")" && pwd)"; W=$(mktemp -d); P="$(realpath "$1")"; O="$(realpath -m "$2")"
cp "$D"/{gua.cpp,coreg.h,chain.h,map.txt,polish.py} "$W"; cd "$W"
g++ -O2 -std=c++17 -o gua gua.cpp; ./gua dump "$P" a.txt; python3 polish.py a.txt b.txt
node "$D/mk.cjs" b.txt "$O" || { echo "修蹭步后引擎不放行，改用原动作"; node "$D/mk.cjs" a.txt "$O"; }
node "$D/../../verify.cjs" --gua "$O"; cp b.txt "${O%.json}_动作.txt"
