# 类型、表达式与模式

## 类型的全貌

| 类别 | 具体类型 / 规则 |
|---|---|
| 标量 | `bool`（1 字节）、`char`（4 字节，无占位枚举优化：`Option<char>` 占 8 字节）、有符号 `i8/i16/i32/i64/i128/isize`、无符号 `u8/../usize`、`f32`/`f64` |
| 整数宽度 | `usize`/`isize` 默认按 32 位与 64 位两种可能验证；crate 根写 `#![targets("x86_64-linux")]` 后只要求目标宽度；`usize_bits` 常量命名宽度 |
| 单元/Never | `()` 单元；`!` 发散类型（`return/break/continue/panic` 等有 `!`） |
| 元组 | 任意长度；每 16 个字段计一层类型深度；13+ 字段元组拥有 `Default/Debug/Hash` 与比较 impl（影响方法查找） |
| 数组/切片 | `[T; N]` 有大小；`[T]` 无大小，只能作为引用/指针/Box 等目标（由库结构形式支持） |
| 文本 | `str` 无大小；`&str`、`Box<str>`、`String` 等有大小；文本 UTF-8 边界检查 |
| 引用 | `&T`、`&mut T`、`&pin mut T`、`&pin const T`；生命周期参数；引用本身是 `Drop` |
| 裸指针 | `*const T`、`*mut T`；解引用/读写通常需要 `unsafe` + 手写证明；`&raw const/mut` 获取 |
| 函数指针 | `fn(..) -> R`；`extern "C" fn(..)` 是独立类型且不实现 `Fn` Trait；`unsafe fn` 与其他 fn 类型规则不同；不能把函数指针转成数字/裸指针（用 `ptr::fn_addr_eq`） |
| 结构体/枚举 | 任意字段/变体；`Drop`/`Copy`/`repr` 规则；空枚举/`!`；枚举判别式打印为 `i64`（宽松时 2^63 以上为负） |
| 泛型类型 | 类型参数、生命周期参数、const 参数；关联类型/GAT；`dyn Trait`；`impl Trait`（返回/参数位置）；`Box<dyn Trait>` 等 |
| 幽灵/逻辑类型 | `PhantomData<T>`、`Owns`/`Model` 解释的契约值、ghost 参数类型（`invariants` 中提供） |

### 无大小类型与“形式（forms）”

`str`、`[T]`、`dyn Trait` 本身不是普通类型；库用结构体/枚举/别名/Trait 加属性声明形式，让 `Box<str>`、`AsRef<[u8]>` 等语法可用：

| 属性 | 放在 | 含义 |
|---|---|---|
| `#[str_form(X)]` | `G` | `G<str>` 表示 `X` |
| `#[slice_form(X)]` | `G` | `G<[T]>` 表示 `X<T>` |
| `#[dyn_form(X)]` | `G` | `G<dyn Trait>` 表示 `X<dyn Trait>` |
| `#[tail_ref_form(X, O)]` | `struct W` | `W<dyn Trait>` 无大小；`&'a W<dyn Trait>` 表示 `X<'a, dyn Trait>` |
| `#[tail_form(X)]` | `struct G` | `G<W<dyn Trait>>` 表示 `X<dyn Trait, W<dyn Trait>, O>` |
| `#[sized_form(X)]` | `G` | 无后续参数时 `G<T>` 表示 `X<T>` |
| `#[ref_form(X)]` | `enum Name {}` | `Name` 无大小；`&'a Name` 表示 `X<'a>`，`Name::f` 表示 `X::f` |
| `#[form_in(G, X)]` | `enum Name {}` | `G<Name>` 表示 `X` |

- 形式是独立项，需要自己的 impl 副本；Trait 方法作用域包含所有形式，按期望结果选合适者。
- 自定义指针可声明 `dyn_form`/`tail_form`/`tail_ref_form`，其他形式留给库。
- 方言的 `?Sized` 更受限：`?Sized` 参数永远不是 `str`/`[T]`/`dyn` 本身；`&str`/`&[T]` 可传给仅借用的 `&P`，但需库 Trait 无关联类型且不含 `Any`；`&P` 占一个字；不能对 `?Sized` 取地址/大小；impl for `str`/`[T]` 有独立限制（见方言章节）。

### 类型深度、大小与运行时表

