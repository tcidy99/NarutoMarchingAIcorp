#!/usr/bin/env python3
"""
ChatGPT (Codex) 与 Claude (Claude Code) 轮流辩论逼近最优解。

前置条件（在你自己的电脑上）：
  1. 装 Claude Code 并用 Claude 订阅账号登录：  claude  （首次运行按提示登录）
  2. 装 Codex 并用 ChatGPT 订阅账号登录：       codex   （首次运行按提示登录）
  3. 把题目写进 problem.md

用法：
  python loop.py            # 默认跑到第 6 轮，最大化积分（本题）
  python loop.py 8          # 跑到第 8 轮
  python loop.py 8 min      # 跑到第 8 轮，最小化目标

每轮发言存到 rounds/，当前最优记录在 state.md。
中途 Ctrl+C 停掉，已完成的轮次都在 rounds/ 里；下次重跑会自动
从已完成的轮次之后接着跑，不覆盖旧轮次，也不丢当前最优。
额度用完时自动等待重试（见下面 WAIT_MINUTES / MAX_WAIT_HOURS）。
两个模型并行工作，各写各的 work-claude/、work-codex/ 目录，互不踩文件。
"""

import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ROUNDS = ROOT / "rounds"
ROUNDS.mkdir(exist_ok=True)

# 两个 CLI 的非交互调用方式。模型名留空用各自订阅默认；
# 想指定模型就填，比如 CLAUDE_MODEL = "opus"，CODEX_MODEL = "gpt-6.3" 之类以你账号实际可用为准。
CLAUDE_MODEL = ""
CODEX_MODEL = ""
CODEX_EFFORT = ""  # 推理强度：low / medium / high / xhigh，留空用默认

# 额度用完时的等待重试：每 WAIT_MINUTES 分钟重试一次，最多等 MAX_WAIT_HOURS 小时。
WAIT_MINUTES = float(os.environ.get("AGENT_DEBATE_WAIT_MINUTES", "15"))
MAX_WAIT_HOURS = float(os.environ.get("AGENT_DEBATE_MAX_WAIT_HOURS", "12"))
RATE_LIMIT_HINTS = (
    "rate limit", "rate_limit", "usage limit", "quota", "429",
    "limit reached", "out of credits", "too many requests",
    "额度", "用量上限", "已达上限",
)


def call_claude(prompt: str) -> str:
    cmd = ["claude", "-p", "--permission-mode", "bypassPermissions"]
    if CLAUDE_MODEL:
        cmd += ["--model", CLAUDE_MODEL]
    return run(cmd, prompt)


def call_codex(prompt: str) -> str:
    # 选项必须放在最后的 "-"（从 stdin 读提示词）之前，否则解析报错。
    cmd = ["codex", "exec", "--sandbox", "workspace-write", "--skip-git-repo-check"]
    if CODEX_MODEL:
        cmd += ["--model", CODEX_MODEL]
    if CODEX_EFFORT:
        cmd += ["-c", f"model_reasoning_effort={CODEX_EFFORT}"]
    cmd += ["-"]
    return run(cmd, prompt)


def run(cmd, prompt: str) -> str:
    waited = 0.0
    while True:
        print(f"  调用 {' '.join(cmd[:2])} ...", flush=True)
        exe = shutil.which(cmd[0]) or cmd[0]  # Windows 上 npm 装的是 .cmd 垫片，要解析全路径
        argv = [exe] + cmd[1:]
        if exe.lower().endswith((".cmd", ".bat")):
            argv = ["cmd", "/c"] + argv  # .cmd 不能被 CreateProcess 直接启动，要经 cmd.exe
        result = subprocess.run(
            argv, capture_output=True, text=True, encoding="utf-8",
            errors="replace", input=prompt, cwd=ROOT,
        )
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip()
        blob = (result.stdout + result.stderr).lower()
        if any(h in blob for h in RATE_LIMIT_HINTS) and waited < MAX_WAIT_HOURS * 60:
            print(f"  {cmd[0]} 额度用完了，等 {WAIT_MINUTES:g} 分钟后重试"
                  f"（已等 {waited:g} 分钟，上限 {MAX_WAIT_HOURS:g} 小时）。Ctrl+C 可停，已完成轮次不丢。", flush=True)
            time.sleep(WAIT_MINUTES * 60)
            waited += WAIT_MINUTES
            continue
        print(f"  !! {cmd[0]} 退出码 {result.returncode}\n{result.stderr[-2000:]}")
        raise SystemExit(f"{cmd[0]} 调用失败，先单独在终端跑一次 {cmd[0]} 确认已登录。")


def parse_value(text: str):
    # 取最后一个 VALUE：挑错一节可能先引用对方的 VALUE，自己的数值在最后。
    matches = re.findall(r"VALUE:\s*([-+0-9.eE]+)", text)
    return float(matches[-1]) if matches else None


def said_converged(text: str) -> bool:
    # 只认弱点一节里的 CONVERGED，正文里讨论这个词不算。
    tail = text.rsplit("## 弱点", 1)[-1]
    return "CONVERGED" in tail


