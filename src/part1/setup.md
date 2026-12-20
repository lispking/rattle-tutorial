# 搭建环境

这一章介绍如何构建和运行 Rattle。阅读本教程本身不需要安装编译器，但动手运行示例会帮助你理解构建输出、证明目标和验证时机。

## 获取 Rattle 源码

Rattle 的源码托管在 GitHub 上游仓库：

```text
https://github.com/anthropics/rattle
```

克隆并进入仓库：

```sh
git clone https://github.com/anthropics/rattle.git
cd rattle
```

仓库顶层包含三个主要部分：

| 目录 | 内容 |
|---|---|
| `rattle/` | Rattle 语言本身：编译器、程序逻辑、标准库与示例 |
| `antt/` | AnTT 证明助手，契约与证明的检查器 |
| `x86-model/` | x86 处理器与 Linux 进程的形式化模型 |

本教程中的 `rattle/` 相对路径（如 `rattle/docs/GUIDE.md`、`tests/first_programs/`）都指克隆后仓库里的 `rattle/` 子目录；实际构建时也要先进入这个目录：

```sh
cd rattle/rattle
```

> 如果你已经有 Rattle 源码，请确认所在的提交或分支；Rattle 是研究预览版，语言、契约语法和工具链可能随提交变化。教程内容以仓库中的文档与源码整理而成，遇到差异时以你实际源码和编译器输出为准。

## 两种构建方式

Rattle 提供两条路径：

| 方式 | 作用 | 代价 | 保证 |
|---|---|---|---|
| 完整构建（带证明） | 正常编译 crate，并验证所有契约与证明 | 首次自举 4–6 小时，占用大量内存和磁盘 | 构建通过意味着证明检查通过 |
| 跳过证明（`--unproved`） | 快速迭代，跳过所有证明 | 快得多，不需要 Bazel | **没有任何保证**，即便是安全代码也可能破坏内存 |

学习阶段如果只想运行程序，可以先使用 `--unproved`；但理解验证流程必须使用带证明的构建。

## 完整构建的前提

你需要一台 **x86-64 Linux** 机器，具备：