- 所有普通类型都有大小：`&str`/`&[T]`/`Box<dyn Trait>` 是实现为两个 word 的库结构体。
- 泛型在运行时传递类型大小与方法（不是纯单态化）；可执行文件为表保留 **256 MiB 地址空间**（规则 `table_space` 可调）；`ulimit -v` 太小会 `SIGSEGV` 无消息；表不回收，填满会 abort（甚至已验证程序）。
- 类型深度选项：`--//bazel:max_type_depth` / `--max-type-depth`，默认 128；程序所有 crate 共享；泛型布局过深/过大/自含类型在运行时会 abort；递归调用叠加类型深度（impl 也算层）会触发；规则 `needs_type_depth` 声明证明覆盖的深度范围。
- 一个类型的多个 opened `dyn` 值可能需为类型组合分别建表；用块限制存活可减少表项。
- `dyn Trait` 对象安全/绑定规则见 Trait 章节；`impl Trait` 返回的实际类型需 `Unpin` 明确声明才 `Unpin`；`use<>` 用于 pin 参数函数作为值时的捕获声明。

## 线性、Drop 与 Copy（细节补充）

- 默认类型线性：值必须恰好消耗一次；移动后原位置失效；不能直接用 `_` 忽略线性字段（线性字段要被消耗，`_` 仅对可丢弃字段）。
- `Drop` 类型可离开作用域自动丢弃；`Copy` 类型可自由复制且无析构函数。`Copy` 类型仍可有自定义 `clone`，泛型需 `ExactClone` 或 `extend_from_copies`/`resize_with_copies`。
- 析构函数：`fn drop(&mut self)`（含 `pin` 字段需 `&pin mut self`）；仅编译器调用，执行后自动析构每个字段；含线性字段的类型不能实现 `Drop`；有析构体的类型不能单独移动字段，也不能是 `Copy`。
- `fn drop(&mut self);` 无体只丢弃字段；可让模式拆开类型；比 derive 更灵活但算析构体。
- `#[derive(Drop)]` 要求所有类型参数 `Drop`（即使只在 `PhantomData`）；`#[derive_where(Drop)]` 不自动加这些边界。
- 递归类型派生 `Drop` 的终止性需要类型或 crate 标 `#[total]`，并在 `proofs/Invariants.antt` 给出大小度量（如 `Tree-impl-Drop-drop-size`）。
- `#[may_dangle]`：函数/类型参数标记后，函数调用假设的借用寿命可放宽；标记的类型只能传给标记的参数，不能调用含该类型的函数指针/`dyn`，其 bound 方法可调用但 `drop` 只能丢弃；关联类型约束仍可能要求存活。
- `#[derive(Copy, Clone)]` 优化：无泛型参数且同时派生 Copy 时，派生 clone 直接复制字段，不调用字段 clone；即使 derive 顺序中 Clone 在前。
- 泄漏不违反线性：`Rc` 环、static、`Slot`、`ManuallyDrop`、`mem::forget_linear` 等可保留线性值；线性约束只保证类型系统追踪，不是无泄漏保证。
- 线性枚举匹配：每个 arm（含 panic arm）必须消耗线性字段；`for` 丢弃迭代器，线性元素用 `while let`；数组/元组模式全部字段命名时其余 `_` 字段在作用域结束丢弃；部分移动后只能用剩余字段。
- 方言模块声明的类型默认隐式 `Drop`（见 `implicit_drop` 设置）。

## 运算符与证明义务

| 写法 | 必须证明 / 规则 |
|---|---|
| `a + b`、`a - b`、`a * b`、`-a` | 不溢出（整数）；浮点需结果非 NaN |
| `a / b`、`a % b` | `b ≠ 0`，且商不溢出 |
| `a << n`、`a >> n` | `n` 非负且小于位宽；SIMD 移位按宽度取模 |
| `a[i]` | 下标在界内（`usize`/范围/切片索引规则） |
| `&a[i..j]` | 范围在界内；文本需落在字符边界 |
| `n as T` | 整数转换不截断（数值适合目标）；浮点→整数需精确（`num::casts::FloatCast` 饱和） |
| `f32`/`f64` 运算与 `sqrt` | 结果非 NaN；浮点参数仍可能是 NaN；`MaybeNan<T>` 允许 NaN |
| `Simd<T,N>` 运算 | 无需证明；整数回绕，浮点可 NaN；`/`、`%` 零 panic；`extract`/`swizzle!` 越界 panic |
| `wrapping_add` 等 | 明确回绕；`strict_*`/`unchecked_*` 有各自 panic/前提契约 |
| `MaybeNan` 算术 | 按规范化数学值定义，无 NaN 义务；`to_bits` 可读位模式 |

