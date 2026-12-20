# 公理与可信基础

验证的强大之处在于它明确告诉你「相信了什么」。Rattle 把公理、前端以及可执行环境的假设都摆在明面上。

## 公理

公理（axiom）是没有证明就被接受的事实。默认情况下，证明不能使用任何公理。如果需要经典数学，可以在 crate 的 Bazel 规则中允许：

```python
rattle_library(name = "shapes", axioms = ["Prim.Axiom.lem", "Prim.Axiom.ac"])
```

- `lem` 是排中律，只用于命题；
- `ac` 是选择公理，只用于集合；
- 依赖这个 crate 的所有 crate 都必须列出同样的公理；
- 验证程序时会打印每个公理的名称和类型，并写入 `NAME.verdict.axioms`（测试为 `NAME_harness.verdict.axioms`）；
- crate 不能声明自己的公理，但可以使用 AnTT 库中的公理，例如 `tests/prover/axioms/classical`；
- `rattle_logic` 需要列出其库使用或声明的公理；在命名块中的公理需要单独文件。

使用公理会改变验证结论所依赖的信任假设。细节见 `docs/THREAT_MODEL_DETAILS.md#with-axioms-in-proofs`。

## 可信计算基概览

验证结论不是「没有任何假设」。阅读 Rattle 的威胁模型时，请记住以下几层：

1. **前端是可信的**：Rattle 表面语言没有形式化语义，从源码到 MIR 的前端转换被信任为正确。前端本身被证明内存安全，但不保证翻译后的 MIR 与原意一致。
2. **AnTT 的实现目前未被验证**：自举过程依赖 AnTT，而 AnTT 的生产实现由 Rust 编写；Rattle 编译器静态链接 AnTT 与 musl，所以 `rattle` 可执行文件本身并未被验证。后端证明由 AnTT 单独复查。
3. **x86 与 Linux 模型是形式化的**：证明终止于 x86-64 处理器和 Linux 进程的模型上。模型与真实硬件的对应关系经过测试而非证明。
4. **环境假设未被运行时检查**：程序假定处理器和内核没有缺陷、没有调试器附加、没有其他进程（包括程序自身）通过 `/proc` 篡改内存等。完整的假设列表见 x86 模型 Linux 与处理器的 `CLAIM.md`。
5. **未证明的构建不作任何保证**：使用 `--unproved` 或 `proved = False` 构建的程序没有上述保证。
6. **构建与测试脚本面向可信输入**：`tools` 和 `tests` 下的脚本不应处理恶意输入；不要与不受信任的人或任务共享 AnTT 或 Bazel 的缓存。
7. **FFI 与汇编**：外部函数契约作为公理接受；内联汇编需要逐条验证其契约。

## 为什么这很重要

Rattle 的验证目标是支撑高性能通用程序的强正确性保证，同时保持较小的可信计算基。理解边界可以避免过度声称：

- 没有契约的验证只说明安全（无未定义行为），不说明程序满足功能规约；
- 通过已验证的构建说明证明检查通过，但仍受上述环境假设约束；
- 使用公理、外部函数或手写证明的代码需要单独审视它新增的信任。

## 延伸

- `docs/THREAT_MODEL.md`：威胁模型摘要；
- `docs/THREAT_MODEL_DETAILS.md`：详细枚举已知缺口；
- `bootstrap/recheck/README.md`：如何仅用 AnTT 复查后端证明；
- `antt/README.md#trusted-base`：AnTT 证明检查器的可信基础。

至此，验证部分的原理介绍完毕。接下来通过完整程序巩固所学。
