# std 标准库

`std` 是面向有操作系统环境的程序的标准库：提供 `Arc`、`String`、格式化、`fs`、`io`、`thread` 与 `sync` 锁，并在同名模块下再导出 `core` 与 `alloc` 的模块。使用它的 crate 在 `deps` 中列出 `//library/std`，从而获得 prelude；即使只有依赖用到它，程序也要列它，因为 prelude 提供分配器。默认分配器包含线程本地变量，即使程序不启动线程，链接时也会保留这些变量。

`alloc`、`os`、`access`、`heap`、`global` 位于 `std` 之下，所以使用 `std` 的程序不能再拥有这些同名 crate。契约记号与 `core` 相同，参见 [core 标准库](stdlib-core.md)。

## 设计要点

- **`Global` 是程序用 `#[global_allocator]` 标记的分配器**，否则是 `Heap`。在公平执行、分配器存活且持有任意锁时，分配与释放是 total 的（不作系统调用、不启动线程、返回 `Err` 而非 abort）；因此分配器 crate 需要在 `specs/Allows.antt` 中写 `("", fallible_allocations)`，否则 `always_returns` 目标无法关闭。析构函数使用 `Global` 的线程本地变量要在 `uses` 中列出。
- **堆满时**：`try_` 方法返回 `Err`，其他方法 abort。
- **逻辑不知道任何系统调用的名字**：它整条记录每次调用，由 `specs/System/Io.antt` 说明哪些是读/写；调用名由声明给出，签名来自 `logic/linux/signatures`，链接时与平台表核对。
- **`os::linux` 为每个系统调用提供薄封装**：契约只说明它发起了哪个调用，供带 `io` 子句的代码使用；否则得到 `Made`（只说某调用可能产生该结果，不保证一定发生）。`io::read` / `io::write` 建立在其中两个之上；`readv`、`sendmsg` 等六个在 `io` 中包装。
- **`File` 拥有日志中属于它的一部分**，`StdinSession` / `StdoutSession` 同理。程序对它打开的文件的 claim 是这些类型的 ghost 参数；若 File 出现在函数体中但不在签名中，由 `Invariants.antt` 提供该参数（在无 `io` 子句且无入口的 partial/unconfined 函数中默认无 claim）。有 claim 的程序通过 `fs::logged::Logged` 读写；unconfined 程序使用 `Read` / `Write`。允许所有读/写时 `fs::logged::Stream` 也实现对应 Trait；两者都允许且支持 seek 时 `fs::logged::Accessor` 也实现 `Seek`。会话通过 `end` 结束时承诺不再多做调用，drop 结束则不承诺。
- **`Read`、`Write`、`BufRead`、`Seek` 的每个非 final、非 vectored 方法有 ghost 成员**（如 `read_gives`），默认不说明什么；因此只有 impl 能说明读取计数不超过缓冲区长度。相关定义在 `specs/System/Io/`，`specs/Lemmas/StreamsKnown.antt` 把调用链转化为列表/会话事实。
- **打印需要 unconfined 函数，格式化不需要**：没有 IO 子句的函数在「根为 Rust 方言且 `main` 无子句」的 crate 中是 unconfined。选择 impl 的人要表明它可能做 IO，因此连 `Display` impl 都可能打印。
- **`Mutex<T>` 无层级且可能死锁；`Mutex<T, Leveled>` 的层级是 `with_level` 的 ghost 参数**。带层级时 `lock` 在公平执行下 total，持有者必须释放或结束程序（partial 代码也一样），期间不能做 IO（系统调用可能阻塞）。无层级时只能由不持有带层级锁的 partial 代码获取。
- **join 线程像获取锁**：同一套层级规则防止死锁。只有 total 调用启动的线程才有层级，否则只能由 partial 代码 join。
- **线程本地变量在 `join` 返回前析构**：析构确实发生是测试而非证明；析构可能获取层级 0 的 Mutex，所以 total 的 `spawn` / `join` 需要 `lock_limit > 2`；`spawn_detached` 不需要等待，所以无此要求。析构可使用更高层级，若线程闭包可以且访问器的 `total_if` 是 `MayLockAtExit`。

## 未证明与边界

