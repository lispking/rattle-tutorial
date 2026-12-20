# 标准库 API 参考

标准库分为：

| crate | 依赖/定位 | 主要内容 |
|---|---|---|
| `core` | 无 OS/堆；语言基础 | 内建 Trait/类型、`Option`/`Result`、迭代器、切片/文本、数字/浮点/SIMD、同步原语接口、`Slot`/`Unsafe` 基础 |
| `alloc` | 依赖 `core`；需分配器 | `Box`、`Vec`、`String`、`Rc`、`Arc`、`BTreeMap`/`BTreeSet`、`LinkedList`/`BinaryHeap`/`VecDeque`、`Cow`、`Borrow`/`ToOwned` 等 |
| `os` | 无 std 的 OS 抽象 | `File`、`Metadata`、`Path`、`Permissions`、`Error` 等平台适配 |
| `heap` | 分配器实现 | 分配器账本、`Heap`、全局堆支持 |
| `global` | 全局分配器接口 | `#[global_allocator]` 目标、`Heap`/`Global` 机制 |
| `access` | 线程/静态访问 | `thread_local!`、`access::thread_local!`、静态/线程边界辅助 |
| `std` | 依赖上述 | IO、`fs`、`io`、`net`、`path`、`env`、`process`、`thread`、`sync`、`time`、`collections`、格式化、`panic`、`error`；重导出 `core`/`alloc` 模块 |

每个 crate 根在 `rattle/library/CRATE/README.md`，契约在 `specs/`，证明在 `proofs/`，引理在 `specs/Lemmas/` 与 `lemmas/`。本节为加快查阅，完整边界仍以上述 README 为准。

## 契约记号与阅读

- `x.now`：`&` 指向值；`x.old`/`x.new`：`&mut` 前/后值；`total_if`/`panics_only_if`；`spec defaults`：证明 total 所需事项已由默认提供，调用者免证明。
- `this-call.lock_limit`：total 调用可等待层级上限（堆=0，Mutex=层级+1，JoinHandle=层级）；`AreAlive stages this-call`：阶段线程本地未析构。
- `partial_triple`/`total_triple`：`spec` 同时绑定线程账本（前后持锁）的三元组；`acquiring`/`releasing`：返回持有/归还锁的普通三元组（标 `#[partial]`）。
- `requires io`/`ensures io`：系统调用历史（`io.old`/`io.new`）；`File` 仅含与 claim 相关路径调用；`main` 的 `ensures io` 用完整 `io.log`。
- `always io { P }`：函数自身调用或打开文件调用之后成立；常见形态 `Own`（未打开文件）与 `Kept`。
- `requires*`/`ensures*` 与 `spec rows`：手写证明所有权；可能要求 `MayAllocate`/`IsUnlimited`。
- `x-model`/`x-mir`：逻辑值 vs MIR 值；`T-name`/`Self-mir`；`T-decode ends`；`lifetime-a`；`D-is_total`。
- `Owns` 提供 `Value`/`decode`/`definition` 与可选成员（见证明章节）；`#[unconfined]`/`is_elastic`/`facts`/`keeps_invariants`/`reads_ends`/`allows`；`#`

## `core` 详细规则

### 已证明与未证明边界

未证明或不保证（详读 `library/core/README.md#what-isnt-proved`）：

