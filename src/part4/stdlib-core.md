# core 标准库

`core` 是每个 Rattle crate 都会得到的基础库：语言自身需要的东西，以及一切不需要堆的设施。`Box` 与 `Vec` 在 `alloc` 中，`Arc`、IO 与线程在 `std` 中，`std` 建立在 `os` 与 `heap` 之上。本章依据 `library/core/README.md` 与相关源码，梳理 `core` 的定位、契约记号与边界。

## 设计要点

- **它是普通 Rattle**：只有 `src/intrinsics.rt` 与 `src/operations.rt` 没有函数体，每次调用对应一个 MIR 操作；后者是公开的，且全部是 `unsafe`。
- **`unsafe` 代码声明自己拥有什么**：类型通过 `impl Owns`，函数通过带星号的子句（`requires*` / `ensures*`）。
- **`Allocator` 借出块并发放一次释放权**：针对地址、大小与对齐；`specs/Lemmas/Unsafe/Allocator/Safety.antt` 证明它排除了 use-after-free 等错误。只要实现把账本（ledger）保持私有，就无法伪造释放权（`heap` 即如此）。生命周期处理、重新分配、分配零初始化页等都有对应规则。
- **不依赖操作系统**：`core` 没有堆、锁或线程本地变量，其证明不假设线程或内存映射。它唯一的系统调用是 panic 的 `report`（裸平台可留空），并假设存在原子操作。目前还没有内核链接示例，因为唯一宿主是 Linux，每个 crate 的 MIR 都按该目标类型检查。

## 阅读契约的记号

`core` 与 `std` 共用一套契约记号（`library/core/README.md#reading-a-contract`）：

| 记号 | 含义 |
|---|---|
| `x.now` | `&` 指向的值 |
| `x.old` / `x.new` | `&mut` 调用前/借用结束时指向的值 |
| `total_if` / `panics_only_if` | 调用何时必然返回、何时可能 panic |
| `spec defaults` | 证明上述两项已提供 `#[total]` 所需的一切，因此不需要更多证明的调用者不必证明任何东西 |
| `this-call.lock_limit` | total 调用可等待的层级上限；堆计为 0，Mutex 为层级+1，`JoinHandle` 为其层级 |
| `AreAlive stages this-call` | 指定阶段的线程本地变量尚未析构；阶段表示析构顺序中的位置 |
| `partial_triple` / `total_triple` | `spec` 中同时绑定线程账本（调用前后持有的锁）的三元组 |
| `acquiring` / `releasing` | 返回时持有锁或归还锁的普通三元组；它们说明何时是 total，因此函数标记为 `#[partial]` |
| `requires io` / `ensures io` | 调用者的系统调用历史（`io.old` / `io.new`）；File 只包含与 claim 相关路径调用，`main` 的 `ensures io` 用包含全部调用的 `io.log` |
| `always io` | 在函数自身调用或它打开的文件的调用之后成立；不涉及传入的 File；常见形态有 `Own`（未打开文件）与 `Kept` |
| `requires*` / `ensures*` | 手写证明中函数获取/归还的所有权 |
| `spec rows` | 手写证明中签名类型不足以表达所有权时使用的三元组；可能要求 `MayAllocate` / `IsUnlimited` |
| `x-model` / `x-mir` | 逻辑看到的值与 MIR 看到的值 |
| `T-name` / `Self-mir` | 类型的名称 / MIR 表示；`x-source.name` 是 `x` 的类型名 |
| `T-decode ends` | 从模型解码到普通子句看到值的函数 |
| `lifetime-a` | 生命周期 `'a` |
| `D-is_total` | trait 对象 `D` 是否保证方法返回 |

`impl Owns` 给出 `Value`（契约看到的值）、`decode`（从模型读取值）、`definition`（拥有者、`&` 与 pinned place 分别拥有什么）；可选成员包括 `ghost agrees`、`is_elastic`、`facts`、`keeps_invariants`、`reads_ends`、`allows`（带类型的 ghost 参数）。此外还有：

