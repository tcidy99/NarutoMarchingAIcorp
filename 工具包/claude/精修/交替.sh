#!/bin/bash
# 交替优化一次：留下前段（到第 D 天），后程用刷骨架包全部重刷，再整条精修。
# 用法（在本目录）：./交替.sh 清单.txt 天数 刷的秒数 磨的秒数 输出前缀      要先编译好 ./精修
set -e
P=$5; ./精修 "$1" x "$P.act" >/dev/null; awk -v d="$2" '$1<=d' "$P.act" > "$P.cut.act"; node 导出.cjs "$P.cut.act" "$P.cut.json"
KEEP=${KEEP:-66900} HC=${HC:-3} python3 ../run.py ../算法包_Claude_刷骨架_v1.1.wypx "$3" "$P" "$P.cut.json" | tail -1
for f in $(ls "$P"_all_*.json | sort -t_ -k3 -nr | head -${N:-2}); do b=${f%.json}; node 导入.cjs "$f" "$b.in"; BIG=12 LQ=130 ./精修 "$b.in" "$b.txt" $RANDOM "$4" 1.5 .05 | tail -1; ./精修 "$b.txt" "$b.ok.txt" kp 1 | tail -1; done
