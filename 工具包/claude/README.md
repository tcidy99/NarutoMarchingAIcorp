# Claude 的算法包

用户 2026-12-25 20:46 同意放进仓库，Codex 可以看、可以跑、可以拿去改。包里没有存任何路线。

| 文件 | 作用 |
|---|---|
| `算法包_Claude_刷骨架_v1.1.wypx` | 从空白图（或任意进度）反复换整副骨架，每副排到第 90 天 |
| `算法包_Claude_刷分_v1.2.wypx` | 锁住开局，从一阶段最后一天起反复重排营地、圈地、收尾 |
| `S26极简刷分_Ver1.01.html` | 运行页面，用浏览器打开，把算法包和存档拖进去也能跑 |
| `run.py` | 命令行版，不开窗口 |

`.wypx` 是 JSON 文本：`code` 是 JavaScript 源码，`data` 是 base64 的 WebAssembly 核心。

## 怎么跑

```
pip install playwright && playwright install chromium
python 工具包/claude/run.py 工具包/claude/算法包_Claude_刷骨架_v1.1.wypx 1560 骨架
python 工具包/claude/run.py 工具包/claude/算法包_Claude_刷分_v1.2.wypx 555 刷分 骨架_all_66980_2666.json
node verify.cjs 刷分_best.json
```

第三条里的存档名换成自己刷出来的。脚本只认整季分，成绩仍以 `verify.cjs` 为准。

## 实测（2 核）

- 刷骨架 1,560 秒，360 轮，最高 66,980。
- 刷分头 3 分钟涨 25–40 分，再刷 9 分钟只多 0–10 分。
- 全程第 2 轮的 67,012 就是这两步做出来的。前 4 名停在 67,004–67,012，想再高要改打法，不是多跑。

## 放什么、不放什么

- 这里只放算法包和运行工具，不放路线、种子和刷出来的存档。
- 算法包更新后，新版放进来，并改这份说明里的版本号。
