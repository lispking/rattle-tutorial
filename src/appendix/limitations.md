# 语言限制与常见问题

## 当前不支持什么

Rattle 是研究预览版，以下能力目前缺失或受限：

### 语言特性

- 没有 `static mut`、`union`、`repr(packed)`、`repr(C)` on enums、`asm!`、`core::arch`、`include_bytes!`；
- 没有过程宏、构建脚本或包管理器；
- `GlobalAlloc`、`read_volatile`、`#[link]`、`extern "system"` 以及 `extern` 块中的静态变量被拒绝；
- 不支持 `str`、`[T]`、`dyn Trait` 作为普通类型（它们有对应指针结构体，但泛型需要显式支持）；
- 没有生成器；
- 只有 x86-64 Linux 目标；SIMD 需要 AVX2 等条件。

### 标准库

- 大多数常用类型存在，但缺少较少用的方法；
- 不能启动进程；
- `os::linux` 只有部分系统调用，没有 `mmap`、`mprotect`、`sigaltstack`、`io_uring`；
- `Vec` 和 `Box` 接受分配器参数，但 `String`、映射、`VecDeque`、`Rc`、`Arc` 不接受分配器；
- 大部分库被证明安全（除 README 中列出的少数模块），但**大多数函数还没有功能契约**。例如，不能证明依赖某些迭代器产出内容的性质。

### 验证与证明

- 编译器不能为所有安全代码生成证明；有些有效函数生成的证明不成立（会报 `compiler bug`）；
- 非常大的函数或 crate 可能超过 AnTT 的步数限制，且 `rattle` 没有选项提高它；
- 泛型类型的编译期检查不足：类型过大、嵌套过深或包含自身时，可能编译通过但运行时中止，即使是已验证程序；
- 可执行文件只有函数名，没有行号表或栈展开表；内联函数的调试/剖析信息可能归到调用者；
- 外部函数调用把契约当作公理，且没有定理覆盖包含 FFI 的可执行文件；
- 使用原始指针或部分安全代码时需要手写分离逻辑证明。

## 常见问题

### 为什么构建通过了，程序还是会 panic？

验证保证的是**没有未定义行为**。没有 `#[never_panics]` 或 `#[total]` 时，函数仍可能 panic；`--unproved` 构建则连安全保证也没有。方言中溢出、越界等会安全地中止进程，而不是产生内存错误。

### 为什么我没有写证明也能构建？

对大多数安全代码，借用检查器和生成器会处理内存安全并自动完成证明。Rust 方言中的大多数操作不需要目标；普通 Rattle 则会产生运算、下标等证明义务。只有未完成的目标才会需要你写证明。

### 为什么构建失败后还能看到旧的可执行文件？

`bazel-bin/PACKAGE/NAME` 和 `NAME.verdict` 是上一次成功构建的副本，失败构建不会删除它们。**请始终依据 Bazel 的退出码判断构建是否成功**，不要只看产物是否存在。

### `total` 与 `never_panics` 有什么区别？

- `#[never_panics]`：不会 panic；
- `#[total]`：不会 panic，并且在公平执行下会终止。由于系统调用可能阻塞，`total` 函数不能进行 IO。

带 `println!` 的 `main` 需要 `#[unconfined]`，因此不能同时是 `total` 或带 `ensures`。需要功能证明时，把纯逻辑放进 `total` 函数，并由 `main` 调用。

### 为什么我的 `.rs` 文件不能写契约？

`.rs` 文件处于 Rust 方言中，不能写契约、ghost 代码或 `#[total]` 等标记。把文件改名为 `.rt` 并加上 `#![dialect(Rust)]`，就可以在保留方言行为的同时写契约。

### 为什么泛型代码运行时会中止？

Rattle 的泛型可以选择在运行时传递类型信息。如果实际类型太大、嵌套太深或包含自身，运行时布局可能失败。可以通过类型深度选项调整上限，或重构类型参数。

### 如何从本地 Rust 代码开始迁移？

先作为 `.rs` 文件或 `#![dialect(Rust)]` 模块放入，让编译器证明内存安全；然后逐个把需要契约的逻辑移到普通 Rattle 模块，添加 `#[derive(Drop)]`、显式 `Drop` / `Copy` 以及契约，再补证明。

### 方言与兼容性限制（补充）