- 无运行时检查；违反前提是 UB/契约不成立。`const`/数组长度由编译器执行而非证明，错误是编译错误；`const fn` 调用才被检查；`const_eval` 规则用于常量/静态调用库或 `thread_local!`。
- 运算符可走自定义 Trait impl（`Add`/`Div` 等）；标准库整数/字面量提供保证结果的 impl；方言为多数运算符生成检查+原操作，少部分调用 `core` 的替代方法。
- 浮点边界：只有上述运算符和 `f64::sqrt` 有非 NaN 目标；`mul_add`、`hypot`、迭代器 `sum`、泛型 `Add` 等仍可能给 NaN；`f32::sqrt` 一般不保证非 NaN；超越函数契约用误差界（见标准库）。
- 运算符重写发生在类型检查后，原因：推断需先看到运算符（`1+2` 字面量默认类型）、`+=` 求值顺序（数字先算右操作数，其他类型/右值为引用先算左）、`a[i].f()` 的借用取决于元素类型。

## 常量、静态与编译期求值

- `const` 值在编译期执行而非证明：调用不证明 `requires`/不假设 `ensures`；运行时故障变成编译错误；证明只看到最终值，值必须满足类型不变量；要检查调用需放进 `const fn`。
- 常量含元组或别 crate 类型（如 `(1+1,2)`）时运算符仍有目标，除非规则 `const_eval = True`。
- 普通 Rattle 中常量/静态保留运算符与下标义务（方言模块内常量基本同；静态/标量常量允许生成 NaN；const 块或非标量常量中产生 NaN 被拒绝，具体例外见方言 README）。
- `static` 初始化与使用受所有权/别名规则约束：可变全局不支持 `static mut`；通过原子/锁/`thread_local!` 共享；`#[thread_local]` 仅本 crate、初始为零且仅标量/裸指针。
- 常量/静态不能依赖未证明模块？常量求值可调用 `unproved` 模块，因为证明只看值；`#[total]` 等默认不约束常量求值。
- 泛型里的常量：`const N` 不能依赖泛型参数除非只转发或来自 bound；`const MASK: usize = N - 1` 需改成函数；`const ZERO: Self` 在泛型 impl 中需函数；`const_eval` 规则限制见 Bazel 章节。
- 常量作为模式：枚举/结构常量、写出的值；受限（`None`、函数指针、自定义 `PartialEq` 的 `None` 等）；NaN 常量模式不匹配任何值；`const K: W = W(Some)` 可能不匹配 `W(Some)`。

## 控制流与表达式

- 块表达式、`if`/`else`、`if let`、`match`（含 guard）、`while`、`while let`、`loop`、`for`（消费迭代器）、`break`/`continue`（带标签/值）、`return`、`?`。
- `?` 要求 `Try`/`FromResidual` 等库 Trait（按标准库当前支持）；`Result`/`Option`/`Poll` 的 `?` 规则与普通 Rust 类似；`?` 在闭包里的类型推断可能需要显式结果类型。
- `panic!`/`assert!`/`assert_eq!`/`unreachable!`/`unimplemented!`/`todo!`/`expect`/`unwrap`：panic 直接 abort（`SIGILL`），不展开、不运行析构；普通 Rattle 的消息打印限制见下。
- `unsafe` 块：Rattle 中 `unsafe` 不是关闭验证，而是声明此处借用检查不够、需要逻辑证明；可在 `unsafe` 块中调用 `unsafe fn`/解引用裸指针/访问 `extern` 不安全函数；`extern` 函数可标 `safe` 以免除 unsafe 调用要求。
- 赋值/复合赋值/移动与 Drop 顺序：
  - 部分移动后只能使用未移动字段；解构模式命名所有字段；`_` 字段在值离开作用域时丢弃。
  - 从 `Box` 移出字段会把其他字段移到栈并释放 Box，指向其他字段的裸指针悬空；移动数组一个元素后其余元素按从前往后 drop。
  - 临时值析构顺序：2024 规则；旧 edition 的块尾表达式/`if let` 规则不同（显式指定 edition）。
  - `async` future 被丢弃时不析构已移动/借用的线性值（线性值不能跨 `await`）；`catch_unwind` 永不 `Err`。
