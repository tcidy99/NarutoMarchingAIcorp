# 第 2 轮复验

在仓库根目录用 Node.js 运行以下命令。无需另装依赖。

```sh
node 全程阶段/codex/round2-refine.cjs
node 全程阶段/codex/round2.cjs
node verify.cjs --json 全程阶段/private/codex/round2-codex.json
```

第一条命令从本轮自行生成的 round2-base.json 重放 66,983 分样本，检查三次调整后的分数、余粮和跳步，逐字比对 round2-seed.json。第二条分别执行单格和自动寻路合并版，比较每日资源、占领日和终局，重载存档，并与提交的 JSON 逐字比对。第三条由公共工具独立验分。整季看顶层 ok 和 same。旧八卦阶段的子检查只统计前 10 天。

如需重建，依次给前两条命令加 --write，分别覆盖本轮种子和模拟器存档。默认不写文件。round2-audit.json 是第二条命令的输出。

基准样本来自本轮使用公开算法包从空白图运行的结果。随机搜索不保证重复命中。保留基准样本和确定性调整代码，可脱离算法包复现这一轮从 66,983 到 67,013 的变化。