- `.rs` 文件不能写契约、ghost、`#![dialect(..)]` 与 `#[total]` 等标记；`ghost`/`requires`/`ensures`/`gen` 在其中是普通名字；
- `.rs` 作为 crate 根会让整个 crate 成为 unconfined crate；库若需受约束调用，使用普通 Rattle 根并在子模块启用方言；
- 方言使用宽松比较/哈希/集合（`std::lang::rust`），与有法则版本不互通；HashMap 默认固定种子，对抗性键需 `RandomState`；
- 方言额外拒绝一些形式：某些 `Box` 字段移动、某些数组移动、`mem::discriminant` 类型参数/非枚举、`format_args!` 临时值保留、某些索引/借用/模式、`clone_from` 覆盖、某些闭包捕获、`unsafe` 借用、线性参数、部分常量 NaN、`Peekable<Wrapper<I>>`、`&[]` 临时等（完整列表见 `tests/dialect/README.md#limits`）；
- 旧 edition 只影响 `.rs` 部分规则（临时值 drop、`into_iter` 等），不会自动推断；必须在规则/命令行指定；
- 方法查找不稳健：库额外方法/blanket impl/Trait 同名可能遮蔽你的方法；可用完全限定路径消歧。

### 运行时行为与未排除的情况

- **panic 即 abort**：无栈展开、不运行析构、进程 `SIGILL`；普通 Rattle 的 `panic!`/`assert!` 通常不打印消息，`unwrap`/`expect` 仅 unconfined crate 显示值；
- **栈溢出**：静默 `SIGTRAP`，契约不排除；
- **堆/表/类型布局**：已验证程序仍可能因栈/堆耗尽、泛型表耗尽（默认预留 256 MiB）、类型过大/过深/自包含而中止；只有特定 limit 能排除堆 abort；
- **`Arc`/`Box`/`Mutex` 析构可泄漏**、`Arc` 计数可错误（导致 `make_mut` 总克隆或 `into_inner` 失败等）；
- **`stdout` 无 IO 契约**：缓冲/退出时未刷新可能丢失输出；
- **`Waker` 无契约**、函数指针调用终止性未证明、外部线程/系统调用假设；
- **`Cell`/`RefCell`/`OnceCell` 内部**对契约不可见，只有宽松比较；
- **部分标准库方法无契约**（见 `core`/`std` README 的完整列表），到达时程序可能没有 verdict。

### 构建与重现性

- Rattle 是研究预览版，语言/证明/API 可能变更，没有稳定性承诺；
- 完整自举 4–6 小时，且依赖 AnTT 的 Rust 生产实现与构建环境；最终 `rattle` 静态链接 AnTT/musl，本身未验证；
- 单独测试运行的是未验证程序，应沙箱运行；不要共享 AnTT/Bazel 缓存；
- FFI 契约作为公理，含 FFI 的二进制无整体定理；外部调用 Rattle 函数需 `proved = False`。

## 常见问题

### 如何获取源码并安装？

克隆 <https://github.com/anthropics/rattle>，进入 `rattle/` 子目录后按[搭建环境](../part1/setup.md#获取-rattle-源码)安装（Bazelisk、内存/磁盘要求、`./bootstrap.sh`）。阅读本教程不需要构建编译器。

### 为什么构建通过了，程序还是会 panic？

验证保证的是**没有未定义行为**。没有 `#[never_panics]` 或 `#[total]` 时，函数仍可能 panic；`--unproved` 构建则连安全保证也没有。方言中溢出、越界等会安全地中止进程，而不是产生内存错误。

### 为什么我没有写证明也能构建？

对大多数安全代码，借用检查器和生成器会处理内存安全并自动完成证明。Rust 方言中的大多数操作不需要目标；普通 Rattle 则会产生运算、下标等证明义务。只有未完成的目标才会需要你写证明。

### 为什么程序没有 verdict（没有生成 verified 可执行文件）？

常见原因：

- 依赖了 `unproved` 模块/函数（`core`/`std` README 列出）；
- 调用了 FFI 外部函数（契约成为公理且无整体定理）；
- 使用了 `proved = False` 或 `unproved` 规则；
- 可达没有证明的库模块；
- 自动证明生成失败（已标记为错误）。
查看构建错误并对照对应 README；不要只看 `bazel-bin` 里旧文件。

### 为什么构建失败后还能看到旧的可执行文件？

`bazel-bin/PACKAGE/NAME` 和 `NAME.verdict` 是上一次成功构建的副本，失败构建不会删除它们。**请始终依据 Bazel 的退出码判断构建是否成功**，不要只看产物是否存在。

