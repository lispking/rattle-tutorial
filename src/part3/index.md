# 验证与证明

这一部分从「会写代码」过渡到「会写契约和证明」。它既解释规则，也通过仓库中的真实 crate 展示完整证明长什么样。

- 契约子句、`ghost` 导入与各类属性（[契约详解](contracts.md)）；
- 类型不变式与 `Model`、`Slot`、`Seen`（[不变量与模型](invariants.md)）；
- 证明目标、`known`、tactic、空洞与默认 tactic（[证明写作入门](proofs.md)）；
- 循环不变量、终止性度量与 ghost 参数（[循环不变量与终止性](loops.md)）；
- IO 契约精读 `cat`（[IO 契约精读](io-contracts.md)）；
- 锁、线程与无死锁证明精读 `counter`（[并发与锁证明](concurrency-proofs.md)）；
- IEEE 浮点与 NaN 证明精读 `quadratic`（[浮点验证](floats-proof.md)）；
- 策略选择、引理组织与性能调优（[证明策略与引理组织](proof-patterns.md)）；
- 公理、前端与可信计算基（[公理与可信基础](trust.md)）。

每篇精读都建议对照仓库源文件阅读：先读 `specs/`，再读 `src/` 的契约，最后按需读 `proofs/`。