`std/README.md` 的 "What isn't proved" 极详细，以下是工程中最常遇到的：

- **格式化**：`format!`、`write!`、`to_string` 对无选项的洞说明输出，前提是 impl 给出 `shows`；数字、bool、char、`&str`、`String` 及其引用/Box 的 `{}` 已覆盖；`Rc`/`Arc` 只对文本；`{:?}` 对单元、Option、Result、由这些组成的切片/数组/Vec 及可证明的派生实现；仅 `{}` 说明浮点数字；带选项的洞无说明。`Display` 的 `fmt` 若只写 `String` 之外的 writer，可能先聚合再写出；`format_args!` 有临时值/生命周期限制。
- **打印与错误信息**：`panic!` / `assert!` 只在 unconfined crate 打印消息、位置与值（`expect`/`Result::unwrap` 需要 `Debug`）；`catch_unwind` 永远不返回 `Err`；`thread::panicking` 在 hook 中也为 false；`Backtrace` 没有帧。
- **IO 与文件**：`io::read` 看不到 `stdin` 缓冲；`io::Error::other(e).source()` 为 `None`；错误码文本来自 LLVM libc 可能与其他程序不同（匹配 `raw_os_error`）；`stdout` 无 IO 契约，需要声明打印内容时用 `io::write` / `io::write_all` 或 `StdoutSession`；`stdout` 仅在 unconfined 无子句且可 panic 的 `main` 中按行缓冲；其他 abort 可能丢失未完成行；`io::read_vectored` 等只使用前 1024 个缓冲区；`send_message`/`receive_message` 最多 1024 个缓冲区。
- **`main`**：可返回 `()`、`!`、`u8`、`ExitCode` 或 `Result`；除前面几种外打印结果需要 unconfined；无参数 `main` 即入口点，库中也不能调用。
- **路径/环境/进程**：`&Path`、`Box<Path>`、`Rc`/`Arc` 的文本/路径形式都通过库结构表示；`AsRef<Path>` 是独立的 `AsPath`；`Path::new` / `OsStr::new` / 环境查询有特定参数类型；`with_extension` 对 `..a` 有特殊处理；只有 unconfined 代码能 drop `ReadDir`/`DirEntry`；`File::metadata_of` 无创建时间；`set_times` 需要 Linux 5.8；`home_dir` 只查 `/etc/passwd`；不能设置环境变量；`Args::next` 可能 panic（不 panic 用 `next_bytes`）；不能假定有参数；时钟/睡眠/socket/`process::exit` 需要 unconfined 函数；`Signals` 有七种信号；DNS 只读 `/etc/hosts` 与 `/etc/resolv.conf`；没有 `Command`。
- **线程与锁**：`spawn` 被拒绝时 abort，`Builder` 返回错误码 11 的 `WouldBlock`；线程栈大小参数以字节计、0 表示默认；`thread_local!` 首值通过栈移动（大对象放 Box）；`const` 线程本地在静态中读取除非写出来；`try_with` 仅在初始化/closure/drop panic 时 panic，`with` 是 partial 的；`Scope` 只有一个生命周期，不能借用 scope 自身；`Condvar` 无定时等待；`Promise` 可用于 total wait；`JoinHandle` 无 `thread`/`is_finished`；`Once`/`OnceLock`/`LazyLock`/`Barrier` 无层级，只供 partial 代码等待；`RwLock` guard 没有 `unlock`；`LazyLock` 体积较大；`KeyedMutex` 无层级；`Leveled` 锁无 `try_` 方法；`Mutex` 的 `Debug` 不显示值；`drop(guard)` 对带层级锁留下债务；方言有自己的 `Mutex`/`RwLock`/`Condvar`/`spawn`/`scope` 与 `sync::mpsc`。
- **集合**：集合 drop 的终止/panic 取决于元素与 hasher/分配器类型；`DefaultHasher` 对 `PathBuf`/`Ipv4Addr`/`Ordering` 给出不同于常规的数字；`BTreeMap` 占 7 个字，按 key 顺序 drop/clone；`BTreeMap` 的 `into_iter` 多节点时可能分配；`BTreeMap`/`BTreeSet` 的 `try_put` 返回条目；`BTreeMap::range` 在方言中支持借用查询，反向范围 panic；`Vec` 增长策略（满时加倍或 0→4，字节为 8，超过 1024 字节元素为 1），`Vec<T,A>` 需要 `A: Copy` 才能克隆，仅 `Global` 支持 `drain`/`splice`/`extract_if`/`leak`；`collect` 总是新建缓冲区；`VecDeque` 增长搬移、二分查找可能返回任意匹配；`BinaryHeap` 相等元素无顺序承诺；`LinkedList` 长度检查防溢出、`Iter` 占 5 字；`HashMap`/`HashSet` 一次比较 16 个控制字节，默认 hasher `FoldState` 固定种子（对抗性键用 `RandomState`），迭代顺序无承诺；`Borrow`/`Cow` 以引用为参数；`ToOwned::Owned` 无 `Borrow` 约束；`sort_by_cached_key` 只保证排列，`dedup_by` 只保证不增长；`pop_if` 仅对无副作用的闭包有说明；`into_flattened` 只说明何时 panic；部分 `extract_if` 无契约；map 的 `try_reserve` 成功不保证空间。
- **效果限制**：`spawn`、`join`、`Box::pin` 等无效果限制，受限代码不能调用。
- **不能排除**：标准流启动时已关闭导致打印落入文件；`Arc`/`Box`/`Mutex` 析构泄漏或拒绝线程后的泄漏；`Arc` 在安全侧错误计数（`make_mut` 总是克隆、`into_inner`/`try_unwrap`/`get_mut`/`upgrade` 总失败、`clone` abort）；分配器在能满足请求时拒绝（`Heap` 仅在宿主拒绝或过大时返回 `Err`）；`try_put` 在还有空间时拒绝新键；`Vec` 容量/分配器与预期不同；`spawn` 无谓失败或 abort；`Signals::new` 在无线程时失败或 `available_parallelism` 给出与 Linux 不同值；无层级 `Mutex` 永不释放；线程栈大小与指定不符。