def load_existing(maximize: bool):
    """读已完成的轮次，返回 (last, best_value, best_who, done_rounds)。"""
    last, best_value, best_who = {}, None, None
    done = {}
    for path in sorted(ROUNDS.glob("round*-*.md")):
        m = re.fullmatch(r"round(\d+)-(claude|codex)\.md", path.name)
        if not m:
            continue
        rnd, name = int(m.group(1)), m.group(2)
        reply = path.read_text(encoding="utf-8")
        done.setdefault(rnd, {})[name] = reply
        value = parse_value(reply)
        if value is not None and (
            best_value is None or (value > best_value if maximize else value < best_value)
        ):
            best_value, best_who = value, f"{name} 第 {rnd} 轮"
    complete = [r for r, d in done.items() if len(d) == 2]
    if complete:
        last = dict(done[max(complete)])
    return last, best_value, best_who, done


def main():
    total_rounds = int(sys.argv[1]) if len(sys.argv) > 1 else 6
    maximize = len(sys.argv) > 2 and sys.argv[2].lower() == "max"  # 本阶段 VALUE=集齐天数，默认最小化

    problem = (ROOT / "problem.md").read_text(encoding="utf-8")
    if "（把问题写在这里" in problem:
        raise SystemExit("先把题目写进 problem.md 再跑。")
    round1_prompt = (ROOT / "prompts" / "round1.md").read_text(encoding="utf-8")
    debate_prompt = (ROOT / "prompts" / "debate.md").read_text(encoding="utf-8")

    agents = [("claude", call_claude), ("codex", call_codex)]
    for name, _ in agents:
        (ROOT / f"work-{name}").mkdir(exist_ok=True)
        (ROOT / f"kb-{name}").mkdir(exist_ok=True)

    last, best_value, best_who, done = load_existing(maximize)
    start_round = 1
    while start_round in done and len(done[start_round]) == 2:
        start_round += 1
    if start_round > 1:
        print(f"检测到已完成到第 {start_round - 1} 轮，从第 {start_round} 轮接着跑"
              f"（当前最优 {best_value}，{best_who}）。")
    if start_round > total_rounds:
        print(f"已经跑完 {total_rounds} 轮了。想继续就把轮数加大，比如 python loop.py {total_rounds + 4}")
        return

    converged_streak = 0
    for rnd in range(start_round, total_rounds + 1):
        print(f"\n=== 第 {rnd} 轮（两人同时工作）===")
        prev = dict(last)  # 本轮两人都只看对方上一轮，互不可见本轮发言，才能并行
        state_snapshot = (ROOT / "state.md").read_text(encoding="utf-8")
        already = done.get(rnd, {})  # 上次中断时这一轮可能已有一方完成，只补跑缺的那方

        def work(agent):
            name, call = agent
            identity = (
                f"你是 {name}。你的专属工作目录是 work-{name}/：求解器、无头运行器、"
                f"中间文件只写那里，不要写对方的 work 目录。路线 JSON 存为 "
                f"rounds/round{rnd}-{name}.json。共享经验库文件在当前目录根部，只读不改。"
                f"知识库只用 kb-{name}/，不许读对方的。\n\n---\n\n"
            )
            if rnd == 1:
                prompt = identity + f"{round1_prompt}\n\n---\n\n{problem}"
            else:
                other = "codex" if name == "claude" else "claude"
                prompt = identity + (
                    f"{debate_prompt}\n\n---\n\n{problem}\n\n---\n\n"
                    f"# 当前最优解记录\n\n{state_snapshot}\n\n---\n\n"
                    f"# 对方（{other}）上一轮方案\n\n{prev[other]}\n\n---\n\n"
                    f"# 你（{name}）上一轮方案\n\n{prev[name]}"
                )
            return name, call(prompt)

        todo = [a for a in agents if a[0] not in already]
        results = list(already.items())
        if todo:
            with ThreadPoolExecutor(max_workers=2) as pool:
                results += list(pool.map(work, todo))

        round_converged = 0
        for name, reply in results:
            last[name] = reply
            out = ROUNDS / f"round{rnd}-{name}.md"
            if name not in already:
                out.write_text(reply, encoding="utf-8")
            value = parse_value(reply)
            print(f"  {name}: VALUE={value}  -> {out.name}")
            if value is not None and (
                best_value is None
                or (value > best_value if maximize else value < best_value)
            ):
                best_value, best_who = value, f"{name} 第 {rnd} 轮"
                (ROOT / "state.md").write_text(
                    f"# 当前最优解\n\n数值：{best_value}\n出处：{best_who}，见 rounds/round{rnd}-{name}.md\n",
                    encoding="utf-8",
                )
                print(f"  ** 新最优：{best_value}（{best_who}）")
            round_converged += 1 if said_converged(reply) else 0
        converged_streak = converged_streak + 1 if round_converged == 2 else 0
        if converged_streak >= 2:
            print("\n双方连续两轮表示已收敛，提前结束。")
            break

    print(f"\n完成。当前最优：{best_value}（{best_who}）。全部发言在 rounds/，记录在 state.md。")


if __name__ == "__main__":
    main()
