# Crate 与 Bazel 规则

Rattle 用 Bazel 组织与构建 crate。本章介绍 crate 目录约定、规则类型、常用属性以及如何从独立模块使用 Rattle。

## Crate 目录约定

```text
my_crate/
├── BUILD.bazel
├── src/
│   ├── lib.rt          # 库根（或 main.rt 作为可执行入口）
│   └── other.rs        # 可选的 Rust 方言文件
├── specs/
│   ├── Lib.antt        # 规格入口
│   └── Topic.antt
├── proofs/
│   ├── Lib.antt        # 证明入口
│   ├── Invariants.antt # 循环不变量、度量、ghost 参数
│   └── Topic.antt
├── lemmas/             # 可选：供其他 crate 导入的引理
└── BUILD.bazel
```

- 一个 Bazel 包内默认只有一份 `src/`、`specs/`、`proofs/`；因此同一份「带证明的库 + 二进制驱动」通常放在两个目录。
- crate 名来自规则 `name` 的第一个 `.` 之前部分，例如 `name = "program.o3"` 的 crate 名仍是 `program`。
- `specs/`、`proofs/`、`lemmas/` 中，子文件夹 `NAME` 需要在旁边有 `NAME.antt`，并用 `pub mod` 列出其中的文件；`proofs/Invariants.antt` 不需要这样的 `mod` 行。
- 契约中写 `specs.name` 只能引用 `specs/Lib.antt` 导出的名字；其他文件通过完整路径或 `pub use`/`pub from ... use ...` 暴露。

<figure class="diagram">
  <img src="../images/crate-layout.svg" alt="动画图解：src 写代码与契约，specs 提供数学词汇，proofs 填证明，BUILD 定义规则，编译器生成目标，AnTT 检查得到 verdict">
  <figcaption>图：一个 crate 中 <code>src/</code>、<code>specs/</code>、<code>proofs/</code>、<code>BUILD.bazel</code> 的关系。流动小点表示编译与检查路径。</figcaption>
</figure>

## 常见规则类型

| 规则 | 用途 |
|---|---|
| `rattle_library` | 带契约与证明的库 |
| `rattle_binary` | 可执行程序（可以有 `main`） |
| `rattle_test` | 运行 crate 的 `#[test]` 函数 |
| `rattle_logic` | 提供可被规格/证明导入的 AnTT 库（需设置 `visibility`） |

基本写法：

```python
load("@rattle//bazel:rules.bzl", "rattle_binary")

rattle_binary(
    name = "program",
    deps = ["@rattle//library/std"],
)
```

在仓库内部通常写 `load("//bazel:rules.bzl", "rattle_library")` 与 `//library/std`；独立 Bazel 模块中使用 `@rattle//...` 标签，并复制 `.bazelversion`，全局选项写成 `--@rattle//bazel:max_type_depth`。可参考 `tests/outside` 的结构：一个包含 `MODULE.bazel`、`BUILD.bazel`、`src/` 的独立模块。

## 规则属性速查

| 属性 | 作用 |
|---|---|
| `deps` | 依赖的 crate；它们必须是已验证的（除非也是 unproved） |
| `test_deps` | 仅测试使用的 crate |
| `o3 = True` | 优化构建 |
| `whole_program = True` | 与 `o3` 一起，把整个程序作为整体优化（可能更快） |
| `profile` | 与 `o3` 一起，指定上次测量得到的 profile 文件指导优化 |
| `fuel` | dev 构建的优化预算；`fuel = 0` 关闭内联（也便于调试） |
| `stack_size` | 栈大小（字节），当 `ulimit -s` 过大时使用；被外部代码调用的库忽略 `ulimit -s` |
| `processor` | `asm fn` 运行时使用的处理器；verdict 只在该处理器上成立 |
| `const_eval = True` | 常量/静态变量调用其他 crate 的 `const fn` 或需要其他 crate 类型布局时设置；`thread_local!` 也需要 |
| `crate_edition` / `crate_features` / `crate_env` / `debug_assertions` | 控制 `.rs` 文件的 edition、`cfg(feature)`、`env!` 值与 `debug_assertions`；验证结论只覆盖所选配置 |
| `proved = False` | 跳过该规则（及其依赖）的证明；验证过的 crate 不能依赖它；**不做任何保证** |
| `unproved` | 列出某个 crate 的模块，其定理不覆盖这些模块（但其他模块用到的部分仍需证明）；程序运行时需要这些模块则没有 verdict |
| `unproved_tests` | 列出不验证的测试模块（嵌套用 `a-b` 表示）；对应的 `rattle_test` 需要 `proved = False` |
| `axioms` | 允许使用的公理，例如 `["Prim.Axiom.lem", "Prim.Axiom.ac"]` |
| `logic` | 指定 `rattle_logic` 目标；导入外部 AnTT 库时使用 |
| `sliced = True` | 每个 verdict 只取程序可达的项，适合大型库 |
| `large` / `proof_megabytes` | 为证明步骤预留更多内存 |
| `threads` | 每个证明步骤使用的线程数，大型 crate 可提高 |
| `table_space` | 泛型/dyn 表预留的地址空间大小（默认 256 MiB） |
| `visibility` | 对 `rattle_logic` 等需要显式可见性的规则设置 |

