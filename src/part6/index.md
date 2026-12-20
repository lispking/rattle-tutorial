# 语言与实现参考

前面的章节按学习顺序讲解了 Rattle，这一部分充当**参考手册**：按主题系统整理语法细节、类型规则、证明系统、标准库边界、Rust 方言、Bazel 规则、工具链与 AnTT 高级用法。遇到具体问题时直接查这里，并把本章末尾的“上游依据”当作最终权威。

## 参考章节

| 章节 | 内容 |
|---|---|
| [词法、模块与条件编译](lexical-modules.md) | 文件类型、模块解析、标识符与字面量、属性、`cfg`/`cfg_attr`、edition 与设置 |
| [类型、表达式与模式](types-expressions.md) | 全部类型与形式、布局与大小、运算符证明义务、常量/静态、控制流、模式、闭包与约束 |
| [Trait、泛型与借用检查](traits-borrowck.md) | Trait 与 ghost 成员、标准 Trait 法则、派生规则、方法查找、路径敏感借用、生命周期与 Pin |
| [FFI、ABI 与内联汇编](ffi-assembly.md) | C/Rust 外部函数、`extern "Rattle"`、导出库、链接与公理、`asm fn` 契约 |
| [证明系统参考](proof-system.md) | 目标生成、契约子句全集、默认 tactic、证明项边界、手写分离逻辑、公理与可信基 |
| [标准库 API 参考](stdlib-api.md) | `core` / `alloc` / `std` 模块地图、契约与未证明清单、迭代器/格式化/IO/线程/集合 |
| [方言、Bazel 与工具参考](dialect-bazel-tooling.md) | Rust 方言设置表、`.rs` 限制、规则属性、命令行与各工具 |
| [AnTT 深度参考](antt-reference.md) | 语言、宇宙与隐式、记录/数据/递归、路径与层级、tactic、错误与陷阱 |

## 阅读约定

- 路径 `rattle/...` 相对上游仓库 <https://github.com/anthropics/rattle> 的 `rattle/` 子目录；`antt/...` 相对仓库根。
- **语法仍是研究预览版**，以编译器打印的目标与 `rattle --help` 为准。
- 代码 / 规格中的数学记号见[契约记号基础](../part1/contract-notation.md)与[AnTT 快速入门](../part1/antt-basics.md)。
- 需要“为什么”与精读示例时回到第 1–5 部分；本部分追求“是什么、边界在哪、怎么查”。

## 上游依据

- `rattle/docs/REFERENCE.md`、`rattle/docs/GUIDE.md`：语言与契约主参考。
- `rattle/tests/dialect/README.md`：Rust 方言完整规则与限制。
- `rattle/docs/BY_HAND.md`：手写分离逻辑证明。
- `rattle/docs/MACROS.md`：宏与契约。
- `rattle/library/core/README.md`、`library/std/README.md`：标准库契约与未证明清单。
- `rattle/compiler/proving/{statements,derivation,proof-terms}/README.md`：证明生成与契约生成内部说明。
- `rattle/compiler/backend/abi/ffi/README.md`、`rattle/logic/assembly/README.md`：FFI 与汇编。
- `rattle/tests/runner/README.md`：测试与 harness。
- `antt/docs/primer*.md`：AnTT 语言、目标、策略、陷阱与立方类型。
