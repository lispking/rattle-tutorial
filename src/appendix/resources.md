# 延伸阅读

## 教程参考部分

- [语言与实现参考](../part6/index.md)：词法/模块、类型/表达式、Trait/借用、FFI/汇编、证明系统、标准库 API、方言/Bazel/工具与 AnTT 深度参考。

## 上游仓库与源码

- 上游源码仓库：<https://github.com/anthropics/rattle>
- 克隆与构建说明：先 `git clone https://github.com/anthropics/rattle.git`，再进入 `rattle/` 子目录参考 `rattle/README.md` 和本教程的[搭建环境](../part1/setup.md#获取-rattle-源码)。
- 样式约定：本教程中的 `rattle/...` 路径均相对于上游仓库的 `rattle/` 子目录；`antt/...` 相对仓库根目录。

## 语言与工具文档

以下路径均位于 Rattle 仓库（`rattle/` 或同级目录）中，建议按需查阅。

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

## 按目标选择阅读路径

| 目标 | 推荐顺序 |
|---|---|
| 只看懂 Rattle 代码 | 本教程第 1–2 部分 → `docs/GUIDE.md` → `tests/first_programs/` |
| 写契约与证明 | 第 3 部分 → `tests/programs/separate/a` → `compiler/proving/statements/README.md` → `antt/docs/primer.md` |
| 处理 unsafe/手写证明 | `docs/BY_HAND.md` → `tests/programs/operations` → `by_hand/{held,atomic,slots}` → `vec/vec/proofs` |
| 处理并发/异步 | `tests/programs/counter`、`mutex`、`dekker`、`levels`、`cancel`、`blocks` → `library/std/README.md` 线程与 IO 规则 |
| 处理数值/浮点 | `tests/programs/quadratic` → `library/core/README.md` Numbers → `specs/Numbers/Elementary.antt` |
| 写 IO/文件程序 | `tests/programs/cat`、`cat/vectored`、`cp`、`replace`、`save` → `library/std/README.md` IO/文件规则 |
| 工程与工具 | 本教程第 4 部分 → `docs/REFERENCE.md` → `bazel/rules.bzl` → `tools/*/README.md` → `tests/outside` |
| 理解验证可信基 | `docs/THREAT_MODEL.md`、`THREAT_MODEL_DETAILS.md`、`docs/soundness-*.md`、`bootstrap/recheck/README.md` → x86 模型 `CLAIM.md` |
| 研究编译器内部 | `compiler/borrowck/README.md`、`compiler/backend/refinement/README.md`、`compiler/proving/*/README.md`、`logic/` |

## 工具与测试补充

| 路径 | 内容 |
|---|---|
| `rattle/tools/format/README.md` | 格式化器：证明保证、限制、derive/skip 行为 |
| `rattle/tools/tracer/README.md` | tracer：探针、报告列、开销与限制 |
| `rattle/tools/frames/README.md`、`stack-depth/README.md`、`profile/README.md`、`float-constants/README.md` | O3 内联名恢复、栈深度、剖析、浮点常量工具 |
| `rattle/tests/runner/README.md` | 测试运行器：测试证明、ForTests 文件、IO 测试、限制 |
| `rattle/tests/outside` | 独立 Bazel 模块使用 Rattle 的示例 |
| `rattle/tests/programs/*/README.md` | 各示例/专题的额外说明 |
| `rattle/tests/programs/variants.sh`、`library_variants.sh` | 验证「应当失败」的反 예变体脚本 |
| `rattle/bootstrap/README.md` | 自举阶段与信任说明 |
| `rattle/library/core/specs/Lemmas/`、`library/std/specs/Lemmas/` | 引理库完整清单（见各自 README 表格） |
| `rattle/compiler/proving/statements/README.md` | 契约子句、prelude、limitems、隐藏部分、facts、module limit |
| `rattle/compiler/proving/derivation/README.md` | 证明生成、default tactic、手写证明边界 |
| `rattle/compiler/proving/proof-terms/README.md` | 证明项生成与不支持代码 |
| `rattle/compiler/backend/abi/tables/README.md` | 泛型/dyn 表与内存布局限制 |
| `rattle/logic/assembly/README.md` | 内联汇编契约与验证 |
| `antt/editors/` | Tree-sitter / TextMate 语法（编辑器支持） |
| `antt/crates/antt-ide`、`antt-lsp` | AnTT IDE/LSP crate |
| `antt/docs/primer-goals.md`、`primer-language.md`、`primer-tactics.md`、`primer-pitfalls.md`、`primer-cubes.md` | AnTT 细节（目标/语言/策略/陷阱/立方） |

## 文档生成与发布

| 资源 | 用途 |
|---|---|
| <https://rust-lang.github.io/mdBook/> | mdBook 官方文档（配置、主题、搜索、部署） |
| 本教程仓库 `.github/workflows/deploy.yml` | GitHub Pages 自动部署示例 |
| <https://lispking.github.io/rattle-tutorial/> | 本教程在线阅读地址 |
| <https://github.com/anthropics/rattle> | 上游源码与文档 |

## 如何继续学习

1. 在本地构建编译器，运行 `tests/first_programs` 中的几个程序，熟悉构建输出与 panic 行为。
2. 精读 `tests/programs/separate/a`，对照本教程的[第一个契约与证明](../part1/first-contract.md)与[AnTT 快速入门](../part1/antt-basics.md)。
3. 阅读 `tests/programs/cat`、`counter`、`quadratic`，分别掌握 IO、并发、浮点证明模式。
4. 选择一个 `tests/programs` 中的程序，先读 `main` 的契约，再读 `specs/` 与证明；对照 `tests/programs/README.md` 的反例，理解为什么删掉某前提会失败。
5. 做一遍[练习与参考答案](../part5/exercises.md)，再回到 `docs/REFERENCE.md` 查漏。
6. 如果你对形式化基础感兴趣，阅读 AnTT primer、Rattle 程序逻辑与 `logic/` 文档。

Rattle 是研究预览版，可信基与假设的完整说明始终以仓库中的版本为准。