## 分配与指针规则

- `Allocator` 接受大小与 2 的幂对齐；`alloc::allocate` 接受类型与数量；
- `Rc`/`Arc` 的 `==` 比较内容，若指针相等且自引用可能栈溢出；
- `leak`、`Box::into_raw`、`MaybeUninit::new/write` 要求 `Drop`，避免意外丢失线性值；安全代码仍可在 `Rc` 环、static、`Slot`/`Slots` 中泄漏；
- `Box::try_new_in` 失败时返回值；只有 `Global` 的 Box 能克隆、转 raw pointer 或强转为 `dyn`；
- `Arc` 计数满时 abort（类似堆满）；没有 `new_cyclic` / `increment_strong_count`；只有 sized 类型的 `Rc`/`Arc` 有 `into_raw`，且证明只能把 raw 指针交回 `from_raw`，不能读取；
- 从 `from_raw` 在 `ManuallyDrop` 中得到唯一所有者的 raw `Arc` 副本时，若另一线程在 `get_mut` 期间克隆它，会 abort（计数加锁）；保留第二个所有者避免；
- `Rc`/`Arc` 的 `dyn` 相关函数在 `RcDyn`/`ArcDyn` 中，`dyn` 必须列出 `Drop`；可达 `downcast` 等的程序无 verdict；
- `dyn Error` 的 downcast 只支持无类型参数的 struct/enum，需要 `NotGeneric`；这些方法未证明；
- `Error::source` 遍历可能 panic（未知的 dyn 与显示），可自定义带规格的链方法；
- `RcSlice`/`RcStr`/`Arc` 的文本与切片指向 `BoxSlice`/`BoxStr`，占用两块；只有切片版本可收集；
- `Waker` 拥有一字 `Task`，`from_raw` 是 prelude 中 Trait 的方法；每种 clone 都 box `RawWaker`；`will_wake` 对两个这样的 waker 为 false；永不 drop 会泄漏 16 字节；`RawWaker`/`RawWakerVTable` 只在 `std::task`；
- `Option<Waker>` 或 `Weak<dyn Trait>` 多占一个字。

## 格式化与文本规则