- `#[unconfined]`：可退出并做任意 IO（方言默认开启）；
- `is_elastic`：内部借用可仅在一个分支逃逸（生成证明只对 `Box` 自动知道）；
- `Copy` 的 impl 若类型带 `Owns`，会产生以该 impl 命名的目标；
- 带 `Owns` 且是 `Send`/`Sync` 的类型有 `NAME-threads` 目标（证明其定义不包含 `fhere`、只拥有 `Send` 类型、只共享 `Sync` 类型），自动 tactic `hlevel by_shape` 可尝试，或提供 `NAME-threads-by_hand`；
- 每个 `unsafe impl` 都有目标，说明其边界提供类型所需的性质（可能由求值决定）。

## 无尺寸类型的「形式」（forms）

`str`、`[T]`、`dyn Trait` 不是类型；为了让 `Box<str>`、`AsRef<[u8]>` 等写法可用，库中的结构体/枚举/别名/ Trait 可以声明「形式」：

| 属性 | 放在 | 含义 |
|---|---|---|
| `#[str_form(X)]` | `G` | `G<str>` 表示 `X` |
| `#[slice_form(X)]` | `G` | `G<[T]>` 表示 `X<T>` |
| `#[dyn_form(X)]` | `G` | `G<dyn Trait>` 表示 `X<dyn Trait>` |
| `#[tail_ref_form(X, O)]` | `struct W` | `W<dyn Trait>` 无尺寸；`&'a W<dyn Trait>` 表示 `X<'a, dyn Trait>` |
| `#[tail_form(X)]` | `struct G` | `G<W<dyn Trait>>` 表示 `X<dyn Trait, W<dyn Trait>, O>` |
| `#[sized_form(X)]` | `G` | 没有后续参数时 `G<T>` 表示 `X<T>` |
| `#[ref_form(X)]` | `enum Name {}` | `Name` 无尺寸；`&'a Name` 表示 `X<'a>`，`Name::f` 表示 `X::f` |
| `#[form_in(G, X)]` | `enum Name {}` | `G<Name>` 表示 `X` |

- Trait 方法作用域包含所有形式，期望结果类型选出合适者；
- 形式是独立项，需要自己的 impl 副本；
- 自定义指针类型可以声明 `dyn_form`、`tail_form`、`tail_ref_form`（如果形式也是自己的）；其他形式属性仅供库使用。

## 已证明与未证明的边界

`core/README.md` 的 "What isn't proved" 列出了详细缺口。重要的有：

- **函数指针调用的终止性**尚不能普遍证明；`Waker::wake_by_ref` 可能 panic（因为 `Waker` 对其 task 方法无承诺），所以 `cancel` 中的 `Pause` 是「不唤醒的 pending」；
- 限制效果的函数不能调用 `Allows.antt` 中 `unrestricted` 的方法（包括 `downcast_ref`、`Waker` 方法、`partition`、`unzip` 等）；闭包受自身 crate 的 `Allows.antt` 约束；
- `try_from` 只有部分类型说明结果；`from` 也只在特定 impl 上提供 `from_gives`；
- 契约看不到 `Cell` / `RefCell` / `OnceCell` 内部（即便被拥有）；`KeyedCell` / `KeyedOnce` 提供受控替代；
- `Cell` 只有宽松比较；
- 排序/`select_nth_unstable` 的闭包可能带 `requires`；`sort_by_cached_key` 只保证是排列，`dedup_by` 只保证不增长；
- UTF-8 编解码、检查、解析整数/浮点、切片、ASCII 类/大小写、trim、lines、搜索/分割（闭包模式除外）等有契约；Unicode 大小写结果无契约；浮点最少位数打印有往返契约；
- 部分切片方法无契约（`fill_with`、`is_sorted_by`、`is_sorted_by_key`、`as_ptr_range`、`Option::as_mut_slice`）；`element_offset` 可能 panic；`as_flattened` 需调用者限制长度；切片末尾值在某部分借为数组后未知（`slice::chunk_at_mut` 例外）；
- `array::from_mut`、`array::repeat`、`future::pending`、`poll_fn` 无契约；
- 迭代器：整数范围、切片/Vec/Option/Result/bytes/chars/char_indices 及 `iter` 适配器/源描述了 yield 内容；`dyn Iterator` 没有；`find`/`fold`/`for_each`/`collect` 等在 `remaining` 有限时可证明终止（`total_loops` 示例）；`partition`、`rfold` 等未证明终止；`count`/`last` 默认方法可能 panic；
- `Iter` 的 `nth`/`nth_back` 在每步有标记时可证明终止与不 panic；覆盖这些方法需匹配标记；
- `sum`/`product` 等只对整数、Option/Result 等说明结果；closure 的终止与 `by_ref()` 位置无契约；`size_hint`、直接调用 `from_iter`/`Sum::sum`/`Product::product` 无契约；
- `mem/unproved.rt`、`object` / `any::outline` 的 `unproved` 模块、`slice::align_to`、`offset_of!` 等无契约或无证明，可达时无 verdict；
- `align_offset`、`Cell::as_ptr` 等未说明结果；派生 `Drop` 对递归/带模型或不变量的类型不自动展示字段行为；
- `SupportedLaneCount` 不让证明知道 `1..=64`；泛型 lane 代码需自己要求或使用有契约的方法。

