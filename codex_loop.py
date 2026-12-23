#!/usr/bin/env python3
"""
Codex 这一方的自动接力。Claude 那一方由云端的 Claude 来做，本机不用再跑 claude 命令。

开：在本目录运行   python codex_loop.py      （窗口别关）
停：Ctrl+C，或在本目录放一个名叫 STOP 的文件（两边看到都会停；删掉它再运行就继续）

现在的阶段：只规划八卦路线。所有东西都在 八卦阶段/ 文件夹里，题目见 八卦阶段/题目.md。
每一轮：Claude 先写经验发言 roundN-claude.md，本脚本看到后叫 Codex 回一轮，
存成经验发言 roundN-codex.md，再等下一轮。两边谁没来，另一边就等着。
新平台规则（见 八卦阶段/平台规则.md）：只交流经验和最好成绩，不看对方路线。
Codex 的路线存 八卦阶段/private/codex/，不进共享目录。
- 额度用完：每 15 分钟试一次，一直等到额度恢复，自动接着跑这一轮。
- 成绩：用 verify.cjs 逐笔重放得出，不信自报。最好的路线另存一份在 private/codex/best/，重启不会丢；state.md 是公开记分牌，只记双方最好成绩等汇总数。
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STAGE = "八卦阶段"
ROUNDS = ROOT / STAGE
PRIVATE = ROUNDS / "private" / "codex"
BEST, STATE, STATUS, STOP = PRIVATE / "best", ROUNDS / "state.md", ROUNDS / "codex_status.json", ROOT / "STOP"

CODEX_MODEL = ""    # 留空用默认
CODEX_EFFORT = ""   # low / medium / high / xhigh，留空用默认

T = float(os.environ.get("LOOP_SPEED", "1"))   # 只给测试用：时间缩放
POLL = 20 * T            # 每隔多少秒看一眼 Claude 来了没有
QUOTA_WAIT = 15 * 60 * T # 额度用完后多久试一次
ERROR_WAIT = 5 * 60 * T  # 别的错误多久后重试
RUN_LIMIT = 3 * 3600     # Codex 一轮最多跑多久（秒），超过就算卡死，重来
LIMIT_WORDS = ("usage limit", "rate limit", "limit reached", "too many requests", "quota", "try again at", "try again in")


def say(msg):
    print(time.strftime("[%m-%d %H:%M:%S] ") + msg, flush=True)


def write(path, text):
    """先写临时文件再改名，另一边不会读到半截。"""
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def status(state, rnd=None, detail=""):
    try:
        write(STATUS, json.dumps({"time": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "epoch": int(time.time()),
                                  "state": state, "round": rnd, "detail": detail}, ensure_ascii=False))
    except OSError:
        pass   # 状态文件写不进去不影响干活


def rounds(who):
    return sorted(int(m.group(1)) for p in ROUNDS.glob(f"round*-{who}.md") if (m := re.fullmatch(rf"round(\d+)-{who}\.md", p.name)))


def read(path):
    return path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""


def settled(path):
    """文件至少 5 秒没变，才算写完。"""
    return path.exists() and path.stat().st_size > 0 and time.time() - path.stat().st_mtime > 5 * T


def verify(path):
    """返回 verify.cjs 的结果；没有文件返回 None。"""
    if not path.exists():
        return None
    r = subprocess.run([shutil.which("node") or "node", str(ROOT / "verify.cjs"), "--gua", "--json", str(path)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=ROOT)
    try:
        return json.loads(r.stdout.strip().splitlines()[-1])
    except (ValueError, IndexError):
        return {"ok": False, "why": "验分工具没有跑起来：" + (r.stderr or r.stdout)[-300:]}


def valid(v):
    return bool(v and v.get("ok") and v.get("gua", {}).get("ok"))


def best_of(text, who):
    m = re.search(rf"{who} 最好：差距\s*(-?[0-9.]+)", text)
    return float(m.group(1)) if m else None


def record(rnd, path, v):
    """验过分才算。更新公开记分牌 state.md（只记汇总数），最好路线存 private。"""
    if not valid(v):
        return False
    g = v["gua"]
    text = read(STATE)
    prev = best_of(text, "Codex")
    improved = prev is None or g["value"] < prev
    if improved:
        BEST.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, BEST / f"{g['value']}_codex_round{rnd}.json")
        line = (f"Codex 最好：差距 {g['value']}（第 {rnd} 轮），第 {g['day']} 天集齐，跳步 {g['jumps']}，"
                f"战勋多得 {g['war']} 分，营地 {g['tents']} 座，余粮 {g['food']}。"
                f"分量：花掉的亏损 {g['spend']}，战勋没拿到的 {g['warMiss']}，兵粮飞雷神 {g['other']}，天数 {g['late']}。")
        if re.search(r"^Codex 最好：.*$", text, flags=re.M):
            text = re.sub(r"^Codex 最好：.*$", line, text, count=1, flags=re.M)
        else:
            text = text.rstrip() + "\n" + line + "\n"
    history = (f"第 {rnd} 轮 Codex：{g['value']}，第 {g['day']} 天集齐，跳步 {g['jumps']}，"
               f"战勋多得 {g['war']} 分，营地 {g['tents']} 座，余粮 {g['food']}。")
    if history not in text:
        text = text.rstrip() + "\n" + history + "\n"
    bests = [(best_of(text, who), who) for who in ("Claude", "Codex")]
    bests = [(val, who) for val, who in bests if val is not None]
    if bests:
        val, who = min(bests)
        cur = f"当前最好：{who} {val}。"
        if re.search(r"^当前最好：.*$", text, flags=re.M):
            text = re.sub(r"^当前最好：.*$", cur, text, count=1, flags=re.M)
    write(STATE, text)
    return improved


def verdict(v):
    if v is None:
        return "没有找到路线文件，这一轮不计成绩。"
    if not valid(v):
        return "路线无效：" + (v.get("why") or v.get("gua", {}).get("why") or "余粮出现负数")
    g = v["gua"]
    return (f"差距 {g['value']}（花掉的亏损 {g['spend']}，战勋没拿到的 {g['warMiss']}，兵粮飞雷神 {g['other']}，天数 {g['late']}），"
            f"八卦第 {g['day']} 天集齐，实付 {g['paid']} 粮，跳步 {g['jumps']}，战勋已多得 {g['war']} 分，"
            f"营地 {g['tents']} 座，当天余粮 {g['food']}")


def build_prompt(rnd):
    mine = [n for n in rounds("codex") if n < rnd]
    last = read(ROUNDS / f"round{mine[-1]}-codex.md") if mine else "（你还没有上一轮）"
    return "\n\n---\n\n".join([
        read(ROUNDS / "平台规则.md"),
        read(ROUNDS / "提示词.md"),
        f"# 本轮约定（第 {rnd} 轮）\n\n"
        f"- 先看记分牌确认 Claude 目前的最好成绩，你要超过的是这个数。成绩可以看，路线不许看。\n"
        f"- 对方（Claude）的经验在 kb-claude/lessons.md 和它本轮经验发言里，只看这两样。\n"
        f"- 你的路线必须存成：{STAGE}/private/codex/round{rnd}-codex.json，不要放进共享目录。\n"
        f"- 你的代码和中间文件放 {STAGE}/codex/。不要打开、改动或删除对方的路线、种子、求解器、private/ 和 best/ 里的文件。\n"
        f"- 交之前先验分：node verify.cjs --gua {STAGE}/private/codex/round{rnd}-codex.json",
        read(ROUNDS / "题目.md"),
        "# 记分牌（双方最好成绩）\n\n" + (read(STATE) or "还没有。"),
        "# 对方（Claude）的经验总结 kb-claude/lessons.md\n\n" + read(ROOT / "kb-claude" / "lessons.md"),
        "# 对方（Claude）本轮经验发言\n\n" + read(ROUNDS / f"round{rnd}-claude.md"),
        "# 你（Codex）的经验总结 kb-codex/lessons.md\n\n" + read(ROOT / "kb-codex" / "lessons.md"),
        "# 你（Codex）上一轮经验发言\n\n" + last,
    ])


def kill_tree(p):
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True)
    else:
        p.kill()


def call_codex(prompt):
    """返回 (回复, 错误)。"""
    cmd = [shutil.which("codex") or "codex", "exec", "--sandbox", "workspace-write", "--skip-git-repo-check"]
    if CODEX_MODEL:
        cmd += ["--model", CODEX_MODEL]
    if CODEX_EFFORT:
        cmd += ["-c", f"model_reasoning_effort={CODEX_EFFORT}"]
    try:
        p = subprocess.Popen(cmd + ["-"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                             text=True, encoding="utf-8", errors="replace", cwd=ROOT)
    except OSError as e:
        return "", f"codex 启动不了：{e}"
    try:
        out, err = p.communicate(prompt, timeout=RUN_LIMIT)
    except subprocess.TimeoutExpired:
        kill_tree(p)
        p.communicate()
        return "", f"跑了 {RUN_LIMIT // 3600} 小时还没结束，已中止"
    except KeyboardInterrupt:
        kill_tree(p)
        raise
    if p.returncode == 0 and out.strip():
        return out.strip(), ""
    return "", (err[-1500:] + "\n" + out[-500:]).strip() or f"退出码 {p.returncode}，没有输出"


def wait(seconds, state, rnd, detail):
    end = time.time() + seconds
    while time.time() < end and not STOP.exists():
        status(state, rnd, detail)
        time.sleep(min(60 * T, max(0.05, end - time.time())))


def play(rnd):
    say(f"第 {rnd} 轮：Claude 已出手，叫 Codex 回应 …")
    fails = 0
    while not STOP.exists():
        status("running", rnd)
        reply, err = call_codex(build_prompt(rnd))
        if reply:
            PRIVATE.mkdir(parents=True, exist_ok=True)
            path = PRIVATE / f"round{rnd}-codex.json"
            v = verify(path)
            write(ROUNDS / f"round{rnd}-codex.md", reply + "\n\n【验分】" + verdict(v) + "\n")
            say(f"第 {rnd} 轮 Codex 完成：{verdict(v)}")
            if record(rnd, path, v):
                say(f"** 新的最好成绩：差距 {v['gua']['value']}")
            return
        if any(w in err.lower() for w in LIMIT_WORDS):
            tail = err.strip().splitlines()[-1][:200]
            say(f"Codex 额度用完了，{int(QUOTA_WAIT / 60)} 分钟后再试。它的提示：{tail}")
            wait(QUOTA_WAIT, "quota", rnd, tail)
        else:
            fails += 1
            pause = ERROR_WAIT * min(fails, 12)
            say(f"Codex 出错（第 {fails} 次），{int(pause / 60)} 分钟后重试：\n{err[-600:]}")
            wait(pause, "error", rnd, err[-300:])


def main():
    ROUNDS.mkdir(exist_ok=True)
    say("Codex 接力已启动，等 Claude 出手。窗口别关；Ctrl+C 停。")
    checked, shown = set(), -1
    while True:
        if STOP.exists():
            status("stopped")
            say("看到 STOP 文件，停。删掉它再运行就继续。")
            return
        c = rounds("claude")
        rnd = c[-1] if c else None
        if rnd and settled(ROUNDS / f"round{rnd}-claude.md"):
            if rnd not in checked:   # Claude 的经验发言到了；它的路线不看，成绩以记分牌为准
                checked.add(rnd)
                say(f"第 {rnd} 轮 Claude 经验发言已到，记分牌上的最好成绩见 state.md。")
            if not (ROUNDS / f"round{rnd}-codex.md").exists():
                play(rnd)
                continue
        status("waiting_claude", rnd)
        done = not rnd or (ROUNDS / f"round{rnd}-codex.md").exists()
        if done and shown != rnd:
            shown = rnd
            say(f"第 {rnd} 轮已完成，等 Claude 开下一轮。" if rnd else "还没有 Claude 的发言，等着。")
        time.sleep(POLL)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(errors="replace")   # 窗口显示不了的字符用 ? 代替，不至于报错退出
    except AttributeError:
        pass
    try:
        main()
    except KeyboardInterrupt:
        status("stopped", None, "手动停止")
        say("已停。已完成的轮次都在 八卦阶段/，再次运行会接着来。")
        sys.exit(0)
