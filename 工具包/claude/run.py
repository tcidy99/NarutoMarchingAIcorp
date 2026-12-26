#!/usr/bin/env python3
"""无界面跑算法包。需要：pip install playwright && playwright install chromium
用法：python run.py 算法包.wypx 秒数 输出前缀 [起始存档.json]
  刷骨架：不给起始存档，从空白图开始；刷分：给一份走到第 90 天的存档
环境变量 HC：线程数 + 1（默认 3，即 2 个线程）；KEEP：整季分到多少的候选都存一份（默认 66920）
输出：前缀_best.json 是按算法包目标留下的最好一条；前缀_all_整季分_目标值.json 是到线的候选"""
import json, os, pathlib, sys, time
from playwright.sync_api import sync_playwright
pack, sec, out = sys.argv[1], float(sys.argv[2]), sys.argv[3]; start = sys.argv[4] if len(sys.argv) > 4 else None
PAGE = next(pathlib.Path(__file__).resolve().parent.glob('S26极简刷分_*.html')).as_uri(); KEEP = int(os.environ.get('KEEP', '66920'))
put = lambda f, d: json.dump(d, open(f, 'w', encoding='utf-8'), ensure_ascii=False)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-gpu']); c = b.new_context(viewport={'width': 700, 'height': 500})
    c.add_init_script("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>%d})" % int(os.environ.get('HC', '3')))
    g = c.new_page(); g.on('pageerror', lambda e: print('页面出错', e, flush=True)); g.goto(PAGE); g.wait_for_timeout(1500)
    say = lambda: g.evaluate("document.getElementById('mSay').textContent")
    g.set_input_files('#pickAi', pack); g.wait_for_timeout(3000); print(say(), flush=True)
    if start: g.set_input_files('#pick', start); g.wait_for_timeout(2000); print(say(), flush=True)
    g.evaluate('mStart()'); t0 = time.time(); hits = 0; r = None
    while time.time() - t0 < sec:
        g.wait_for_timeout(2000)
        x = g.evaluate("k=>{if(!run||!run.shown||run.shown===window.__o)return null;window.__o=run.shown;const s=run.shown;return {sc:s.totalReward,now:run.now,save:s.totalReward>=k?s.toSave():null}}", KEEP)
        if x:
            print('  试', x['sc'], x['now'], flush=True)
            if x['save']: put(f"{out}_all_{x['sc']}_{x['now']}.json", x['save'])
        r = g.evaluate("run?{hits:run.hits,round:run.round,score:m.totalReward}:{stop:1}")
        if r.get('stop'): print('停了：', say(), flush=True); break
        if r['hits'] > hits: hits = r['hits']; print(int(time.time() - t0), r, flush=True); put(f'{out}_best.json', g.evaluate('m.toSave()'))
    print('结束', int(time.time() - t0), '秒', r, flush=True); b.close()