- 闭包：
  - 可带 `requires`/`ensures`/标记；`F: Fn(..)` 调用需要证明闭包 `requires`，除非 `F: Unconditional`。
  - 捕获规则按使用字段；某些借用场景需先 `let text = self.text;`；`move` 闭包捕获全部；离线/跨线程 `Send`/`Sync` 规则见下一章。
  - `|it| panics_only_if { ⊤ } { check(it) }` 可覆盖 crate 的 panic 标记；闭包保留 crate 标记但函数 `panics_only_if` 不自动传给闭包。
- `async` 块与 `async` 闭包：
  - `async` 块可带契约子句，捕获规则类似闭包；不能捕获线性值；生命周期受函数类型参数限制；无生成器。
  - `async` 闭包返回 `async` 块，参数即块参数；不能借出捕获；改变捕获时是 `FnOnce`；`move` 时对 Copy/析构捕获有额外限制；无 `AsyncFn`、不能带契约。
  - 重复 poll 已就绪的 `async fn` future 会 panic；`#[total]` 对 `async fn` 表示每次 poll 结束；循环度量在 `suspends` 的 `await` 轮次可不下降。
- `pin!`/`Box::pin`：把值固定并得到 `&pin mut`/`PinBox`；`set` 原地丢弃旧值写新值；pin 字段随容器 pinned；`Pin::new` 仅 `&mut Unpin`；`Pin` 是 `&pin mut T`/`PinBox<T>` 别名；`&pin const` 可用 `x.reference.now`；不可 `get_unchecked_mut`/`map_unchecked`/`new_unchecked`（除非标 `pin` 字段）。

## 模式匹配细节

- 模式种类：字面量/常量、标识符绑定、`_`、`ref`/`ref mut`、`mut`、元组、结构体（简写/`..`）、枚举、切片（`rest @ ..`）、or-pattern `|`、范围（按支持情况）、`@` 绑定、`box` 不支持。
- 绑定模式默认按值/引用匹配；在引用上匹配时的 resetting patterns 是方言特性（`(_, &x)` 等价 `&(_, &x)`）；不能同时命名所有线性字段时不能匹配线性枚举分支。
- 数组/切片模式：变量绑定/可变借用会影响整个元素/数组；`rest @ ..` 与 guard 可变借用有限制；移动一个元素后数组整体受影响；不能对 `str`/slice 用 `ref all @`。
- 常量模式：整数字面量、`char`/`bool`、无字段枚举变体常量、单字段结构内常量（需派生 PartialEq、非 `#[non_exhaustive]`）；某些常量模式在方言/证明中不支持。
- 空枚举/空类型：嵌套空类型（如 `Result<u8, (Void, u8)>`）仍需对应 arm；`!` 可强制转换。
- `if let`/`while let`/`let-else`；or-pattern 每个分支类型一致；guard 中移动/借用限制；不可达 arm 仍需满足检查；`unreachable!()` 可消耗线性字段。
- `Option<char>` 等无 niche 类型不能依赖容量优化。

## 常见错误与边界

- 线性值在作用域结束未使用 → 消耗或 `Drop`；有析构体类型移出字段被拒 → `mem::take`/`Option`/`ManuallyDrop`。
- `match` 不完备 → 补 arm 或写 `unreachable!()`（若不可能且能类型检查）；线性 arm 不消耗字段 → 报错。
- 常量/静态里调用库 `const fn` 无 `const_eval` → 构建错误；常量 NaN 规则见上。
- `async` 跨 `await` 持线性值 → 拒绝；future `Send` 不满足 → 检查跨 await 持值/借用。
- 浮点证明失败 → 加 `requires` 范围/非零，或改用 `MaybeNan`；`sqrt` 需要非负/定义域前提。

## 上游依据

- `rattle/docs/REFERENCE.md`（The language、Contracts sections）。
- `rattle/library/core/README.md`（Reading a contract、Arguments with no size、What isn't proved、Rules and limits）。
- `rattle/library/std/README.md`（Rules and limits）。
- `rattle/tests/dialect/README.md`（Settings、What has no size、Limits、accepted items）。
- `rattle/compiler/proving/statements/README.md`（Invariants、facts、hidden parts、closures 等）。
