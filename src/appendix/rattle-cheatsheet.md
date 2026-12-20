# Rattle 语法速查

## Crate 布局

```text
crate/
├── BUILD.bazel
├── src/lib.rt | src/main.rt   # .rs 文件为 Rust 方言
├── specs/Lib.antt
├── proofs/Lib.antt
├── proofs/Invariants.antt
└── lemmas/                    # 可选
```

```python
rattle_binary(
    name = "program",
    deps = ["@rattle//library/std"],   # 仓库内为 "//library/std"
    # o3 = True, whole_program = True, proved = False, ...
)
```

## 入口与属性

```rust
#![dialect(Rust)]          // 进入 Rust 方言
#![total]                  // crate 默认 total
#![never_panics]           // crate 默认不 panic
#![targets("x86_64-linux")] // 支持目标（影响 usize 宽度）
#![no_std]                 // 注意：方言 root 下 core/alloc 仍指 std（若依赖 std）

#[total]                   // 不 panic、终止、不做 IO
#[never_panics]            // 不 panic
#[unconfined]              // 可退出并做任意 IO
#[partial]                 // 退出 crate 的 #![total] 默认
#[derive(Drop)]
#[derive(Copy, Clone, ...)]
#[repr(...)]               // 支持有限（无 packed/C enum/128 位）
#[inline] / #[inline(never)]
#[test] / #[should_panic(expected = "...")] / #[ignore]
```

## 函数契约

```rust
#[total]
pub fn f(x: u8, y: &mut T) -> u8
    requires { x < 9 }                          // 调用者证明
    requires named { ... }                      // 命名前置条件
    ensures { result ≡ x + 1 }                  // 返回值约束
    ensures ok { ... }                          // 命名后置条件
    total_if { x > 0 }                          // 终止条件
    panics_only_if { x ≡ 0 }                    // 仅此条件成立时才 panic；⊥ 表示不 panic
    canceled { y.new ≡ y.old }                  // async fn 取消时成立
    requires io { P }                           // 系统调用前记录
    always io { Q }                             // 每次系统调用后成立
    ensures io { R }                            // 返回时系统调用记录
    requires* { F } / ensures* { F }            // 原始内存所有权（手写证明）
    spec { λ run. ... }                         // 底层效果限制
```

- `x.now`：`&` 指向值；`x.old` / `x.new`：`&mut` 调用前/结束后值；`&pin const` 用 `x.reference.now`；
- `ghost name: { T }`：仅契约可见的参数；`ghost { from M use a };`：导入规格名字；
- `prove! { P }`：函数体内声明中间证明目标，后续用 `known.prove`；
- `#[total]` 的 `main` 不能做 IO；打印/退出用 `#[unconfined]`。

## 类型与线性

| 类别 | 行为 |
|---|---|
| 线性（默认） | 必须恰好消耗一次；不能用 `_` 忽略；不能直接离开作用域 |
| `Drop` | 离开作用域自动丢弃；可有 `fn drop(&mut self)`（或 `&pin mut self`） |
| `Copy` | 可自由复制，无析构 |

- 泛型参数默认线性；丢弃 `T` 需要 `T: Drop`；
- 线性枚举的每个 `match` 分支须消耗线性字段；panic 分支也写 `Some(_x) => unreachable!()`；
- `for` 会丢弃迭代器，线性元素用 `while let`；
- 有自定义 `Drop` 体的类型不能单独移出字段；用 `mem::take` / `Option` / `ManuallyDrop`；
- 泛型容器逐元素性质用 ghost 成员（`dropped`、`is_clone`、`total_if`、`panics_only_if`、`drop-total_if` 等）。

## 表达式与运算义务

| 写法 | 需证明 / 语义 |
|---|---|
| `a + b`、`-a`、`*` | 不溢出 |
| `a / b`、`%` | `b ≠ 0` 且商不溢出 |
| `a << n`、`>>` | `n` 在 `[0, 位宽)` |
| `a[i]` | 下标在界内 |
| `&a[i..j]` | 范围在界内；字符串落在字符边界 |
| `n as T` | 数值适合目标类型 |
| `f32`/`f64` 运算 | 结果非 NaN |
| `Simd<T,N>` 运算 | 无需证明；整数回绕，浮点可 NaN，`/` 零 panic |
| `wrapping_add` 等 | 明确回绕 |
| `MaybeNan<T>` | 允许 NaN 的浮点 |
| `const` / 数组长度 | 编译期执行而非证明；出错是编译错误 |

## 所有权与引用

```rust
let a = value;        // 移动（Copy 类型则复制）
let r = &a;           // 共享借用
let m = &mut a;       // 独占借用
let p: *mut T = ...;  // 裸指针，需要 unsafe + 手写证明
let pm = &raw mut x;  // 取裸指针
unsafe { ... }        // 与普通代码一起验证，不是关闭检查
```

- 部分移动：移动字段后只能使用剩余字段；
- 解构模式命名所有字段；`_` 字段会按离开作用域处理（线性字段不行）；
- `Evil` 借用规则见参考文档；`#[may_dangle]` 用于放宽析构借用；
- 引用、切片、`dyn` 的借用拆分/生命周期以编译器为准。

## 数据结构与模式

