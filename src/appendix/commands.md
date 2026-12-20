# 命令速查

以下命令中的 `rattle/` 指上游仓库 <https://github.com/anthropics/rattle> 克隆后的 `rattle/` 子目录。

## 获取源码

```sh
git clone https://github.com/anthropics/rattle.git
cd rattle/rattle
```

## 构建编译器

```sh
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh                      # 完整自举
./bootstrap.sh build/rattle         # 用已有编译器增量重建（约 45 分钟 / 12 核）
```

## 运行与测试

```sh
echo hello | bazel run //tests/programs/cat        # 证明并运行程序
bazel test //tests/runner/stack:stack_test         # 运行一个 crate 的 #[test]
bazel run //tests/first_programs/word_frequency    # 运行入门示例
bazel run //tests/first_programs/bank
```

全量测试（建议在沙箱运行，约 90 分钟 + 45 分钟 / 12 核）：

```sh
bazel test --define checked=off //...              # 测试 + 逻辑、标准库、示例证明
bazel test //compiler:proved //compiler:verdicts   # 编译器自身证明
```

## 迭代与未完成证明

```sh
bazel run //PACKAGE:NAME.dev                       # 增量检查变化部分，允许空洞
bazel run //PACKAGE:NAME.dev -- --only PREFIX      # 只检查特定函数
bazel run //PACKAGE:NAME.tests.dev                 # 测试的增量检查
```

在 Bazel 规则中：

```python
rattle_binary(
    name = "program",
    deps = ["@rattle//library/std"],
    proved = False,          # 跳过证明（不做任何保证）
    # o3 = True,             # 优化构建
    # whole_program = True,  # 与 o3 一起，把整个程序作为整体优化
)
```

## 跳过证明的快速构建

```sh
bazel build --output_groups=code //library/{core,os,access,heap,global,alloc,std}
build/rattle build --unproved --crate-name bank --output build/bank \
    --library-crates core,os,access,heap,global,alloc,std \
    $(for c in core os access heap global alloc std; do echo $c=bazel-bin/library/$c/$c.rti; done) \
    bank=tests/first_programs/bank/src/main.rt,core,std
build/bank
```

`rattle build --unproved` 还支持 `--incremental`（交互式重复构建）与 `--watch`（文件变化自动重建）。

## 常用编译器选项

| 选项 | 作用 |
|---|---|
| `--max-type-depth N` | 设置类型嵌套深度上限（默认 128），Bazel 中为 `--//bazel:max_type_depth` |
| `--incremental` | 保持运行，按回车重建变化的可达部分 |
| `--watch` | 文件变化时重建 |
| `--fuel N` | 调低/关闭内联与优化预算；`--fuel 0` 便于调试 |
| `-O3` | 优化构建 |
| `--edition YEAR` | 指定 `.rs` 文件的 Rust edition（2015/2018/2021/2024） |

## 复查与文档工具

```sh
bazel build @antt_src//:antt       # 构建 antt 命令
bazel run @antt_src//:antt         # 用 AnTT 复查后端证明（见 bootstrap/recheck/README.md）
```

本教程仓库（`rattle-tutorial/`）：

```sh
mdbook serve --open                # 本地预览（默认 http://localhost:3000）
mdbook build                       # 构建到 book/
```

## 环境检查与依赖

```sh
git --version
bazel --version                     # 应为 Bazelisk
rustup --version                    # 自举需要
bash --version                      # 自举需要 Bash >= 4.4
gcc --version
mdbook --version                    # 文档 0.5.4
```

上游要求（回顾）：

- 运行/验证：x86-64 Linux、AVX2、16 GiB 内存、约 10 GB 磁盘、网络、`gcc`、Bazelisk；
- 源码自举：另需 rustup、32 GiB 内存、`x86-model`（同仓）、GNU coreutils 8.31+；12 核约 4–6 小时；
- 测试：建议 32 GiB 内存、100 GB 磁盘；在沙箱中运行未验证程序。

## AnTT 命令

```sh
antt check --allow-holes FILE     # 开发：检查单文件，允许空洞，打印目标
antt check src                    # 完成：检查整个库目录，无空洞/错误才退出 0
antt info FILE:LINE:COL           # 该位置的类型/空洞目标
antt type FILE NAME               # 定义 NAME 的类型
antt nf FILE NAME                 # NAME 的范式（可加 --proofs）
antt report FILE                  # 检查报告（JSON，含每个声明步数）
antt help                         # 所有默认值、缓存、限制与 verdict 说明
antt COMMAND --help
```

