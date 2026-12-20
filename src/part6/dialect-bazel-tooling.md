# 方言、Bazel 与工具参考

## Rust 方言设置

`.rs` 文件默认方言；模块可用 `#![dialect(Rust)]` / `#![dialect(Rattle)]`，子模块继承；方言是对普通 Rattle 的脱糖（前端可信、无 spec、只有测试）。

### 设置表（按上游当版本为准）

| 设置 | 开启后的效果 |
|---|---|
| `implicit_drop` | 模块声明类型默认隐式 `Drop`；`Drop`/`Copy` 等派生规则按方言处理 |
| `implicit_unconditional` | 无需显式 `Unconditional` 的闭包/函数指针调用？按 README 行（方言放宽标记传递；普通代码仍需边界） |
| `implicit_alias_bounds` | 类型别名/关联项隐式边界自动添加 |
| `implicit_twins` | Trait 同名/派生比较等的隐式双实现（宽松） |
| `checked_operations` | 整数溢出/除零/越界等生成为检查操作（失败中止），替代证明义务 |
| `lossy_casts` | 整数 `as` 截断，浮点→整数饱和（无截断证明） |
| `constants_as_methods` | 常量/关联常量按方法的旧写法兼容（`T::C()` 等） |
| `unsized_syntax` | 方括号/`str`/`dyn` 语法糖与 `?Sized` 放宽 |
| `loose_comparisons` | 比较/哈希使用宽松 Trait（`std::lang::rust`）；集合按宽松规则 |
| `private_in_interfaces` | 公开接口可引用私有类型，检查推迟到调用处 |
| `resetting_patterns` | 引用模式匹配重置（`(_, &x)` 等价 `&(_, &x)`） |
| `unconfined_by_default` | 模块内无 IO 子句函数按 unconfined 处理 |
| `never_type` | `!`/never 相关方言化规则（按 README） |

**2026 edition 全开**；方言在 edition 基础上再打开 `implicit_drop`、`implicit_unconditional`、`implicit_alias_bounds`、`implicit_twins`、`checked_operations`、`lossy_casts`、`constants_as_methods`、`unsized_syntax`、`loose_comparisons`、`private_in_interfaces`、`resetting_patterns` 等；具体完整 `Settings` 结构以 `tests/dialect/README.md` 为准。普通 Rattle 全部关闭。

### 方言行为摘要

- 整数溢出/除零/越界/越界移位 panic；整数转换截断；浮点→整数饱和；浮点是 `f64` 可 NaN；类型默认无 `derive` 也可丢弃（`implicit_drop`）；panic 中止不展开。
- **比较/哈希/集合**：默认派生使用宽松法则（字段比较/哈希不要求传递/对称等；`Hash` 只用 `PartialEq` 不等价于字段相等）；`std::lang::rust` 为方言，`std::lang::rust::native` 为有法则版本，两套 Trait 不互通；`HashMap` 固定种子，对安全，对抗性键用需 IO 的 `RandomState`；`BTree` 的 `Ord` 在方言宽松；`rust_path` 解析到宽松类型；导入宏时保留调用者设置。
- **无尺寸**：`&str`/`&[T]` 是两 word 库结构；`Box<str>` 也被支持；`?Sized` 参数永远不是 `str`/`[T]`/`dyn` 本身；`&P` 可传给仅借用的 `&P`（库 Trait 需无关联类型且不含 `Any`）；`&str`/`&[T]` 可传给要求 `?Sized: Trait` 的泛型；不能对 `?Sized` 取地址/大小；impl for `str`/`[T]` 有独立限制；`Box`/`Rc`/`Arc` 指向无尺寸仍有边界；`&P` 占 1 字；`?Sized` 依 `str`/`[T]` 同值；`&mut`/`Pin<&mut>` 可被 `&mut P`/`Pin<&mut P>` 参数接收等细节见 README。
- **查找陷阱**：库额外方法优先（`&Vec` 可调 `len` 但 SSR 泛型不能用）；Trait 方法与同法名冲突；`&T` 上方法与字段；blanket impl 导致 `Into`/`From`/`Deref` 歧义；方法名在内建类型如 `str` 上冲突；关联常量未用 `constant_as_methods`；闭包 `Fn` 推断；运算符重写顺序；派生 impl 与手写 impl 冲突。用 `Trait::method(&value)` 或显式类型参数分解；完整列表：`tests/dialect/README.md#gotchas-in-lookup`。
- **其他规则/限制**：参见[词法、模块与条件编译](lexical-modules.md)、[Trait、泛型与借用检查](traits-borrowck.md) 中方言小节；CLI 的 `--unproved --incremental` 会话对 `str`/`[T]` impl 修改可能不重查，需重启。
- `tests/dialect` 目录对照表：`varint`/`threads`/`generic_threads`/`shared_statics`/`locals`（安全证）、`rs_files`、`conditions`、`polls`/`executor`（future/取消）、`rules`（转换/NaN/循环/运算符/drop/常量）、`panics`（中止而非 UB）、`mixed`/`macros`/`sizes`、`early`/`earliest`（impl 法则与手写 Eq/Ord 规格）。

