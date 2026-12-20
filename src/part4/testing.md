# 测试与 CI

Rattle 的测试与验证紧密相连：测试本身也会被证明，测试文件有独立的规格/证明入口，IO 测试需要 `io` 子句。本章依据 `tests/runner/README.md`、`docs/REFERENCE.md` 与仓库测试结构整理。

## 基本写法

```rust
#[test]
fn name() {
    assert!(something());
}
```

- 测试通过条件：返回（不 panic）；
- 每个测试在**独立进程**中运行，因此一个 abort 或超时只影响该测试；
- `#[cfg(test)]` 标记只供测试使用的项；
- `stack/BUILD.bazel` 展示了 `rattle_test` 规则，它按顺序用 `bazel/run_tests.sh` 运行测试；
- 测试函数看作类似 `main`：**可以有返回值**，若返回 `Err` 或非零 `u8` 则失败；且不能被其他代码调用。在方言之外，返回 `Result` 的测试必须是 `#[unconfined]`。

### 属性

| 属性 | 作用 |
|---|---|
| `#[should_panic]` | 测试必须 panic（任意线程）才通过 |
| `#[should_panic(expected = "text")]` | panic 消息必须包含给定文本 |
| `#[ignore]` | 编译并验证，但不运行 |
| `#[cfg(test)]` | 仅测试使用的项 |

### 测试依赖

`test_deps` 列出只有测试使用的 crate；被测试 crate 的 `rattle_test` 需要相应设置（例如 `checked` 示例）。

## 测试也会被证明

- **每个带证明的 crate 构建都会验证测试及其辅助函数**（除非模块在 `unproved_tests` 中列出）；
- 测试有未定义行为或错误的 `ensures` 会让构建失败；
- 测试可执行文件也有 verdict，证明其安全；
- 测试允许 panic；在 crate 的 `#![total]` 或 `#![never_panics]` 下，需要写 `panics_only_if { ⊤ }`；
- 测试不能有 `ghost` 或 `spec` 子句，也不能有除 `requires io` 之外的 `requires`；如果测试有返回值，其 `ensures` 像 `main` 一样看到退出状态。

### 测试专用的规格与证明文件

| crate 规格/证明 | 测试专用 |
|---|---|
| `specs/Lib.antt` | `specs/ForTests.antt`（契约中称 `ForTests`） |
| `proofs/Lib.antt` | `proofs/ForTests.antt`（默认 tactic 仍留在 `Lib.antt`） |
| `Invariants.antt` 或 `Impls.antt` | `Invariants/ForTests.antt` 或 `Impls/ForTests.antt` |

- 普通构建会擦除测试，不读取 `ForTests.antt`；因此修改测试不会改变 crate 发布的内容或既有契约；
- 使用 `--tests` 时，相同步骤会构建第二个库，其定理再次覆盖整个 crate；`bazel/harness` 提供调用它的程序；
- `rattle_test` 会拒绝「改变其他项 MIR」的测试项，除非 crate 根是 `.rs` 文件；`check.sh` 测试这一点，需要沙箱。

### 不验证测试

- 在 crate 的 `unproved_tests` 中列出不验证的测试模块（嵌套模块写成 `a-b`）；
- 对应的 `rattle_test` 必须设 `proved = False`；
- 位于 `unproved` 模块或 crate 中的测试也需 `proved = False`；
- 这样的测试可能在有未定义行为的情况下通过，**务必在沙箱中运行**。

## 测试 IO 函数

只有带 `io` 子句的函数才能调用仅以 IO 为契约的函数。因此测试这类函数时，测试本身声明「允许任意 IO，且调用前没有系统调用」：

```rattle
#[test]
fn writes_it_all()
    requires io { [] ≡ io.old }
    always io { ⊤ }
{
    assert!(matches!(write_header(2, b"P6\n"), Ok(3)));
}
```

