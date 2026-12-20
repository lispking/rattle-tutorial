# 图解索引

本教程的核心难点配有静态或动画 SVG 图解。下面按术语与章节汇总，方便查漏补缺。

| 图解 | 对应术语 / 难点 | 所在章节 |
|---|---|---|
| 验证流水线 | 契约 → 目标 → 证明 → AnTT → verdict | [第一个契约与证明](../part1/first-contract.md) |
| 所有权移动（动画） | move、use after move、Copy | [所有权与借用](../part2/ownership.md) |
| 借用规则 | `&T` 共享借用、`&mut T` 独占借用 | [所有权与借用](../part2/ownership.md) |
| old / new / Seen（动画） | `&mut` 前后值、`x.now`、历史快照 | [所有权与借用](../part2/ownership.md) |
| 线性 / Drop / Copy（动画） | 值离开作用域时的三种行为 | [线性类型、Drop 与 Copy](../part2/linear-types.md) |
| Pin 自引用（动画） | `&pin mut`、自引用 future | [闭包、异步与 Pin](../part2/async-pin.md) |
| 异步轮询与取消（动画） | `Pending` / `Ready`、`canceled` | [闭包、异步与 Pin](../part2/async-pin.md)、[异步取消](../part5/cancel.md) |
| 契约子句（动画） | `requires` / `ensures` 的方向 | [契约详解](../part3/contracts.md) |
| 效果与终止标记（动画） | `total` / `never_panics` / `unconfined` / `partial` | [契约详解](../part3/contracts.md) |
| Model 与不变量（动画） | 字段、ghost、`Model`、数学值 | [不变量与模型](../part3/invariants.md) |
| Slot 部分初始化（动画） | `Slot<T>`、`len`、`packed` | [不变量与模型](../part3/invariants.md) |
| 循环不变量与度量（动画） | init / preserved / returns / measure | [循环不变量与终止性](../part3/loops.md) |
| IO 系统调用日志（动画） | `io.old`、`io.new`、`always io` | [IO 契约精读：cat](../part3/io-contracts.md) |
| 浮点证明义务（动画） | `f64` 非 NaN 目标、`MaybeNan` | [浮点验证：quadratic](../part3/floats-proof.md) |
| 可信计算基 | 前端、AnTT 实现、x86/Linux 模型与假设 | [公理与可信基础](../part3/trust.md) |
| 锁层级 | `lock_limit`、`join`、无死锁 | [并发与锁证明：counter](../part3/concurrency-proofs.md) |
| crate 布局（动画） | `src/`、`specs/`、`proofs/`、`BUILD` | [Crate 与 Bazel 规则](../part4/bazel.md) |
| Owns 与手写证明资源（动画） | `Owns`、`owned/lent/pinned`、`room/points/own` | [手写证明与 Slots](../part5/slots.md) |

> 提示：图解进入视口后自动播放一次；鼠标悬停、键盘聚焦、切到其他标签页或滚出屏幕时会暂停，离开后继续。若阅读器不支持 JavaScript 或动画，静态 SVG 与图注仍完整说明了解图顺序。

## 如何播放

- 底部控制条：播放/暂停、上一步、下一步，或直接点击步骤编号；舞台底部细条显示当前步骤的停留进度。
- 键盘：`←` / `→` 切换步骤，`Home` / `End` 跳到首尾，`空格` 播放或暂停，`R` 重播。
- 流程类图解（如验证流水线、借用规则）保持流动小点动画，步骤只移动聚光区域；状态类图解（如所有权移动、Slot、`io` 日志）会在步骤间平滑过渡并定格到对应状态。
- 系统开启“减少动态效果”（`prefers-reduced-motion`）时，自动关闭动画与自动播放，仅保留即时的手动切换步骤。
