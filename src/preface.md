# 前言

欢迎来到《Rattle 教程》。

Rattle 是一门类 Rust 的依赖类型语言（dependently-typed language）。它的目标很直接：让通用系统程序从源码、契约、证明一路可信到最终可执行文件的字节。你会用 Rust 风格的语法写代码，用 `requires` / `ensures` 写契约，再用 AnTT（一个类似 Agda、Lean 的证明助手）证明代码确实满足契约。

如果你熟悉 Rust，学习 Rattle 的第一感受会是「语法几乎一样，但编译器会向你要证明」：

```rust
#[total]
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
{
    if x < y { y } else { x }
}
```

这段代码声明：对于任意两个 `u8`，返回两个数中较大的那个。Rattle 不只在运行时测试它，而是要求编译通过之前，证明这个 `ensures` 成立。

## 本教程写给谁

- 会写 Rust，想了解 Rattle 的语言特性与验证方式；
- 对形式化验证、程序逻辑、依赖类型感兴趣，但不想一开始就啃完整个参考手册；
- 需要快速上手 Rattle 项目、读得懂契约与证明、能跑通示例的工程师。

你不必预先掌握 AnTT。教程会在需要时解释出现的 AnTT 语法；更系统的 AnTT 学习可以配合它的 primer 阅读。

## 怎么读

建议按顺序阅读前三部分：

1. **入门**：认识 Rattle、准备环境、从 Rust 方言写出第一个被证明安全的程序、写第一个契约与证明。
2. **语言基础**：所有权、线性类型、证明义务、数据类型、泛型、异步、线程、SIMD 与 unsafe。
3. **验证与证明**：契约细节、不变量与模型、证明目标与 tactic、循环不变量、公理与可信基础。
4. **实战与附录**：完整示例分析、命令速查、语言限制与术语表。

读代码时请留意：Rattle 的文档和示例都建立在「安全」与「正确」的区分上。没有契约的证明通常只说明程序没有未定义行为（不会越界、不会释放后使用等），并不说明它不会 panic、死循环或算错答案；`ensures` 才承担功能正确性。

## 关于 Rattle 的现状

Rattle 当前是研究预览版（research preview），不提供维护，也不接受外部贡献。它尚未经过安全审计，不应用于生产部署，也不应用于验证不受信任或恶意代码。教程中描述的语言特性、标准库和工具链以仓库中的源码与文档为准，未来可能变化。

## 约定与来源

- 教程中的 Rattle 代码使用 `rust` 代码块高亮；AnTT 规格与证明使用 `text` 代码块。
- Rattle 上游源码仓库：<https://github.com/anthropics/rattle>。教程中的 `rattle/`、`antt/`、`x86-model/` 路径均相对该仓库；本地的源码构建与环境准备步骤见[搭建环境](part1/setup.md#获取-rattle-源码)。
- 示例和事实主要整理自 Rattle 仓库的 `docs/GUIDE.md`、`docs/REFERENCE.md`、`tests/first_programs/`、`tests/programs/README.md` 等文件。
- 引自 Rattle 仓库的代码示例版权归 Anthropic PBC 所有，遵循 Apache License 2.0。
- 本教程仓库以 MIT License 发布。

Rattle 仍在快速演进。遇到与你手头编译器不一致的地方，请优先相信编译器输出：它通常会把缺失的目标、已知事实和需要证明的内容一起打印出来。

准备就绪后，从[认识 Rattle](part1/intro.md)开始。