- 常见选项：`--goals`（目录检查时显示空洞目标）、`--step-limit N`（默认五千万步）、`--allow-holes`、`--proofs`（`nf` 保留证明）、`--no-cache`、`--checked-logic`（手工检查库公理时）；
- 检查 DIR 会数空洞并显示目标（`--goals`）；检查 FILE 只读该文件及其导入模块，**子模块错误不会被报告**，最终用 `antt check src`；
- 在 `rattle` 中构建 AnTT：`bazel build @antt_src//:antt`；单独在 antt 目录构建：`cargo build --release -p antt`。

## Rattle 编译器命令行

`rattle --help` 列出全部选项；常见：

```sh
rattle build --unproved --crate-name bank --output build/bank \
    --library-crates core,os,access,heap,global,alloc,std \
    $(for c in core os access heap global alloc std; do echo $c=bazel-bin/library/$c/$c.rti; done) \
    bank=tests/first_programs/bank/src/main.rt,core,std

rattle build --unproved --incremental    # 交互：按回车重建可达部分
rattle build --unproved --watch          # 文件变化自动重建
rattle build -O3 ...                     # 优化
rattle build --fuel 0 ...                # 关闭内联/优化预算（调试）
rattle build --edition 2021 ...          # .rs 文件 edition
rattle expand ROOT --crate-name NAME --output FILE   # 宏/方言展开
```

相关限额选项：

| 选项 | Bazel 对应 | 说明 |
|---|---|---|
| `--max-type-depth N` | `--//bazel:max_type_depth` | 类型嵌套深度，默认 128 |
| `--max-macro-depth N` | `--//bazel:max_macro_depth` | 宏展开深度 |
| `--max-macro-steps N` | — | 宏展开步数（约 20 万元素 `vec!` 可能触顶） |
| `--max-implied-bounds N` | — | implied bounds 上限（极少数会影响 crate 含义） |
| `--step-limit N` | —（AnTT） | 证明步骤上限，默认五千万 |

## Bazel 目标与产物

```text
bazel-bin/PACKAGE/NAME              # 可执行文件副本（失败构建可能保留旧文件）
NAME.verdict                        # 已验证可执行文件
NAME.o3 / NAME.o3.verdict           # o3=True 规则产物（按规则名）
NAME.dev                            # 增量检查目标（允许空洞，不给 verdict）
NAME.tests.dev                      # 测试增量检查
NAME.verdict.axioms                 # 公理列表
NAME_harness.verdict.axioms         # 测试 harness 公理列表
```

- `bazel run //PACKAGE:NAME` 构建（若需要）并运行；
- `bazel build //PACKAGE:NAME` 构建并验证；
- `bazel test //PACKAGE:TEST_TARGET` 运行测试；
- `bazel build --output_groups=code //library/{core,os,access,heap,global,alloc,std}` 只生成代码接口（配合 `--unproved`）；
- 退出码是唯一可靠的成败判断；不要用产物存在性代替。

## 工具命令

```sh
# 格式化（输出经证明保持 token/注释/语法；derive 与 skip 项保持原样）
bazel run //tools/format/cli:rattle_format -- FILE..

# tracer：给可执行文件副本插桩
tracer instrument build/rattle traced /dev/shm/trace tools/tracer/probes/compiler.txt
chmod +x traced
./traced build ...
tracer report /dev/shm/trace
tracer json /dev/shm/trace > trace.json

# 其它工具（各自 README）
tools/frames、tools/stack-depth、tools/profile、tools/float-constants

# 自举与复查
./bootstrap.sh
./bootstrap.sh build/rattle
bazel build @antt_src//:antt
# 按 bootstrap/recheck/README.md 用 antt 复查后端证明
```

## 文档发布与仓库维护

```sh
mdbook serve --open
mdbook build
mdbook clean
```

- GitHub Actions：`.github/workflows/deploy.yml`，推送 `main` 或 `workflow_dispatch` 触发；
- 首次失败 `Failed to create deployment (status: 404)`：到 **Settings → Pages** 把 **Source** 设为 **GitHub Actions** 后重跑；
- 检查相对链接：对 `src/**/*.md` 做本地链接校验，或在 CI 加检查步骤。

## 常用环境变量/配置注意

- `.bazelversion`：独立模块需复制上游版本；
- `RATTLE_*` 等编译器/构建环境变量以上游文档为准；`env!`/`option_env!` 只读取规则 `crate_env`；
- 不要共享不受信任的 AnTT/Bazel 缓存；
- `mdbook` 项目配置：`book.toml` 的 `site-url` 位于 `[output.html]`（mdBook 0.5），`additional-css` 路径相对书籍根目录（本项目为 `src/custom.css`）。
