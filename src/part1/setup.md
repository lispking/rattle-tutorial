# 搭建环境

这一章介绍如何构建和运行 Rattle。阅读本教程本身不需要安装编译器，但动手运行示例会帮助你理解构建输出、证明目标和验证时机。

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