```rust
#[derive(Drop)]
struct Point { x: i32, y: i32 }

enum Step { Next(Ticket), Stop }

match x {
    Some(v) if v > 0 => ...,
    Some(_rest) => ...,
    None => ...,
}
```

- 没有 `union`、`static mut`、`repr(packed)`、C 枚举 `repr`、`asm!`；
- 没有 `str`/`[T]`/`dyn Trait` 类型；用 `&str`、`&[T]`、`Box<dyn Trait>` 等（由形式属性支持）；
- `Option<char>` 占 8 字节；
- `Model` 定义契约数学值；`ghost` 字段写不变量：
  ```rust
  pub struct Even { n: u8, ghost even: { n % 2 ≡ 0 } }
  impl Model for Even { ghost Value = { ℕ }; ghost Even = { λ n. n }; }
  ```

## Trait 与泛型

```rust
pub trait Score {
    ghost value: { Self → ℕ };
    fn score(&self) -> u8 ensures { result ≡ value self.now };
}

impl Score for Card { ghost value = { λ it. it.rank }; fn score(&self) -> u8 { self.rank } }

pub fn best<T: Score>(x: &T, y: &T) -> u8
    ensures { result ≡ specs.larger (T-Score.value x.now) (T-Score.value y.now) }
{ ... }

impl Ord for Point as ByX { ... }   // 命名 impl
```

- Trait 法则：`PartialEq`/`Eq`/`PartialOrd`/`Ord`/`Hash` 手写实现需证明；规格在 `specs/Impls.antt`，证明在 `proofs/Impls.antt`；
- `Clone` 用 `ghost is_clone`、`ExactClone` 等描述；
- `F: Fn(..)` 调用需要闭包 `requires`；`F: Unconditional` 免除；
- 泛型证明一次覆盖所有满足边界的类型；单态化只是优化；类型深度默认 128；
- `dyn` 用形式属性（`dyn_form` 等）映射到有大小结构体。

## 闭包、异步、Pin

```rust
let next = |n: u8| -> u8
    requires { n < 9 }
    ensures { result ≡ n + 1 }
{ n + 1 };

async fn f(x: &mut u8) -> u8
    requires { x.old < 255 }
    ensures { ... }
    canceled { x.new ≡ x.old }
{ ... }

impl Future for Pause {
    type Output = ();
    fn poll(&pin mut self, cx: &mut Context<'_>) -> Poll<()> { ... }
    fn finish(pin self) {}
}
```

- future 经 `&pin mut` 轮询；pin 字段用 `pin` 标记；`Pin<&mut T> = &pin mut T`，`Pin<Box<T>> = PinBox<T>`；
- 线性值不能跨 `await`；`async` 块/闭包捕获规则与闭包类似；
- `async fn` 的 `#[total]` 表示每次 poll 结束，不是 future 最终完成；
- 重复 poll 已就绪 future 会 panic；
- `async` 闭包不能带子句、不能借出捕获、无 `AsyncFn`；
- 手写 `Future` 时 `Waker` 方法可能 panic、`Waker` 无契约。

## 线程、锁、SIMD

```rust
let locked = Mutex::with_level(tally);   // 层级由 Invariants.antt ghost 参数提供
let guard = locked.lock();
guard.unlock();

let simd: Simd<f32, 8> = ...;            // N 为 2 的幂，≤64
```

- 普通 `Mutex` 安全但可能死锁；`Mutex<T, Leveled>` + `#[total] main` 证明无死锁；
- `join` 像获取锁；`this-call.lock_limit` 限制可等待层级（堆=0，锁=层级+1，JoinHandle=层级）；
- `JoinHandle` 丢弃 detach；`spawn` 要求 `T: Drop` 且丢弃 total；
- `Relaxed` 在模型中表现为 acquire/release；
- `Simd<T,N>` 运算无需证明；`LaneCount<N>: SupportedLaneCount` 不给证明 `N` 范围；
- 原子不变量、线程本地、`Condvar` 等详见标准库章节。

## 模块、导入、宏

```rust
mod foo;                 // 找 foo.rt / foo.rs / foo/mod.rs（不能同时两种）
use crate_or_path::Item;
ghost { from Rattle.CRATE.specs use name };
```

- `.rs` 文件：不能写契约、ghost、`#![dialect(..)]` 或 `#[total]` 等标记；改名为 `.rt` 并加 `#![dialect(Rust)]`；
- `.rt` 只支持 `cfg(test)`；`.rs` 支持 `cfg`/`cfg_attr`/`cfg!`；
- 宏规则可以写契约/ghost/标记，但有限制（见[宏与编译期](../part4/macros.md)）；
- `rattle expand ROOT --crate-name NAME --output FILE` 查看宏展开。

## 常用标准库与工具

- `Vec`/`String`/`Box`/`Option`/`Result`/`HashMap`/`BTreeMap`/`Arc`/`Mutex`/`File`/`io`;
- `Slot<T>`、`Seen<T>`、`MaybeNan<T>`、`Simd<T,N>`、`Owns`、`Model`、`Allocator`;
- `std::lang::rust` 为方言的宽松比较/集合；`std::lang::rust::native` 为有法则版本；
- 命令：`NAME.dev`、`--only PREFIX`、`--unproved [--incremental|--watch]`、`--fuel 0`、`rattle --help`。