- `write!` 流式写出；没有方法的 `Display` impl 会栈溢出；`write_fmt` 是 final；
- `fmt` 只能写 `String`；打印或其他 writer 的 `{}` 以外洞、或 impl 无 `fmt_to` 时先聚合整个输出；其内容可能先于自身文本，panic 会丢失文本；手写 `fmt_to` 的打印也可能领先于之前的内容；
- `format_args!` 借用临时值，其类型列出洞；有洞时不能作为值返回，但可为 `Send`；分支需要相同洞或显式写 `Arguments`；`Arguments` 强制转换只在已知类型处成立且不算 `shows`；
- `let text = format_args!(..)` 中临时参数在语句末丢弃，之后不能使用 `text`；
- 宽度大于 65,535 的参数会填充，不 panic；`usize::MAX` 的宽度/精度按减一处理；
- 格式字符串必须是字面量或宏（如 `concat!`）产生；无尺寸指针只有 `&[T]`/`&mut [T]`/`&str` 有 `Pointer`；`extern` 函数指针没有 `Debug`/`Pointer`；`as_str` 对有洞的格式串返回 `None`（即使参数是字面量）；`fmt::write` 无契约，无法通过 `dyn fmt::Write` 声明内容；
- `PhantomData` 不显示类型；`DefaultHasher` 只显示名字；`dbg!` 不显示位置；多数拥有/修改集合的迭代器只显示名字；`flat_map` 显示为 `Flatten`，切片 `rsplit` 显示为 `Rev`，`Option`/`Result` 迭代器显示为 `IntoIter`；`Zip` 总是显示两侧；`Fuse`/`Flatten` 结束后 source 显示 `None`，切片 `split` 无项，`1..=3` 结束显示 `3..=3 (exhausted)`；
- `&str` 返回 `String` 的方法与 `join` 在 prelude 的 Trait 中；`Cow` 需要引用与拥有者两种类型，`Cow<'a, str>` 等为例外；
- `String::as_ref` 在期望其他类型时给出该类型，`leak` 给出共享引用；`as_mut_vec` 未证明；文本迭代器只有 `Bytes`/`Chars`/`CharIndices`/`String::Drain` 的 `Debug` 显示状态；
- `panic!`/`assert!` 只在 unconfined crate 打印消息；只有那里 `expect`/`unwrap` 显示值并要求 `Debug`；位置打印也仅在那里且路径截断到 255 字节；total 函数在那里需证明它们不失败，`const fn` 不能使用 `expect`；程序自己的 Trait 给 `Result` 同名方法会歧义；
- 无栈展开：`catch_unwind` 永不 `Err`，所有类型都是 `UnwindSafe`；hook 只对会打印的宏、expect/unwrap、`panic_any` 运行（不对越界、Option unwrap、溢出）；hook payload 总是 `String`；hook 内 panic 或另一线程同时 panic 使用默认 hook；`thread::panicking` 在 hook 中为 false；`Location::caller` 返回值不是引用，不可比较；
- `Backtrace` 没有帧，`capture` 返回禁用的，`force_capture` 返回 unsupported。

## IO、文件与进程规则

