# ChatGPT × Claude 辩论逼近最优解

用现成订阅自动跑：Claude Code 走 Claude Pro 订阅，Codex 走 ChatGPT Plus 订阅，都不走 API、不另外花钱。

## 一次性准备（在你自己的电脑上）

先装 Node.js（官网 LTS 版），然后 PowerShell 里：
1. `npm install -g @anthropic-ai/claude-code`，跑 `claude`，按提示用你的 Claude 账号登录（选订阅登录，不要选 API key）。
2. `npm install -g @openai/codex`，跑 `codex`，选 Sign in with ChatGPT，用你的 ChatGPT 账号登录。
3. 分别试一句非交互调用确认通：
   - `claude -p "1+1=?"`
   - `codex exec "1+1=?"`
4. 把题目写进 `problem.md`（目标能量化就写清判定标准）。

## 跑

```
python loop.py          # 6 轮，最大化积分（本题默认）
python loop.py 8        # 8 轮
```

## 机制

- 第 1 轮：两者独立解题，互不可见，保证方法多样性。
- 第 2 轮起：每轮拿到题目、当前最优记录、对方上一轮方案、自己上一轮方案，必须挑错、吸收、推进三件事都做。
- 每轮发言存 `rounds/roundN-claude.md` / `roundN-codex.md`，数值最优者记入 `state.md`。
- 双方连续表示 CONVERGED 就提前停；中途 Ctrl+C 已完成轮次不丢。

## 额度提醒

Claude Pro 的 Claude Code 用量有限，多轮长辩论烧得快；Fable 5.2 在 Pro 上按量另付，默认模型先别指定。Codex 在 Plus 上额度相对宽松。先 6 轮看 state.md 数值曲线，还在降再加轮。

## 想改行为

- 提示词在 `prompts/round1.md` 和 `prompts/debate.md`，直接改。
- 指定模型：改 `loop.py` 顶部的 CLAUDE_MODEL / CODEX_MODEL。
- 目标可算的话，强烈建议自己写个验证脚本复算每轮数值，别只信模型自报的 VALUE。

## 本题用法（干净环境，只给规则和经验库）

不要在仓库根目录跑，两个 CLI 会看到已有路线存档。先建干净工作目录，只放白名单文件：

1. 把本文件夹解压到 D:\Roy\NarutoMarching\agent合作
2. 在 agent合作 下建 work 文件夹，只放这 2 个经验库文件：S26远征模拟器1.08.html（你发我的那个，改成这个名字）、游戏规则文档.md
3. 把 problem.md、prompts/、loop.py、state.md、rounds/ 也放进 work（或整包解压进 work 再补那 4 个文件）
4. 在 work 目录里跑 `python loop.py 6`

这样两个模型只能看到游戏规则和经验库，看不到任何已有路线存档和旧求解代码。提示词里也写了禁区，双保险。

## 知识库

kb-claude/ 和 kb-codex/ 是两个模型各自的经验沉淀区，互不读取。每轮开始前读自己的 lessons.md，结束后把新经验追加进去，跨轮次、跨运行都保留。想让它俩从零开始就清空 lessons.md。