- 函数指针调用的终止性；`Waker::wake_by_ref` 可能 panic（无 task 方法承诺）→ `Pause` 不唤醒；
- 效果限制 See `Allows.antt` 的 `unrestricted` 方法（`downcast_ref`、`Waker` 方法、`partition`、`unzip` 等）；闭包受自身 crate 的限制而非所在函数；
- `try_from` 仅部分 impl；`from` 只在特定 impl 提供 `from_gives`；
- `Cell`/`RefCell`/`OnceCell` 内部对契约不可见；`Cell` 只有宽松比较；替代 `KeyedCell`/`KeyedOnce`；
- 排序/`select_nth_unstable` 闭包可能带 `requires`；`sort_by_cached_key` 只保证排列、`dedup_by` 只保证不增长；
- UTF-8 解码/检查、整数/浮点解析、切片、ASCII 类/大小写、trim、lines、搜索/分割（闭包模式除外）有契约；Unicode 大小写无契约；浮点最短位数打印有往返契约；
- 部分切片方法无契约（`fill_with`、`is_sorted_by`、`is_sorted_by_key`、`as_ptr_range`、`Option::as_mut_slice`）；`element_offset` 可能 panic；`as_flattened` 需长度限制；`chunk_at_mut` 部分借用例外；
- `array::from_mut`、`array::repeat`、`future::pending`、`poll_fn` 无契约；
- 迭代器：整数范围、切片/Vec/Option/Result/bytes/chars/char_indices 及 `iter` 适配器/源描述 yield 内容；`dyn Iterator` 无；`find`/`fold`/`for_each`/`collect` 等在 `remaining` 有限时终止可证；`partition`/`rfold` 等未证明终止；`count`/`last` 默认可能 panic；
- `Iter` 的 `nth`/`nth_back` 条件；`sum`/`product` 只在整数/Option/Result 等；闭包终止与 `by_ref()` 无契约；`size_hint`、直接调用 `from_iter`/`Sum::sum`/`Product::product` 无契约；
- `mem/unproved.rt`、`object`/`any::outline` 的 `unproved` 模块、`slice::align_to`、`offset_of!` 无契约/证明；`align_offset`、`Cell::as_ptr` 未说明结果；派生 Drop 对递归/Model/不变量类型不自动展示字段行为；`SupportedLaneCount` 不让证明知道 `1..=64`。

### 内存、指针与原子

- `Slot<T>` 契约视作 `Option<T>`；`put` 可覆盖（泄漏旧值）；`get/get_mut/take/clear` 要求已满；`slot::empty_array`/`values`；`AreFullIn`/`contents`；不负责析构，派生 Drop 会泄漏。
- `#[thread_local]` 仅本 crate、零初始化、数字/bool/裸指针；命名 unsafe；借出跨线程移动只有证明能拒绝。
- 原子不变量通过 `load/store/swap/fetch_add/compare_exchange` 传递；其他方法无证明行；需顺序/已见值时用 `history_row`；64 位原子需 64 位目标；`fetch_and/max` 等重试 partial；动态/常量 ordering 不静态拒绝但运行时仅 release；不可能 ordering 静态拒绝。
- `Allocator` 接受大小与 2 的幂对齐；`transmute` 运行时比较大小；无 volatile；`hint` 只有 `spin_loop`/`black_box`；`size_of`/`align_of` 只通过边界给目标，`size_of_val` 不接受切片/文本；函数指针不能转数字（`ptr::fn_addr/fn_addr_eq`）；`extern` 函数指针不能比较/哈希；`MaybeUninit` 的 `needs_drop` 为 false；无 `MaybeUninit::uninit_array` 等细节见 README。

### 数字、浮点与 SIMD

- 运算符 Trait 用 `gives`；整数的 `sub/div/rem` 还报告检查通过；整数算术/移位/幂/对数/根精确契约；`usize/isize` 宽度以 `usize_bits` 命名；位表示/计数/旋转/交换/反转有契约；`isolate_lowest_one` 等无契约；`Wrapping`/`Saturating` 说明方法结果但不说明位运算/赋值。
- `MaybeNan` 按值算术/比较/Default；`FloatCast` 无前置条件；浮点字节即位模式；未定义契约：`is_normal`/`is_subnormal`/`to_degrees`/`radians`/`abs_sub`/`to_int_unchecked`/`algebraic_`；整数的 `min_value`/`max_value` 无契约。
- 超越函数：`exp/log/sin/cos` 等被证明距真值 `2^56`（`f32` 2^52）内最近浮点并满足 IEEE 特殊情形；`_nearest` 正确舍入，`_almost_nearest` 较弱；慢路径/栈见 README；`Simd` lane 级 `exp_faithful` 等给附近两个浮点之一；`f64::sqrt` 要求非 NaN（方言外），`f32::sqrt` 与部分函数无此要求；`midpoint` 只说明计算方式；`Rem` 库实现并证明与 MIR 一致。

### 切片、文本与迭代器