## Bazel 规则参考

### 规则

| 规则 | 用途 / 关键属性 |
|---|---|
| `rattle_library` | 库；`deps`、`test_deps`、`axioms`、`logic`、`proved`、`unproved`、`unproved_tests`、`const_eval`、`o3`、`whole_program`、`profile`、`fuel`、`sliced`、`large`/`proof_megabytes`、`threads`、`size`/`stack_size`、`processor`、`table_space`、`visibility`、`crate_edition`/`crate_features`/`crate_env`/`debug_assertions`、`needs_type_depth`、`extern` 依赖 `cc_deps`/`rust_deps` |
| `rattle_binary` | 可执行程序（可有 `main`）；同上；程序需列 `deps` 中的 prelude 提供者 |
| `rattle_test` | 运行 `#[test]`；`proved=False`、`test_deps`、公理/逻辑需一致 |
| `rattle_logic` | AnTT 逻辑库；`srcs`、`logic`、`visibility`；上层 `logic` 传递 |
| `rattle_exports` / `rattle_join` | 导出库/合并 image 与库（见 FFI 章节） |

- `deps` 必须已验证（除非也是 unproved）；`test_deps` 只测试用；每个 Bazel 包默认共用 `src/`/`specs/`/`proofs/`，库与二进制分目录；crate 名是规则名第一个 `.` 前部分，必须标识符且非关键字。
- 属性细节：`o3` 优化；`whole_program` 必须与 `o3` 同用；`profile` 与 `o3`；`fuel` dev 优化预算（`0` 关闭内联）；`stack_size` 当 `ulimit -s` 过大时，外部调用库忽略；`processor` asm 处理器 verdict 限定；`const_eval` 常量/静态调用库或 `thread_local!`；`proved=False` 跳过证明且上层不能依赖（无保证）；`unproved` 列模块不覆盖（程序可达则无 verdict）；`unproved_tests` 嵌套用 `a-b`，对应测试规则须 `proved=False`；`sliced` 每 verdict 只看可达项；`large`/`proof_megabytes` 内存；`threads` 证明线程数；`table_space` 默认 256 MiB；`needs_type_depth` 声明证明覆盖深度；`extern` 的 `cc_deps`/`rust_deps`/`foreign_stack` 见 FFI；`rattle_exports`/`rattle_join` 见 FFI。
- 独立 Bazel 模块：复制 `.bazelversion`，标签用 `@rattle//library/std`，选项 `--@rattle//bazel:max_type_depth`，每个模块重新检查逻辑与标准库证明；`visibility`/`logic` 正确传递。
- 目标与入口：crate 根 `src/main.rt`/`src/lib.rt` 或 `.rs`；独立 `.rs`/`.rt` 文件经 `library_crates`/`rattle build`；`targets("x86_64-linux")` 影响 `usize` 宽度；库无 `main`；`main` 可返回 `()`/`!`/`u8`/`ExitCode`/`Result`。
- 产物与验证：`NAME.verdict`、`NAME.verdict.axioms`、`NAME_harness.verdict.axioms`、`NAME.o3`；失败构建保留旧产物，判断必须看 Bazel 退出码；`.dev` 只增量检查、允许空洞、不给完整 verdict；`--only PREFIX` 名称过滤；`.tests.dev`；`--output_groups=code` 只生成接口（配 `--unproved`）。
- 验证选项：`--step-limit N`（默认五千万步）；`--max-type-depth` 默认 128；`--max-macro-depth`/`--max-macro-steps`；`--max-implied-bounds`（唯一已知可能改变 crate 含义的选项：`for<'a>` 边界可能以另一形式陈述，通常跨 crate 被当 compiler bug 拒绝）；`--fuel N`；`--incremental`/`--watch`；`--edition`；`--unproved`。
- 测试规则细节：`#[test]` 在独立进程；返回 `Err` 或非零 `u8` 失败（方言外返回 Result 的测试需 `#[unconfined]`）；`#[should_panic]`（可 `expected="text"`）；`#[ignore]` 编译验证不运行；`test_deps`；测试会被证明（含 helpers），测试可执行文件有 verdict；测试允许 panic，`#![total]`/`#![never_panics]` 需 `panics_only_if { ⊤ }`；测试不能有 ghost/spec 子句，`requires` 只允许 `requires io`；`ForTests.antt` 规格/证明；普通构建擦除测试不读 `ForTests`（除非 `--tests`）；`unproved_tests` 需 `proved=False` 并在沙箱运行；测试 IO 函数声明 `requires io { [] ≡ io.old }`/`always io`，不能调 unconfined；`#[cfg(test)]` 在 `.rt` 只能非宏调用项；测试不能叫 `main`；测试用默认分配器；harness 用 `std` 不能测 `std` 及以下；`test_deps` 不能反向依赖被测 crate；`--tests` 的第二种库需 `bazel/harness`。
- 仓库测试命令：`bazel test --define checked=off //...`（约 90 分钟/12 核）、`bazel test //compiler:proved //compiler:verdicts`（约 45 分钟/12 核）、`bazel test //tests/runner/stack:stack_test`；32 GiB 内存/100 GB 磁盘建议，沙箱运行。