更完整的属性列表见 `bazel/rules.bzl`、`bazel/proofs.bzl` 和 `docs/REFERENCE.md`。

## 验证时机与产物

一次带证明的构建都会：

1. 重新验证 crate（包括 `#[test]` 函数，除非列在 `unproved_tests`）；
2. 检查所有契约与证明，除非 `proved = False`；
3. 成功后产出 `NAME.verdict` 与可执行文件 `bazel-bin/PACKAGE/NAME`；O3 规则产出 `NAME.o3`（符合规则命名）。

注意：

- 验证通过时通常不打印内容；有公理时会在 verdict 中列出公理名称/类型，并写入 `NAME.verdict.axioms`；
- 失败构建不会删除旧的产物，因此**判断成功与否必须看 Bazel 退出码**；
- `.verdict` 可以用于测试/运行，但请记住它链接了 AnTT 与 musl，本身未被验证。

## 增量开发与调试目标

```sh
bazel run //PACKAGE:NAME.dev                       # 增量检查，允许空洞
bazel run //PACKAGE:NAME.dev -- --only PREFIX      # 只检查匹配前缀的函数
bazel run //PACKAGE:NAME.tests.dev                 # 测试的增量检查
```

- `.dev` 只重新检查变化部分，不提供完整 verdict；最终仍需正常构建；
- `--only PREFIX` 按名称过滤目标；
- 编写证明时用 `.dev` 快速看目标，最终用完整构建确认。

## 独立模块中使用 Rattle

参考 `tests/outside`：

1. 在自己的 Bazel 模块中复制仓库的 `.bazelversion`；
2. 用 `@rattle//library/std` 等标签引用 Rattle 的库；
3. 用 `--@rattle//bazel:max_type_depth` 等形式引用 Rattle 的选项；
4. 每个模块会重新检查逻辑与标准库证明；
5. 若导入额外 AnTT 逻辑库，使用 `rattle_logic` 并正确设置 `visibility`、`logic` 与 `axioms` 的传递。

## 目标与 `const_eval`

- crate 根可以声明 `#![targets("x86_64-linux")]` 指定支持目标；目前唯一目标就是该目标。没有这行时仍能为它构建，但证明目标要对付 32 位 `usize` 的情形。
- 每个依赖的 crate 都必须支持同一目标集合。
- 常量/静态变量调用库函数、`thread_local!`、依赖布局等需要 `const_eval = True`；否则编译器可能把它们当运行时求值并在证明中出现额外目标或错误。

## 规则设计检查清单

- [ ] crate 名与规则名符合标识符规则（不含 `.` 以外奇怪字符；避免关键字）？
- [ ] 库与二进制是否放在各自 Bazel 包，避免共享 `src/`？
- [ ] `deps` 中的 crate 是否都已验证，且都支持目标？
- [ ] 是否需要 `const_eval`、`crate_env`、`crate_features`、`crate_edition`？
- [ ] 是否列出了正确的 `axioms`，并且所有上层 crate 也列出相同公理？
- [ ] 是否需要 `unproved` / `unproved_tests`？若需要，是否在安全隔离环境运行？
- [ ] 是否需要 `o3`、`whole_program`、`profile` 或调低 `fuel`？
- [ ] 大型 crate 是否需要 `sliced`、`large`、`proof_megabytes`、`threads`？
- [ ] `asm fn` 是否声明了 `processor`？
- [ ] 独立模块是否正确写了 `visibility` 与 `logic`？