- `io::read` 不读 `stdin` 缓冲；
- Linux 错误号文本来自 LLVM libc，可能与其他程序不同；匹配 `raw_os_error`；
- `stdout` 无 IO 契约；需要声明内容时用 `io::write`/`write_all` 或 `StdoutSession`；
- `stdout` 行缓冲条件：unconfined `main` 且无子句且可能 panic（编译器末尾 flush）；`process::exit`、unconfined 的 `expect`/panic 宏也 flush；其他 abort（越界、`linux::exit_group`）会丢失未完成行；其他线程写该行时退出只短暂等待；最后一次 flush 不等待只持锁的线程，并写出其未完成内容；`io::write` 绕过缓冲；
- 没有 `io::Write` impl 能覆盖 `write_fmt`，泛型代码或 Box 每段都会获取 `Stdout` 锁；标准流有自己实现，隐藏同名 Trait；
- `io::Error::new` 只保留给定错误文本，无 `get_ref`/`into_inner`；需要 `Display`+`Debug`，只有 `Into<Box<dyn Error + Send + Sync>>` 的泛型代码要先转换；
- `io::read_vectored` 等只使用前 1024 个缓冲区；相关方法无契约；标准流逐缓冲区写；`BufWriter` 转发会填满它的列表，`LineWriter` 转发到最后含换行的缓冲区；默认 `write_vectored` 只取一个；写完 `IoSliceMut` 后没有契约说明 lender 何时拿回；
- `send_message`/`receive_message` 至多 1024 个缓冲区；不支持控制数据；地址/标志未知；
- `main` 返回值与类型见上；无参数 main 即入口；`&Path` 为 `RefPath`、`Box<Path>` 为 `BoxPath`，`AsRef<Path>` 为 `AsPath`，`RefOsStr`/`RefCStr`/`AsOsStr` 类似；未设 `as_ref_gives` 的 impl（如 `.rs`）从契约学不到东西，扩展名修改可能 panic；`Cow<CStr>` 没有 `==`/hash/`as_ref`，先解引用；路径方法/比较/哈希有基于组件的契约（`file_prefix` 除外）；`PathBuf` 解引用目标未说明，证明中用 `as_path`；
- `with_extension` 对 `..a` 的处理同 `set_extension`，不转为 `..`；
- 只有 unconfined 代码可 drop `ReadDir`/`DirEntry`；`File`/`Metadata` 的 `{:?}` 只显示部分字段；
- `File::metadata_of`/`Logged` 不提供创建时间；`set_times` 需要 Linux 5.8；`open` 拒绝 `custom_flags` 中的 `O_ASYNC`/`O_DIRECT`；`home_dir` 只查 `/etc/passwd`；`set_times`/`home_dir`/`chown` 参数未说明；
- 不能设置环境变量；`Args::next` 可能 panic，不 panic 用 `next_bytes`；不能假定有参数（包括程序名）；
- 时钟、`sleep`、socket、`process::id`/`exit` 需要 unconfined 函数；drop socket/`OwnedFd` 也需要；claim 只允许时钟，文件 claim 不允许 `thread::available_parallelism`；socket 使用 `sendto`，允许它即允许向任意地址 `send_to`；`now`/`elapsed`/`sleep` 在 Linux 拒绝时 panic，不 panic 的代码用 `try_now`/`try_elapsed`/`try_sleep`；socket 测试标记 `needs_loopback`；
- `Signals` 有七种信号，没有解除阻塞；`new` 在启动线程后失败；带 `io` 子句的函数必须 `close` 它或存入 `ManuallyDrop`；文件 claim 不允许它的调用；
- 主机名先查 `/etc/hosts`，再询问 `/etc/resolv.conf` 的服务器；文件存在但不可读时失败，但 `localhost` 无需读；不读 `nsswitch.conf`；IPv4 地址优先；`net::dns` 提供自选服务器的解析器；
- 没有 `Command`，因为逻辑不允许其调用。

## 线程与锁规则

- `spawn` 被拒绝时 abort（如 `Box::new` 堆满），`Builder` 返回错误码 11 的 `WouldBlock` 并丢弃闭包（要求 `Drop`），堆满仍 abort；
- 线程栈大小相关方法字节计、0 为默认（`ulimit -s`），只算调用栈，线程本地与运行时另占；`thread_local!` 首值移动可能用至多 16 倍大小栈（大对象放 Box）；`const` 且 `Copy` 从静态读（写出来或持有引用时不适用）；不能编译期求值的初始化被拒绝（调用 `NonNull::new`/产生 NaN 等）；省略 `const` 可修复；
- `try_with` 仅由初始化/closure/drop panic；`with` 是 partial（已证明的析构用 `access::thread_local!`）；值的 drop 必须 total，否则 `drop_at_exit` 目标失败；`LocalKey` 的第二参数与 `const_eval` 约束见 README；主线程不 drop 其 thread local，因此 `BufWriter` 不 flush；
- `Scope` 有一个生命周期，不能借用 scope 自身；方言版可借用；包装普通 `Scope` 声明 `'env: 'scope`；scoped 线程的 join 不等待其线程本地析构；作用域结束不承诺未 join 线程；全量线程计数 abort；
- `Condvar` 无定时等待；`wait` 需要无债务 guard，`wait_while` 不需要；带层级 Mutex 用 `listen`；等待是 partial，除非有 `Promise` 保证被通知；`Promise` 借用 Condvar 一次，只有发起线程可偿还债务，`Promise::spawn` 可在 `'static` 时转交；`Once`/`OnceLock`/`LazyLock`/`Barrier` 无层级；
- `JoinHandle` drop 分离线程，可能 drop 返回值，因此 `spawn` 需 `T: Drop` 且 total 调用需其 drop total；若闭包已返回，drop handle 会等待线程析构，是 `#[partial]`，total 代码用 `spawn_detached`；
- join 可能在线程释放栈前返回，`ulimit -v` 只够一个栈时下一次 spawn 可能失败；`JoinHandle` 无 `thread`/`is_finished`；`Builder::name` 无效；主线程无名；
- 方言有自带的 `Mutex`/`RwLock`/`Condvar`/`spawn`/`scope` 与 `sync::mpsc`，某些保证与普通 Rattle 不同（详见 README）。

