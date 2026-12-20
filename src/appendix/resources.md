# 延伸阅读

以下路径均位于 Rattle 仓库（`rattle/` 或同级目录）中，建议按需查阅。

## 语言与工具文档

| 路径 | 内容 |
|---|---|
| `rattle/docs/GUIDE.md` | 官方指南：从 crate 结构到语言特性与限制 |
| `rattle/docs/REFERENCE.md` | 语言参考：契约、证明、规则与边界情况 |
| `rattle/docs/BY_HAND.md` | 手写证明（分离逻辑）完整教程 |
| `rattle/docs/MACROS.md` | 宏的规则与限制 |
| `rattle/docs/THREAT_MODEL.md` | 威胁模型摘要 |
| `rattle/docs/THREAT_MODEL_DETAILS.md` | 可信基与已知缺口的详细列表 |
| `rattle/docs/sources.md` | AnTT 的设计来源与相关论文 |
| `rattle/README.md` | 编译器构建、测试、布局与自举说明 |
| `rattle/RELATED_WORK.md` | 相关研究脉络 |

## AnTT 与证明

| 路径 | 内容 |
|---|---|
| `antt/docs/primer.md` | AnTT 语言入门 |
| `rattle/compiler/proving/statements/README.md` | 契约子句与 limit、prelude、隐藏部分、读契约记号 |
| `rattle/compiler/proving/derivation/README.md` | 证明生成、默认 tactic 与手写证明的边界 |
| `rattle/compiler/proving/proof-terms/README.md` | 证明项生成与不支持的代码 |
| `rattle/compiler/proving/derivation/README.md#answers` | 默认 tactic 配置 |
| `rattle/logic/assembly/README.md` | 内联汇编的验证 |
| `rattle/bootstrap/recheck/README.md` | 仅用 AnTT 复查后端证明 |

## 标准库与编译器内部

| 路径 | 内容 |
|---|---|
| `rattle/library/core/README.md` | `core` 类型、`#reading-a-contract` 记号说明 |
| `rattle/library/std/README.md` | `std` 类型、线程与锁、IO 引理 |
| `rattle/compiler/borrowck/README.md` | 借用检查器与边界情况 |
| `rattle/compiler/backend/refinement/README.md` | 后端定理与程序语义保持 |
| `rattle/compiler/backend/abi/ffi/README.md` | FFI 规则 |
| `rattle/library/core/src/algebra.rt` | ghost 状态代数与 channel 示例 |

## 示例与测试

| 路径 | 内容 |
|---|---|
| `rattle/tests/dialect/README.md` | Rust 方言的完整规则与示例表 |
| `rattle/tests/first_programs/README.md` | 入门示例集说明 |
| `rattle/tests/programs/README.md` | 进阶验证程序总览（证明什么、必须不证明什么） |
| `rattle/tests/programs/separate/a/` | `max` 示例的完整 crate（`src/`、`specs/`、`proofs/`） |
| `rattle/tests/programs/vec/` | 向量实现、unsafe、泛型与终止性证明 |
| `rattle/tests/programs/cat/` | IO 契约示例 |
| `rattle/tests/programs/cancel/` | 异步与取消契约 |
| `rattle/tests/programs/by_hand/` | 手写证明示例（包括 slots） |
| `rattle/tests/outside/` | 从独立 Bazel 模块使用 Rattle |
| `rattle/examples/exprc/README.md` | 已验证的小型编译器 |
| `rattle/examples/zlib/README.md` | 已验证的 zlib |
| `rattle/examples/ray_tracer/README.md` | 已验证的光线追踪器 |

## 如何继续学习

1. 在本地构建编译器，运行 `tests/first_programs` 中的几个程序，熟悉构建输出。
2. 精读 `tests/programs/separate/a`，对照本教程的[第一个契约与证明](../part1/first-contract.md)。
3. 阅读 `tests/programs/cat`，尝试理解 IO 契约与 `std` 的 IO 引理。
4. 选择一个 `tests/programs` 中的程序，先读 `main` 的契约，再读 `specs/` 与证明。
5. 如果你对形式化基础感兴趣，再阅读 AnTT primer 和 Rattle 的程序逻辑文档。

Rattle 是研究预览版，可信基与假设的完整说明始终以仓库中的版本为准。
