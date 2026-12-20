# 实战精读

这一部分通过上游仓库中的完整程序，把前面学到的语言与验证知识串起来。每个案例都先给出源码与契约，再解释证明结构与关键经验。

## 案例地图

| 章节 | 程序 | 重点 |
|---|---|---|
| [词频统计](word-frequency.md) | `tests/first_programs/word_frequency` | Rust 方言、无契约安全证、如何扩展为功能规格 |
| [银行账户](bank.md) | `tests/first_programs/bank` | 错误处理、`Result`/`?`、业务规约设计 |
| [Vec 实现](vec.md) | `tests/programs/vec` | 泛型、`unsafe` 原始指针、`Owns`、`Clone`/`Drop`、跨 crate 递归 |
| [异步取消](cancel.md) | `tests/programs/cancel` | 手写 `Future`、pinning、`async fn`、`canceled` 契约 |
| [手写证明与 Slots](slots.md) | `tests/programs/by_hand/*`、`operations` | 分离逻辑、`Slot`/`Slots`、原子不变量、`Owns` |
| [更多示例与代码地图](more-examples.md) | 全仓库示例 | `first_programs` 全览、`tests/programs` 索引、`examples` 大型项目 |
| [练习与参考答案](exercises.md) | 综合练习 | 从改写小函数到排查证明失败 |

另一组案例在验证部分已有独立精读章节：

- [IO 契约精读：cat](../part3/io-contracts.md)
- [并发与锁证明：counter](../part3/concurrency-proofs.md)
- [浮点验证：quadratic](../part3/floats-proof.md)

## 阅读方法

阅读示例时，请始终区分两件事：

- **验证保证了什么**：对于方言程序是内存安全；对于带契约的普通 Rattle 是 `requires` 成立时 `ensures`、`total`、`never_panics`、`io`、`canceled` 等契约/标记成立；
- **没有证明什么**：没有功能契约的代码可能 panic、死循环或输出错误结果；使用公理、FFI 或未证明模块时，结论受相应信任假设限制。

建议每个案例按以下顺序读：

1. 读规格（`specs/` 或 README 的数学定义）；
2. 读源码契约与实现；
3. 对照构建目标理解证明文件；
4. 问自己：如果删掉某个前提/不变量，证明为什么失败？
5. 尝试小改动（新增方法、加强契约、减少缓冲区大小）并跑一次构建。

结合[练习与参考答案](exercises.md)动脑动手，效果更好。