- 仍然需要证明被调用函数的 `requires io`；默认 tactic 通常能解决这些简单目标；
- 不能调用 unconfined 代码（例如 `println!`）；
- 这些测试获得独立的可执行文件，由 `auto` 证明每个测试的 `requires io`；因此是 `rattle_test` 拒绝错误的 `requires io`，而不是 crate 普通构建；
- 如果 crate 没有这类测试，就跳过该可执行文件的证明，除非它调用外部代码。

## 测试的限制与坑

- 在 unconfined crate 之外，`panic!` 与断言**没有消息**，因此 `should_panic(expected=...)` 无法匹配，`assert_eq!` 失败也不显示位置与值；
- 测试中的语法错误会让未证明 crate 的构建也失败，除非测试只在测试专用文件中；
- `.rt` 文件中 `#[cfg(test)]` 只能放在非宏调用项上；
- 相同头部的 impl 按顺序编号，测试中的 impl 必须排在 crate 自身之后；
- 在 unconfined crate 中 `assert!` 会打印，所以带 `io` 子句的测试不能用 `assert!`，应返回 `u8`；
- crate 根中的测试不能命名 `main`；
- `test_deps` 中的 crate 不能依赖被测试 crate，并且若被测试 crate 已验证则它也必须验证；被测试 crate 必须列出它的公理与逻辑，verdict 才会打印这些公理；
- 测试使用默认分配器，即使 crate 有 `#[global_allocator]`；
- 测试 harness 使用 `std`，因此不能运行 `std` 或其下层 crate 内的测试。

## 在仓库中运行测试

```sh
bazel test --define checked=off //...              # 测试 + 逻辑/标准库/示例证明（约 90 分钟 / 12 核）
bazel test //compiler:proved //compiler:verdicts   # 编译器自身证明（约 45 分钟 / 12 核）
bazel test //tests/runner/stack:stack_test         # 运行一个 crate 的 #[test]
```

资源建议：32 GiB 内存、100 GB 磁盘；测试运行的是未验证程序，建议在沙箱中运行。

## 为教程/项目设计 CI 的建议

### 文档 CI

本教程仓库的 CI 已包含：

```yaml
- uses: actions/checkout@v7.0.1
- uses: peaceiris/actions-mdbook@v2.0.0
  with:
    mdbook-version: "0.5.4"
- run: mdbook build
- uses: actions/upload-pages-artifact@v5.0.1
  with:
    path: ./book
- uses: actions/deploy-pages@v5.0.1
```

可在提交前加一个链接检查步骤（相对 Markdown 链接是否存在）和 `mdbook build`，防止坏链与配置错误进入 Pages。

### Rattle 代码 CI

- **验证优先**：运行 `bazel test --define checked=off //...` 或至少目标 crate 的构建/测试；不要只跑 `--unproved`；
- **保留退出码**：不要用管道隐藏失败；检查 Bazel 的退出状态；
- **缓存隔离**：不要与不可信任务共享 AnTT/Bazel 缓存；
- **沙箱运行测试**：测试是未验证程序；带 `unproved_tests`/`proved = False` 的测试尤其需要隔离；
- **记录公理与版本**：验证结论依赖公理列表与编译器提交；在 CI 日志中保存 `*.verdict.axioms` 与版本信息；
- **独立复查后端**：需要高保障时，按 `bootstrap/recheck/README.md` 用 AnTT 单独复查；
- **增量检查用于开发，完整构建用于门禁**：`NAME.dev` 允许空洞、不给完整 verdict，CI 必须运行完整构建/测试。

## 测试设计清单

- [ ] 测试是否在 `rattle_test` 中运行，且 crate 的 `deps`/`test_deps` 正确？
- [ ] 测试本身是否需要 `#[unconfined]`（如返回 `Result`）？
- [ ] 是否在 `unproved_tests` 中列出需要跳过的模块，并设 `proved = False`？
- [ ] 测试的规格/证明是否放在 `ForTests.antt` 等专用文件中？
- [ ] 测试 IO 函数时是否写了 `requires io` / `always io`？
- [ ] 是否有测试依赖 panic 消息（记住普通 crate 中无消息）？
- [ ] CI 是否运行完整构建/测试而不是 \`.dev\`？
- [ ] 是否有公理/形参/环境配置需要与测试规则共享？