- 比较/排序按块处理（16+ 标量块；短于 256 字节一次操作；`contains`/`is_sorted` 按 32 块）；块外比较顺序/短路是测试而非证明；`select_nth_unstable` 最坏 O(n log n)；排序在比较矛盾时不 panic；文本搜索线性时间未证明；没有 `&mut str`；`matches` 在 `None` 后调用会重新搜索；`slice::pairs_mut` 按 `(&key, &mut value)` 借出对。
- 迭代器适配器闭包/源/未到达项/已结束内部迭代器/`nth_back` 跳过项/未完成 `collect` 丢弃顺序无承诺（即使 `take(0)`）；排序/map/堆/`strip_prefix`/`trim_matches` 等不承诺比较次数/方向；`zip` 总是先推进第一个迭代器；`fuse`/`flatten` 结束后不再调用 `zip`；无 `advance_by`；部分适配器 `nth/count/last` 逐项；`min/max` 总是逐项；`repeat_n` 会 clone 跳过项；`next_if_eq` 只与同类型比较；带 `start_collecting` 集合 `collect` 逐项且不调用 `from_iter`；`partition`/`unzip` 需元素可丢弃；`Flatten` 第二参数为元素转换迭代器；闭包捕获与 `dyn` 限制见 README。

### 引理库地图

- `Auto`：默认 tactic 组合；`Lists`、`Sorting`；`Numbers/`（解析、范围、整数位/数位/幂/lane、SIMD、扩宽、初等函数）；`Objects/`（trait 对象、尾部布局、类型码、`TypeId`）；`Steps/`（手写证明调用/参数/结果/allocation）；`Text/`（UTF-8 唯一解码、字符编码、模式、合法性保持）；`Traits/`（闭包、克隆、比较、列表/循环比较、迭代器排空、浮点比较、fold hash、哈希法则、偏序、步进、`nth`/`count`、`Listing`）；`Threads/`（原子、共享、计数、首值/最新、合并不变量、线程本地单元、Send/Sync、字读取）；`Unsafe/`（分配器、元素、空洞、内存、rooms、切片、零初始化、`Written`）。

## `alloc` 与集合

- `Box`：`try_new_in` 失败返回值；仅 `Global` 的 Box 可克隆、转裸指针或强转 `dyn`；`Box<str>`/`Box<[T]>` 形态；`Box::pin` 固定；`Box::leak` 等规则。
- 指针/共享：`Rc`/`Arc` 的 `==` 比较内容（指针相等+自引用可能栈溢出）；`leak`/`Box::into_raw`/`MaybeUninit::new/write` 要求 `Drop`；`Arc` 计数满 abort；无 `new_cyclic`/`increment_strong_count`；仅 sized 的 `Rc`/`Arc` 有 `into_raw`，证明只能交回 `from_raw`；`from_raw` 得到唯一所有者 raw 副本时另一线程 `get_mut` 期间克隆会 abort；`Rc/Arc::dyn` 在 `RcDyn`/`ArcDyn` 且 `dyn` 需 `Drop`，可达 downcast 无 verdict；`dyn Error` downcast 仅无参数 struct/enum 且未证明；`Error::source` 遍历可能 panic；`RcSlice`/`RcStr`/`Arc` 文本切片两块；`Waker` 细节见 std。
- `Vec`：增长策略满时加倍或 0→4，字节 8，>1024 字节元素为 1；`Vec<T,A>` 克隆需 `A: Copy`；仅 `Global` 支持 `drain/splice/extract_if/leak`；`collect/from_iter` 总新建缓冲；`Copy` 类型可自定义 clone，泛型需 `extend_from_copies`/`resize_with_copies`/`ExactClone`；`VecDeque` 增长搬移/二分任意匹配；`BinaryHeap` 相等无顺序承诺；`LinkedList` 长度检查/`Iter` 5 字；`HashMap`/`HashSet` 一次 16 控制字节、可原地增长，默认 `FoldState` 固定种子（对抗键用需 IO 的 `RandomState`），迭代顺序无承诺、条目与控制字节两块；`BTreeMap` 7 字、按 key 顺序 drop/clone、多节点 `into_iter` 可能分配、`append` 搬整叶、`min/max` 方言取两端、反向 range panic、`try_put` 返回条目、范围借用查询；`ToOwned::Owned` 无 Borrow 约束；`Borrow`/`Cow` 以引用为参数；查询方法在哪里/空闲容量/顺序无承诺；`sort_by_cached_key` 只排列；`dedup_by` 只不增长；`pop_if` 仅无副作用闭包；部分 `extract_if` 无契约；`into_flattened` 只说明何时 panic；map `try_reserve` 成功不保证空间；`String` 多处借用不自动强制，`&&K` 需解引用；泛型只写该边界避免双重相等。