## 命令行与工具

### `rattle`

- `rattle build`、`rattle build --unproved [--incremental|--watch]`、`-O3`、`--fuel N`、`--edition`、`--crate-name`、`--output`、`--library-crates`/`--library`、`--crate-env`、`--crate-feature`/`--crate-features`、`--debug-assertions`；`rattle expand ROOT ...` 查看宏/方言展开；`rattle imports`、`rattle link`、`rattle shims`、`rattle verdict`（FFI）；`rattle --help` 为最终依据。
- 选项：`--step-limit`、`--max-type-depth`、`--max-macro-depth`/`steps`、`--max-implied-bounds`、`--debug-info`?（见 `--help`）；`--tests`。
- `bazel run //PACKAGE:NAME.dev [-- --only PREFIX]` 开发迭代；`NAME` 完整构建验证。

### `antt`

```sh
antt check --allow-holes FILE / antt check src
antt info FILE:LINE:COL      # 类型/目标
antt type FILE NAME
antt nf FILE NAME --proofs
antt report FILE             # JSON 步数报告
antt help / antt COMMAND --help
```

- 选项：`--goals`（目录检查显示空洞目标）、`--step-limit N`（默认五千万）、`--allow-holes`、`--proofs`、`--no-cache`、`--checked-logic`（手工检查库公理）、`--jobs`/并行参数（以 `antt help` 为准）。
- 手工执行需 `antt-project.json`（库 `mounts`、scratch 用 `Lib.antt` 根）；`antt check FILE` 只检查单文件，完成必须 `antt check src`。
- 资源：`--step-limit`；`--threads`/`proof_megabytes` 在 Bazel 规则；Rust 构建 `bazel build @antt_src//:antt` 或 `cargo build --release -p antt`。

### 工具链

| 工具 | 用法/要点 |
|---|---|
| 格式化器 | `bazel run //tools/format/cli:rattle_format -- FILE..`；输出被证明保持 token（逗号除外）/注释/语法；derive 项与 `#[rattlefmt::skip]` 原样保留（仅测试保证）；拒绝 BOM/`#!`、混合 `\r`；限制见 4-6 节 |
| tracer | `tracer instrument build/rattle traced /dev/shm/trace probes/compiler.txt`；运行后用 `tracer report`/`tracer json`；无定理覆盖副本；zone/phase/label/count/sum/allocate/free/offer/join/task；探针表、开销/限制见工具章节 |
| frames / stack-depth / profile / float-constants | O3 内联名恢复、栈深度、剖析、浮点常量辅助；见 `tools/*/README.md` |
| 自举与复查 | `./bootstrap.sh`（4–6 小时/12 核；32 GiB）；`./bootstrap.sh build/rattle`（约 45 分钟）；`bootstrap/recheck/README.md` 用 AnTT 独立复查后端证明 |
| 测试 harness | `bazel test`、`--tests`、`bazel/harness`、`bazel/run_tests.sh`；测试在独立进程 |
| 编辑器/LSP | `antt/editors/`（Tree-sitter/TextMate）、`antt-ide`/`antt-lsp` crate；Rattle 无专门官方 IDE 插件 |

### 指南与参考路径

`rattle/docs/{GUIDE,REFERENCE,BY_HAND,MACROS,THREAT_MODEL,THREAT_MODEL_DETAILS}.md`、`rattle/README.md`、`rattle/bootstrap/*/README.md`、`rattle/compiler/{borrowck,backend,proving/*}/README.md`、`rattle/logic/assembly/README.md`、`rattle/tools/*/README.md`、`rattle/library/*/README.md`、`rattle/tests/{runner,dialect}/README.md`；教程附录[资源清单](../appendix/resources.md)有完整索引。

## 上游依据

- `rattle/tests/dialect/README.md`（方言设置/行为/限制）。
- `rattle/bazel/rules.bzl`、`rattle/docs/REFERENCE.md`、`rattle/tests/runner/README.md`。
- `rattle/README.md` 与各工具/证明目录 README。