## 内存与原子规则摘要

- `Slot<T>`：契约才知道是否已满；覆盖/丢弃满槽会泄漏值（无目标阻止泄漏）；
- `#[thread_local]` 只能在本 crate 使用，初始为零，只适合数字、bool、裸指针；命名需要 `unsafe`（借用检查器会允许跨线程移动借用 future，只有证明能拒绝）；
- 原子不变量通过 `load`/`store`/`swap`/`fetch_add`/`compare_exchange` 传递；其他方法没有证明行；需要操作顺序/线程已见值时使用 `history_row`；
- 64 位原子要求 64 位目标；`fetch_and`/`fetch_max` 等重试方法为 partial；不可能的 ordering 静态拒绝，动态/常量传入不拒绝但运行时只表现为 release；
- `Allocator` 接受大小和 2 的幂对齐，而不是 `Layout`；
- `transmute` 运行时比较大小；没有 volatile 访问；
- 常量在不同于运行时的地址计算，因此部分 raw pointer 方法不是 `const`；常量的代码可用 `transmute`、`zeroed`、`MaybeUninit`，但不能持有已写入的 `MaybeUninit`；
- `hint` 只有 `spin_loop` 与 `black_box` 有效；
- `size_of` / `align_of` 只通过边界提供目标，具体数值需要常量；`size_of_val` / `align_of_val` 不接受切片/文本；
- 函数指针不能转换为数字（用 `ptr::fn_addr` / `fn_addr_eq`）；`extern` 函数指针不能比较/哈希；
- `needs_drop` 对 `Copy` 丢弃类型、元组/数组/单元/字段展示类型的字段为 false，`MaybeUninit` 也为 false（但常量不能丢弃非 Copy 的 `MaybeUninit`）。

## 数字、切片、文本与迭代器规则摘要

### 数字

- 运算符 Trait 通过 `gives` 说明结果；`String`、`Duration`、数字的 impl 提供；整数的 `sub`/`div`/`rem` 还报告检查通过；
- 整数算术、除法、移位、幂、对数、根有精确契约；`usize`/`isize` 的宽度以 `usize_bits` 命名；
- 字节表示、计数、旋转、交换、反转位等有契约（`usize_bits` 对字长）；`isolate_lowest_one`/`isolate_highest_one` 无契约；
- `Wrapping`/`Saturating` 说明方法结果，但不说明位运算、赋值/借用运算符；
- `MaybeNan` 提供按值算术、比较、`Default`；`FloatCast` 无前置条件；浮点字节即位模式；
- 未定义契约的浮点方法包括 `is_normal`、`is_subnormal`、`to_degrees`、`to_radians`、`abs_sub`、`to_int_unchecked`、`algebraic_` 等；整数的 `min_value`/`max_value` 无契约；
- 浮点超越函数并非总是最近浮点：`exp`/`log`/`sin`/`cos` 等被证明给出距真值 `2^56`（`f32` 为 `2^52`）内最近的浮点，并有 IEEE 特殊情形；`_nearest` 方法给出正确舍入，`_almost_nearest` 给出较弱保证；慢路径与栈使用见 README；
- `Simd` 浮点有 `exp` 等逐 lane 方法；`exp_faithful` 等每个 lane 得到附近两个浮点之一；
- `f64::sqrt` 在普通 Rattle（方言外）要求结果非 NaN；`f32::sqrt` 与部分函数无此要求；
- 浮点 `midpoint` 只说明计算方式，不证明最近浮点；`Rem` 由库实现并证明与 MIR 一致。