## 集合规则

- 集合 drop 的终止/panic 仅由元素与 hasher/分配器类型决定；`into_iter` 类似（BTreeMap/Set 除外）；
- `DefaultHasher` 对 `PathBuf`、`Ipv4Addr`、`Ordering` 给出与其他程序不同的值；
- `BTreeMap` 七字长，按 key 顺序 drop/clone，`into_iter` 多节点时分配；`append` 在不重叠时搬整叶；`min`/`max` 普通 Rattle 比较所有项，方言取两端；`try_put` 返回条目；`range` 支持借用查询、反向 panic；
- `Vec` 容量策略、`Vec<T,A>` 克隆需 `A: Copy`、仅 `Global` 支持 drain/splice/extract_if/leak；`collect`/`from_iter` 总是新建缓冲；`Copy` 类型可自定义 clone，泛型需 `extend_from_copies`/`resize_with_copies` 或 `ExactClone`；`VecDeque` 增长、二分任意匹配；`BinaryHeap` 相等顺序无承诺；`LinkedList` 长度防溢出、`ExtractIf` 遗忘会丢元素；`vec![...]` 约 20 万元素触宏步数上限；`vec![zero; len]` 对字面量零优化；`Vec::zeroed` 请求零初始化；
- `HashMap`/`HashSet` 16 控制字节比较、可原地增长；默认 `FoldState` 固定种子（对抗键用 `RandomState`，建它需要 IO）；迭代顺序无承诺，控制字节与条目占两块；
- `ToOwned::Owned` 无 `Borrow`；`Borrow`/`Cow` 以引用为参数；map 查找接受 key 借用的引用（需 `HashKey`/`OrdKey` 证明一致）；`String` 多处借用不自动强制，`&&K` 需解引用；泛型只写该边界以避免双重相等；方言有自带的 `Borrow` 与查询类型；
- 查询方法在哪里/空闲容量/顺序无承诺，泛型实现需用 `specs` 中的规则；`sort_by_cached_key` 仅排列，`dedup_by` 仅不增长，`pop_if` 仅无副作用闭包，部分 `extract_if` 无契约。

## `std` 的引理库

`library/std/specs/Lemmas/` 包含：

- `BTree`、`Ordered`、`Distinct`、`Hashed`：B 树/哈希查找与去重；
- `Claims`、`Fs`、`Io`、`Streams`、`StreamsKnown`、`InMemory`、`Numbers`、`Descriptors`：IO、日志、流、描述符与内存流；
- `Debug`、`Fmt`、`Query`、`Shapes`、`Promises`、`Threadless`：格式化、查询、集合构建、线程承诺、Send/Sync；
- `Lookups`：默认哈希器 map/set 的默认 tactic 集合；
- `Net`、`Path/Lemmas`：网络地址与路径。

## 小结

`std` 的能力范围很广，但每项能力都附带明确的契约与限制。写程序时留意：**需要验证 IO/打印/文件内容 → 使用 logged 接口或 `io::write` 等有契约的方法；需要验证并发 → 使用带层级锁、Promise 与 ghost 模型；使用集合 → 查阅 README 的契约说明，不要假设未证明的行为。** 未证明的方法可达时，程序将没有 verdict 或需要 `proved = False`。