### `total` 与 `never_panics` 有什么区别？

- `#[never_panics]`：不会 panic；
- `#[total]`：不会 panic，并且在公平执行下会终止。由于系统调用可能阻塞，`total` 函数不能进行 IO。

带 `println!` 的 `main` 需要 `#[unconfined]`，因此不能同时是 `total` 或带 `ensures`。需要功能证明时，把纯逻辑放进 `total` 函数，并由 `main` 调用。`async fn` 的 `total` 表示每次 poll 结束，不是 future 最终完成。

### 为什么我的 `.rs` 文件不能写契约？

`.rs` 文件处于 Rust 方言中，不能写契约、ghost 代码或 `#[total]` 等标记。把文件改名为 `.rt` 并加上 `#![dialect(Rust)]`，就可以在保留方言行为的同时写契约。注意作为根的 `.rs` 会让 crate unconfined。

### 为什么泛型代码运行时会中止？

Rattle 的泛型可以选择在运行时传递类型信息。如果实际类型太大、嵌套太深或包含自身，运行时布局可能失败。可以通过类型深度选项调整上限，或重构类型参数；注意 `SupportedLaneCount` 也不给证明 `1..=64`。

### 为什么某个证明一直失败/超步数？

常见原因：规格未 `abbrev`/未导出、缺少前提或循环不变量、tactic 太贪心或搜索空间太大、`?N` 未解决、定义需要 `unfolding`、泛型边界缺少 `total_if`/`panics_only_if`。按[调试与错误排查](../part4/debugging.md)与[证明策略与引理组织](../part3/proof-patterns.md)逐步排查；先 `?` 看目标、限制 tactic、加 `prove!`，最后才考虑 `--step-limit`。

### 如何查看目标、展开宏或调试运行？

- 目标：证明里写 `?`、`.` 用 `bazel run //PACKAGE:NAME.dev -- --only PREFIX`、`antt check --allow-holes`、`antt info/type/nf`；
- 宏：`rattle expand ROOT --crate-name NAME --output FILE`；
- 运行：`fuel = 0` 保留函数边界；`tools/tracer` 插桩副本；`tools/frames` 恢复内联名；没有行号表/栈展开表。

### 如何运行测试与 IO 测试？

用 `rattle_test` 规则或 `bazel test`；测试也会被证明，IO 测试写 `requires io { [] ≡ io.old }` 与 `always io { ⊤ }`，不能用 unconfined 的 `println!`；未验证测试列在 `unproved_tests` 并设 `proved = False`，务必沙箱运行。详见[测试与 CI](../part4/testing.md)。

### 可以从自己的 Bazel 模块使用 Rattle 吗？

可以，参考 `tests/outside`：复制 `.bazelversion`，使用 `@rattle//library/std` 标签和 `--@rattle//bazel:...` 标志；每个模块会重新检查逻辑与标准库证明；`rattle_logic` 需要 `visibility`，公理要逐层列出。

### 如何从本地 Rust 代码开始迁移？

先作为 `.rs` 文件或 `#![dialect(Rust)]` 模块放入，让编译器证明内存安全；然后逐个把需要契约的逻辑移到普通 Rattle 模块，添加 `#[derive(Drop)]`、显式 `Drop` / `Copy` 以及契约，再补证明。详细清单见[从 Rust 方言起步](../part1/rust-dialect.md#从-rust-项目迁移到-rattle-的清单)。

### 可以调用 C/汇编吗？

FFI 调用可以，但外部函数契约作为公理、无整体可执行文件定理；外部代码调用 Rattle 函数通常需要 `proved = False`。`asm fn` 可以按契约验证，但 verdict 只在 `processor` 指定的处理器上成立。详见[Unsafe 与手写证明](../part2/unsafe.md)。

### GitHub Pages 发布失败（部署 404）怎么办？

通常是 Pages 未启用或 Source 未设为 GitHub Actions：到 `https://github.com/lispking/rattle-tutorial/settings/pages` 把 **Source** 改为 **GitHub Actions**，保存后重跑 workflow。

### 教程里的代码和我的编译器输出不一致怎么办？

Rattle 是研究预览版，语言、契约语法和证明样板可能变化。请以编译器输出为准：目标类型、路径、已知事实和错误提示通常比文档更新。你可以参考对应仓库文件的实际写法，例如 `tests/programs/separate/a/proofs/Lib.antt`、`tests/programs/separate/a/specs/Lib.antt`。