### 切片与文本

- `==`/`<`/`cmp`/`starts_with`/`ends_with` 对 16+ 标量按块处理，短于 256 字节时一次操作；`contains`/`is_sorted` 按 32 块；块外比较顺序与短路行为是测试而非证明；
- `select_nth_unstable` 最坏 O(n log n)；排序在比较矛盾时不 panic；
- 文本搜索线性时间未证明；没有 `&mut str`；`matches` 在 `None` 后再调用会重新搜索等边界；
- `slice::pairs_mut` 是库新增：按 `(&key, &mut value)` 借出元素对，支持键不变量的类型。

### 迭代器

- 适配器闭包/源/未到达项/已结束内部迭代器/`nth_back` 跳过项/未完成 `collect` 的丢弃顺序无承诺（即使 `take(0)`）；排序、map、堆、`strip_prefix`、`trim_matches` 等不承诺比较次数/顺序/方向；
- `Iterator` 只能覆盖 `size_hint`、`nth`、`nth_back`、`count`、`last`；后四者覆盖需证明与 `next` 一致（`specs/Lemmas/Traits/Skipping.antt` 提供无契约 impl 的答案）；
- 跳步优化只对特定迭代器/适配器成立（范围、bytes、切片 iter/iter_mut/Vec into_iter/repeat 的 nth 等）；其他如 enumerate、dyn 逐项推进；
- `zip` 总是先推进第一个迭代器再发现第二个结束，即使长度已知；`fuse`/`flatten` 在结束后不会再次调用 `zip`；
- 无 `advance_by`；部分适配器在 `nth`/`count`/`last` 会逐项；`min`/`max` 总是逐项；`repeat_n` 的 `count`/`nth`/`nth_back` 会克隆跳过的项；
- `next_if_eq` 只与同类型比较；带 `start_collecting` 的集合 `collect` 逐项且不调用 `from_iter`；`partition`/`unzip` 需要元素可丢弃；
- `Flatten` 有第二个参数表示元素转换后的迭代器；`Box`/`&mut dyn Iterator + Drop` 也是迭代器；
- 闭包捕获与 `dyn` 迭代器的契约限制见 README。

## `core` 的引理库

`library/core/specs/Lemmas/` 提供大量其他 crate 可用的引理，按主题组织：

- `Auto`：默认 tactic `auto` 及组合（`with_powers`、`with_lists`、`with_elements`、`with_exact_clones`）；
- `Lists`、`Sorting`：列表与排序事实；
- `Numbers/`：十进制解析、浮点范围、整数位/数字/幂、lane 级性质、SIMD、扩宽、初等函数性质；
- `Objects/`：trait 对象、尾部布局、类型码、`TypeId`；
- `Steps/`：手写证明中调用/参数/结果/allocation 的引理；
- `Text/`：UTF-8 唯一解码、字符编码、字符串模式、合法性保持；
- `Traits/`：闭包调用、克隆、比较、列表比较、循环比较、迭代器排空、浮点比较、fold hash、哈希法则、偏序、迭代器步进、`nth`/`count` 等跳过方法、`Listing`（fold/count/搜索/collect 的列表结果）；
- `Threads/`：原子调用、原子共享、计数、首值、最新调用、不变量合并、线程本地单元、Send/Sync、字读取；
- `Unsafe/`：分配器、元素、空洞、内存、rooms、切片、零初始化、`Written` 等。

写自己的引理时，先在这些目录中搜索是否已有类似结论，或直接复用其命名与组织方式。

## 小结

`core` 是 Rattle 验证能力的地基：它既有大量已证明的精确契约，也明确列出了未证明的角落。阅读标准库代码时，把 `README.md` 的 "What isn't proved" 与相应的 `specs/` 当作契约的一部分；当你的程序依赖某个未证明方法时，该依赖会反映在 verdict 中（无 verdict 或需要 `proved = False`）。
