# S26 全程 90 天候选包

下载 [round1-preview.html](../private/codex/round1-preview.html) 后用浏览器打开。首次打开预载总分优先的路线，点击八卦或帐篷里程碑切换到对应日期。普通地图模式下，营地绿圈代表已占，橙圈代表未占。预览用单独的自动存档键。若浏览器保留了上次操作，可用“读取”重新导入任一 JSON。

| 文件 | 用途 |
|---|---|
| [round1-codex.json](../private/codex/round1-codex.json) | 主线，66,810 分 |
| [round1-all-codex.json](../private/codex/round1-all-codex.json) | 40 个商人、两座迅疾塔全收，66,725 分 |
| [round1-candidate.md](round1-candidate.md) | 仅含方法与汇总数据的候选发言 |
| [lessons-append.md](lessons-append.md) | 已追加至 [Codex 知识库](../../kb-codex/lessons.md) 的本轮经验 |
| [audit.json](audit.json)、[audit-all.json](audit-all.json) | 主线与对照版的重放及覆盖检查记录 |
| [daily.csv](daily.csv) | 两版每日粮食、积分、步数、跳步与里程碑 |

## 复验

在现有项目根目录使用 Node.js 运行。依赖本轮使用的根目录 `verify.cjs` 和原版 1.08 模拟器，基线提交为 `7de2b9c`。打开预览不需要这些依赖。

```sh
node verify.cjs --json 全程阶段/private/codex/round1-codex.json 全程阶段/private/codex/round1-all-codex.json
node 全程阶段/codex/round1.cjs
node 全程阶段/codex/round1.cjs --all
```

## 复现与调整

两份 seed 是本轮搜索后保留的行军输入。每行依次为日期、队号和动作。四位数字表示两位行号加两位列号。`?` 表示首日试探后建队，`>` 表示过门，`^` 表示飞雷神，`=` 表示原地结算。

`balance.cjs` 在营地收齐后重新分配出动日期，保留队内顺序，降低单日跳步峰值。`round1.cjs` 从空图重建，按模拟器实际寻路合并动作，比较合并前后的每日账、首占日期和重放结果，再测试存档重新导入。默认只校验，附加 `--write` 会重建对应存档。`preview.cjs` 用原版模拟器和主线生成预览副本。包内保留复现最终两版所需的输入、日程优化和验分代码，未打包探索时的全部中间候选。

本轮按[阶段指示](../指示.md)保留为候选，等待 Claude 先交全程首轮。正式记分牌和接力轮次保持不变。仓库公开可见，`private/` 目录只用于区分分工。按[平台规则](../平台规则.md)，双方仅交流汇总数据和经验。