## `std` 模块与规则

### 错误与 IO

- `io::Error`：`other(e).source()` 为 `None`；错误码文本来自 LLVM libc，可能与其他程序不同（匹配 `raw_os_error`）；`io::Error::new` 只保留给定文本，无 `get_ref/into_inner`，需要 `Display`+`Debug`，泛型先转 `Box<dyn Error + Send + Sync>`。
- `Read`/`Write`/`BufRead`/`Seek` 的每个非 final、非 vectored 方法有 ghost 成员（如 `read_gives`），默认不说明；impl 才能说明读取不超过缓冲区；`specs/Lemmas/StreamsKnown.antt` 把调用链转成列表/会话事实。
- `io::read` 看不到 `stdin` 缓冲；`stdout` 无 IO 契约；需要声明内容时用 `io::write`/`write_all` 或 `StdoutSession`；`stdout` 仅在 unconfined 无子句且可 panic 的 `main` 中行缓冲；其他 abort/`linux::exit_group` 可能丢未完成行；`io::write` 绕过缓冲；无 `Write` impl 能覆盖 `write_fmt`，泛型/Box 每段都会取锁；`io::read_vectored` 等只用前 1024 缓冲区，默认 `write_vectored` 只取一个；`send_message`/`receive_message` 最多 1024 缓冲区、不支持控制数据；写完 `IoSliceMut` 后无契约说明 lender 何时拿回。
- `stdout` 行缓冲条件与 exit flush：`process::exit`、unconfined `expect`/panic 宏 flush；其他 abort 丢行；最后 flush 不等只持锁线程并写未完成内容。

### 文件、路径、环境与进程

- `File` 拥有日志中属于它的一部分，claim 是 ghost 参数；函数体有 File 但签名无则由 `Invariants.antt` 提供（无 `io` 子句且无入口的 partial/unconfined 默认无 claim）；有 claim 用 `fs::logged::Logged` 读写，unconfined 用 `Read/Write`；`fs::logged::Stream`/`Accessor` 规则；会话 `end` 承诺不再调用，drop 不承诺。
- 路径：`&Path` 是 `RefPath`，`Box<Path>` 是 `BoxPath`，`AsRef<Path>` 是独立 `AsPath`，`RefOsStr`/`RefCStr`/`AsOsStr` 类似；`PathBuf` 解引用目标未说明（证明用 `as_path`）；未设 `as_ref_gives` 的 impl（如 `.rs`）学不到东西，扩展修改可能 panic；`with_extension` 对 `..a` 特殊；只有 unconfined 可 drop `ReadDir`/`DirEntry`；`File/Metadata {:?}` 只显示部分；`metadata_of`/`Logged` 无创建时间；`set_times` 需 Linux 5.8；`open` 拒绝 `O_ASYNC`/`O_DIRECT`；`home_dir` 只查 `/etc/passwd`；`chown` 参数未说明；不能设置环境变量；`Args::next` 可能 panic（不 panic 用 `next_bytes`），不能假定有参数。
- 时钟/睡眠/socket 需要 unconfined 函数；drop socket/`OwnedFd` 也需；claim 只允许时钟，文件 claim 不允许 `available_parallelism`；socket 用 `sendto`（允许即允许任意地址）；`now/elapsed/sleep` 在 Linux 拒绝时 panic（`try_*` 不 panic）；socket 测试标 `needs_loopback`；`Signals` 七种信号，无解除阻塞，`new` 在线程启动后失败，带 `io` 子句必须 `close` 或存入 `ManuallyDrop`；主机名先 `/etc/hosts` 后 `/etc/resolv.conf` 服务器，`localhost` 无需读，不读 `nsswitch.conf`，IPv4 优先，`net::dns` 可自选服务器；没有 `Command`。

### 线程、锁与同步

