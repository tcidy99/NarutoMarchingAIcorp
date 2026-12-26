#!/usr/bin/env python3
"""重建第 3 轮保留的候选，重做区间交换和营地前的重排，并用原引擎检查每个结果。"""
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
KIT = HERE.parents[1] / '工具包' / 'claude' / '精修'


def prepare(work):
    """兼容延后建队、试探和首日已占商人的情况。保留公共目录原样。"""
    source = (KIT / '精修.cpp').read_text(encoding='utf-8')
    for a, b in [
        ('if(t.on||s.day>1)return false;', 'if(t.on)return false;'),
        ('t.x>0||s.day>1||s.own[t.pos]', 't.x>0||s.own[t.pos]'),
        ('s.merch>=1&&t.pos!=h)return false;', 's.merch>=1&&t.pos!=h)next();'),
    ]:
        if source.count(a) != 1:
            raise ValueError('公开精修包版本已经变化，请复核兼容修改')
        source = source.replace(a, b)
    body, sep, _ = source.partition('int main(int c,char**v)')
    if not sep:
        raise ValueError('公开精修包入口已变化')
    (work / 'flex.cpp').write_text(body, encoding='utf-8')
    (work / 'driver.cpp').write_text(source, encoding='utf-8')
    shutil.copyfile(KIT / 'map.txt', work / 'map.txt')
    shutil.copyfile(KIT / 'coreg.h', work / 'coreg.h')
    for tool in ['exchange', 'window']:
        shutil.copyfile(HERE / f'round3-{tool}.cpp', work / f'{tool}.cpp')
    for tool in ['driver', 'exchange', 'window']:
        subprocess.run([os.environ.get('CXX', 'g++'), '-std=c++17', '-O3', tool + '.cpp',
                        '-o', tool], check=True, cwd=work)


def apply_patch(entries, edits):
    # 在前一版清单上从后往前应用，保证前部的索引不变。
    out = entries.copy()
    last = len(entries)
    for start, length, new in reversed(edits):
        if not (0 <= start <= start + length <= last):
            raise ValueError('改动区间重叠或越界')
        out[start:start+length] = new
        last = start
    return out


def export(work, plan, target):
    text = [str(len(plan))] + ['%d %d %d' % tuple(row) for row in plan]
    (work / 'plan.txt').write_text('\n'.join(text) + '\n', encoding='ascii')
    subprocess.run([str(work/'driver'), 'plan.txt', 'x', 'moves.txt'], cwd=work,
                   stdout=subprocess.PIPE, check=True)
    # 精修器把门的两端看成一个点。模拟器中建队位置必须是传送后的实际端点。
    pair = [int(row.split()[-1]) for row in (work/'map.txt').read_text().splitlines()]
    positions = {}
    out = []
    for line in (work/'moves.txt').read_text().splitlines():
        d, t, op, h, gate = map(int, line.split())
        if op == 2 and h not in positions.values():
            if pair[h] not in positions.values() or pair[pair[h]] != h:
                raise ValueError('建队格与已有队伍位置不一致')
            h = pair[h]
        positions[t] = pair[h] if gate else h
        out.append(f'{d} {t} {op} {h} {gate}\n')
    target.write_bytes(''.join(out).encode('ascii'))


CHECK = """
const {read, build} = require('./round3.cjs');
for (const f of process.argv.slice(1)) {
  const {report:{result:r}} = build(read(f), false, false);
  console.log(JSON.stringify([r.score, r.food, r.jumps]));
}
"""


def main():
    stages = json.loads((HERE/'round3-stages.json').read_text(encoding='utf-8'))
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        prepare(work)
        plan, files = [], []
        for stage in stages:
            name = stage['name']
            if name in ('exchange', 'window'):
                args = ['8', '0'] if name == 'exchange' else []
                subprocess.run([str(work/name), 'plan.txt', 'pick.txt', *args],
                               cwd=work, check=True)
                rows = (work/'pick.txt').read_text().splitlines()
                plan = [list(map(int, s.split())) for s in rows[1:]]
                if len(plan) != int(rows[0]):
                    raise ValueError('搜索输出不完整')
            plan = apply_patch(plan, stage['patch'])
            files.append(work / (stage['name'] + '.txt'))
            export(work, plan, files[-1])
        result = subprocess.run(['node', '-e', CHECK, *files], cwd=HERE, check=True,
                                stdout=subprocess.PIPE, text=True)
        lines = result.stdout.splitlines()
        if len(lines) != len(stages):
            raise ValueError('引擎输出不完整')
        for stage, row in zip(stages, lines):
            actual = json.loads(row)
            if actual != stage['expected']:
                raise ValueError((stage['name'], actual, stage['expected']))
            print(stage['name'], *actual)
        if files[-1].read_text() != (HERE/'round3-actions.txt').read_text():
            raise ValueError('最终动作与本轮交卷不一致')


if __name__ == '__main__':
    main()