- AVX2 指令集支持；
- 至少 16 GiB 内存、约 10 GB 磁盘空间；
- 网络访问；
- `gcc`；
- 已安装为 `bazel` 的 [Bazelisk](https://bazel.build/install/bazelisk)。

**从源码自举**编译器时要求更高：需要 [rustup](https://rustup.rs)、网络、Bash 4.4 或更高版本、GNU 命令行工具（coreutils 8.31 或更高），以及同级的 `x86-model` 目录。自举需要约 32 GiB 内存，在 12 核机器上耗时 4–6 小时。

## 从源码构建

在仓库的 `rattle/` 目录中运行：

```sh
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh
```

构建过程：

1. Cargo 构建 AnTT；
2. 用 AnTT 构建第一个 Rattle 编译器；
3. 编译器用自己重新构建多次，最后两次 O3 构建必须逐字节一致。

结果位于 `build/rattle`。正常运行期间可能长达一小时没有输出，并会打印一条无害提示，说明有些函数没有被编译。修改编译器或逻辑后，可以用已有编译器增量重建，12 核机器上约 45 分钟：

```sh
./bootstrap.sh build/rattle
```

## 运行第一个示例

回到 `rattle/` 目录，运行仓库自带的 `cat` 程序：

```sh
echo hello | bazel run //tests/programs/cat
```

这会证明一个复制输入的程序，然后运行它。再试一个 crate 的 `#[test]` 函数：

```sh
bazel test //tests/runner/stack:stack_test
```

第一次构建会检查程序逻辑和标准库，在 12 核机器上约需 5 分钟。

如何在自己的 Bazel 模块中使用 Rattle，可以参考 `tests/outside`。

## 跳过证明的快速构建

`rattle build --unproved` 跳过所有证明，是最快的迭代方式：

```sh
bazel build --output_groups=code //library/{core,os,access,heap,global,alloc,std}
build/rattle build --unproved --crate-name bank --output build/bank \
    --library-crates core,os,access,heap,global,alloc,std \
    $(for c in core os access heap global alloc std; do echo $c=bazel-bin/library/$c/$c.rti; done) \
    bank=tests/first_programs/bank/src/main.rt,core,std
build/bank
```

注意：Rattle 对 `--unproved` 构建不做任何保证，安全代码也可能损坏内存。

## 迭代与调试

完整构建会在每次编辑后重新验证整个 crate。仓库提供几种加速方式：

- **增量检查**：`bazel run //PACKAGE:NAME.dev` 只重新检查变化的部分；追加 `-- --only PREFIX` 可以只检查特定函数。它不给出完整验证结论，最终仍需要一次正常构建。
- **跳过某个 crate 的证明**：在 Bazel 规则中设置 `proved = False`，会跳过它及其依赖的证明；已经验证的 crate 不能依赖它。
- **无需 Bazel 的迭代**：`rattle build --unproved` 支持 `--incremental` 和 `--watch`。
- **查看未完成目标**：在证明里写 `?`，构建会打印该位置需要证明的内容。

关于 `.dev`、`.tests.dev` 和证明文件的更多细节，见[证明写作入门](../part3/proofs.md)。

## 构建与测试全量检查

仓库建议在沙箱中运行测试，因为测试运行的是未验证程序。在 12 核机器上大致需要：

```sh
bazel test --define checked=off //...              # 测试，以及逻辑、标准库和示例的证明
bazel test //compiler:proved //compiler:verdicts   # 编译器自身的证明
```

前者约 90 分钟，后者约 45 分钟，建议准备 32 GiB 内存和 100 GB 磁盘。`rattle` 可执行文件会自己检查这些证明，但它链接了 AnTT 和 musl，本身未被验证；后端证明可以用 AnTT 单独复查：

```sh
bazel run @antt_src//:antt
```

具体用参见 `bootstrap/recheck/README.md`。

## 本教程接下来做什么

没有条件构建也没关系：后续章节会解释命令、代码和构建输出。如果你准备好动手，下一章从最容易上手的 Rust 方言开始；否则也可以直接阅读[从 Rust 方言起步](rust-dialect.md)。

## 一个最小 crate 的完整结构

理解构建流程的最好方式是看一个最小 crate。Rattle 的 crate 目录约定为：

```text
my_crate/
├── BUILD.bazel
├── src/
│   └── lib.rt          # 或 main.rt
├── specs/
│   └── Lib.antt
└── proofs/
    └── Lib.antt
```

Bazel 文件使用仓库提供的规则：

```python
load("@rattle//bazel:rules.bzl", "rattle_library")

rattle_library(
    name = "a",
)
```

说明：

- `name` 也是 crate 名，必须是合法标识符且不是关键字；crate 的根是 `src/main.rt`（二进制）或 `src/lib.rt`（库）。
- 默认情况下，一个 Bazel 包内的规则使用该包的 `src/`、`specs/`、`proofs/`；因此同一份代码的「库 + 二进制」通常各占一个目录。
- 第二个规则如果针对同一份已证明源码（例如带 `o3 = True` 的构建），需要类似 `NAME.o3` 的名字。`name` 的第一个 `.` 之前部分才是 crate 名。
- 若 crate 使用 `thread_local!`，或常量/静态变量调用库（如 `AtomicUsize::new(0)`），需要在规则中加 `const_eval = True`。

## 构建时会发生什么

一次带证明的构建大致包含：

1. **解析与展开**：读取 `.rt` / `.rs` 文件，处理宏与方言脱糖。
2. **类型检查与借用检查**：证明内存安全的主体部分，并为契约生成证明目标。
3. **生成目标**：每个函数对应 `Rattle.CRATE.crate.needs` 中的记录类型，以及 `Invariants.antt` 提供的 `given`。
4. **检查证明**：在 AnTT 中检查 `proofs/` 与自动生成的证明；任何未完成目标都会失败。
5. **后端与链接**：将 MIR 降级并生成 `NAME.verdict` 与最终可执行文件。

构建成功的带证明构建通常没有任何输出。若使用了公理，验证结论会列出每个公理的名称与类型，并把列表写入 `NAME.verdict.axioms`。

### 构建产物与命名

| 产物 | 含义 |
|---|---|
| `NAME.verdict` | 已验证的可执行文件 |
| `bazel-bin/PACKAGE/NAME` | 该可执行文件的副本 |
| `NAME.o3` | 规则中开启 `o3 = True` 时的优化构建 |
| `NAME.dev` | 增量检查目标，只检查变化部分，不给出完整验证结论 |
| `NAME.tests.dev` | 测试的增量检查 |
| `NAME.verdict.axioms` | 本次验证使用的公理列表 |
| `NAME_harness.verdict.axioms` | 测试 harness 使用的公理列表 |

请始终依据 Bazel 的退出状态判断是否成功。失败构建后，旧的 `NAME.verdict` 和 `bazel-bin/PACKAGE/NAME` 可能仍然存在，不能被当作成功的证据。

## 没有编译器的日子：如何阅读构建输出

即使没有条件本机构建，知道输出结构也有帮助：

- `bazel run //PACKAGE:NAME.dev -- --only FUNC` 会打印该函数尚未完成的证明目标；目标包含上下文、当前已知事实、以及 `⊢` 后的目标命题。
- 失败时会指出哪个文件、哪个函数、哪个子句（例如 `returns`、`loop-x-init`、`write-written-requires`）没有证明。
- 证明文件的覆盖可以按函数拆分：你可以在 `proofs/Lib.antt` 里只写一部分函数，其余等待编译器生成？实际上编译器生成的证明与手写证明会合并；最稳妥的做法是先写 `?` 或开启默认 tactic，再逐个替换。
- 使用 `--only PREFIX` 时，名称以该前缀开头的目标才会被检查，适合在大型 crate 中定位某个函数。

## 开发循环建议

一个高效的迭代流程：

1. **先让程序跑起来**：用 Rust 方言编写或保留 `.rs` 文件，快速迭代，不写契约。
2. **逐步加契约**：把要证明的纯函数移入普通 Rattle 模块，添加 `#[derive(Drop)]`、`requires` / `ensures`，不要一次给整个 crate 加满契约。
3. **先看目标再写证明**：运行一次构建或 `.dev`，记录打印出的目标类型与已知事实。
4. **用 tactic 打通简单目标**：在 `proofs/Lib.antt` 里配置默认 tactic，先让 `grind_qf`、`auto` 处理等式、算术和分支。
5. **用 `?` 与 `{! e !}` 定位复杂目标**：不要盲目猜证明项；让检查器打印缺少的事实和类型。
6. **循环先写不变量**：为每个循环写出 `loop-<变量>` 不变量；需要终止性时补 `loop-<变量>-measure`。
7. **最后回到完整构建**：`.dev` 通过不代表完整验证；确认 `bazel build //PACKAGE:NAME` 或测试目标以 0 退出。

## 常见环境问题

- **`bazel` 不是 Bazelisk**：Rattle 需要 Bazelisk 提供的版本管理；先确认 `bazel --version` 工作正常。
- **Bash 版本过低**：自举脚本要求 Bash 4.4+；macOS 自带 Bash 3.2 不满足，需要在 Linux 上构建或安装新版 Bash。
- **Bash 与 GNU coreutils 缺失**：自举要求 GNU coreutils 8.31+。
- **内存/磁盘不足**：自举与全量测试分别需要 32 GiB / 100 GB 级别资源；低内存会导致链接或证明检查失败。
- **构建长时间无输出**：健康自举可能一小时没有输出；可查看进程与 CPU 使用率确认仍在运行。修改编译器后可用 `./bootstrap.sh build/rattle` 增量构建。
- **证明检查很慢**：可能是目标被复杂定义卡住；用 `--step-limit` 调高门槛，或把中间事实写成 `prove!` / `where` 引理。看 `slow-checks.md` 与编译器 proving 文档。
- **`ResourceLimit`**：默认五千万步上限；先检查目标是需要计算还是需要引理重写，而不是直接无限调大上限。
- **在 Mac 或 Windows 上开发**：Rattle 目标仅支持 x86-64 Linux；可以在 Linux 容器或远程主机上构建，本教程站点本身可以在任何平台用 mdBook 构建。