- 线程规范：`spawn` 被拒绝时 abort（如 Box 满），`Builder` 返回错误码 11 的 `WouldBlock` 并丢弃闭包（要求 Drop）；栈大小以字节计，0 为默认 `ulimit -s`；只算调用栈，线程本地/运行时另占；`thread_local!` 首值移动可用至多 16 倍栈（大对象放 Box）；`const` 且 Copy 从静态读（写或持引用不适用）；编译期不可初始化被拒；省略 `const` 可修复。
- `try_with` 仅在初始化/closure/drop panic；`with` 是 partial（证明的析构用 `access::thread_local!`）；值 drop 必须 total，否则 `drop_at_exit` 失败；主线程不 drop 线程本地；`Scope` 只有一个生命周期，不能借用自身（方言版可），包装普通 Scope 声明 `'env: 'scope`；scoped 线程 join 不等线程本地析构；作用域结束不承诺未 join 线程；全量线程计数 abort。
- `Condvar` 无定时等待；`wait` 需无债务 guard，`wait_while` 不需要；带层级 Mutex 用 `listen`；等待为 partial，除非 `Promise` 保证被通知；`Promise` 借用 Condvar 一次，仅发起线程可偿还，`Promise::spawn` 在 `'static` 转交；`Once`/`OnceLock`/`LazyLock`/`Barrier` 无层级；`JoinHandle` drop 分离线程可能 drop 返回值（`spawn` 需 `T: Drop` 且 total 需其 drop total；若闭包已返回 drop handle 会等待析构是 `#[partial]`，total 用 `spawn_detached`）；join 可在线程释放栈前返回；无 `thread`/`is_finished`；`Builder::name` 无效；主线程无名。
- 方言有自带 `Mutex`/`RwLock`/`Condvar`/`spawn`/`scope` 与 `sync::mpsc`，某些保证与普通 Rattle 不同。

### 格式化与打印

- `format!`/`write!`/`to_string` 对无选项洞说明输出（impl 给 `shows`）；数字/bool/char/`&str`/`String` 及引用/Box 的 `{}` 已覆盖；`Rc/Arc` 只文本；`{:?}` 覆盖单元、Option/Result、由这些构成的切片/数组/Vec 及可证派生实现；仅 `{}` 说明浮点数字；带选项洞无说明。
- `fmt` 只能写 `String`；打印或其他 writer 的 `{}` 洞/impl 无 `fmt_to` 时先聚合，内容可能先于自身文本，panic 丢文本；`write!` 流式写出；无方法 `Display` 可能栈溢出；`write_fmt` 是 final；`format_args!` 借用临时值，洞列表在类型上，不能作为值返回但可 `Send`；分支需相同洞或显式 `Arguments`；强制转换只在已知类型处且不算 `shows`；`let text = format_args!(..)` 临时值语句末丢弃；宽度 >65,535 填充不 panic，`usize::MAX` 宽度按减一；格式串必须字面量或宏；无尺寸指针只有 `&[T]`/`&mut [T]`/`&str` 有 `Pointer`；`extern` 函数指针无 Debug/Pointer；`as_str` 对有洞格式串返回 None；`fmt::write` 无契约。
- 打印/panic 只在 unconfined crate 显示消息、位置与值；`expect`/`unwrap` 需 `Debug`；`panic!`/`assert!` 在普通 Rattle 无消息；`catch_unwind` 永不 `Err`，所有类型 `UnwindSafe`；hook 只对会打印宏/expect/unwrap/`panic_any` 运行；hook payload 总 `String`；hook 内 panic 用默认 hook；`thread::panicking` 在 hook 为 false；`Backtrace` 无帧。

## 引理库与阅读入口

- `library/core/specs/Lemmas/`、`library/std/specs/Lemmas/`（`BTree/Ordered/Distinct/Hashed`、`Claims/Fs/Io/Streams/StreamsKnown/InMemory/Numbers/Descriptors`、`Debug/Fmt/Query/Shapes/Promises/Threadless`、`Lookups`、`Net`、`Path/Lemmas`）。
- 契约阅读顺序：先读 `specs/` 定义和 README 的 “What isn't proved”；`proofs/` 由 AnTT 检查即可；大 crate 的证明按 `Invariants/Guarantee/Calls/...` 组织。

## 上游依据

- `rattle/library/core/README.md`、`library/std/README.md`（完整未证明清单与规则）。
- `rattle/library/alloc/README.md`、`library/os/README.md`、`library/heap/README.md`、`library/global/README.md`、`library/access/README.md`。
- 各 crate `specs/`、`lemmas/` 与 `proofs/`。
