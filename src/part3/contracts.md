# 契约详解

契约写在函数签名之后、函数体之前，由若干子句和属性组成。本章整理常见的写法与规则；完整的语言参考见 Rattle 仓库的 `docs/REFERENCE.md`。

## 基本属性与子句

| 写法 | 含义 |
|---|---|
| 不写契约 | 函数没有未定义行为、不通过参数或静态变量之外的方式做 IO；但可能 panic 或永不返回 |
| `requires { P }` | 每个已验证的调用者都必须证明 `P`；运行时不做检查 |
| `ensures { Q }` | 如果函数返回，`Q` 成立 |
| `#[never_panics]` | 函数不会 panic |
| `#[total]` | 函数不会 panic，并且只要没有线程被饿死就会终止。系统调用可能阻塞，所以 total 代码不做 IO |
| `#[unconfined]` | 函数可以退出并做任何 IO，例如 `println!` |

可以在 crate 级别设置默认值：`#![total]` 或 `#![never_panics]`。用 `#[partial]` 让某个函数（包括 `main` 或类型派生）退出 `#![total]` 的默认要求。`#![total(derives)]` 只覆盖标准派生、常量和静态变量里的闭包，不覆盖你或宏手写的函数体。

对泛型函数，`#[total]` 等标记会假定其边界方法的同类性质，包括从未调用的方法。如果不调用任何边界方法，可以用 `total_if { ⊤ }` 和 `panics_only_if { ⊥ }` 表达不需要调用者证明任何东西。

## 更多子句

| 写法 | 含义 |
|---|---|
| `ensures sum { result.0 + result.1 ≡ n }` | 命名子句。目标名为 `returns-clause-sum`；调用者得到的事实是 `.ensures.sum`；未命名时为 `.ensures.value` |
| `ghost limit: { ℕ }` | 只出现在契约中的 ghost 参数，由调用者的 `Invariants.antt` 提供，例如 `below-ghosts = record { limit = 5 }` |
| `total_if { forever ≡ false }` | 如果条件成立，函数终止；total 调用者会产生 `-ends` 目标 |
| `panics_only_if { n ≡ 0 }` | 如果函数 panic，则该条件成立；写 `⊥` 表示不 panic |
| `canceled { n.new ≡ n.old }` | 用于 `async fn`：future 在就绪前被丢弃时该条件成立 |
| `requires io { io.old ≡ [] }` | 对调用者已有的系统调用记录提出要求 |
| `always io { P }` | 函数每次系统调用之后 `P` 都成立 |
| `ensures io { length io.new ≡ 1 }` | 函数返回时对其系统调用记录提出结论 |
| `requires* { .. }` / `ensures* { .. }` | 对原始内存的获取或归还，需要手写证明 |
| `spec { λ run. limited_to (λ _ _. no_effects) this-clauses run }` | 限制调用可以做什么，其他子句是它的语法糖 |

子句可以紧跟在签名和 `where` 之后，以任意顺序出现。跨多行的子句必须从 `{` 下方开始。

## 引用与变化

- 对 `&`，`x.now` 是它指向的当前值。
- 对 `&mut`，`x.old` 是调用时的值，`x.new` 是借用结束时的值。
- 对 `&mut [T]`，`old` 与 `new` 长度相等。
- 对 `&pin const T`，契约用 `x.reference.now` 指向的内容。

```rust
pub fn push(&mut self, value: T)
    ensures { self.new ≡ self.old ++ [ value ] }
```

## `ghost` 导入与路径

`.rt` 文件里可以用 `ghost` 块导入契约需要的定义：

```rust
ghost { from std.List use map };
```

也可以一次导入多个名字：

```rust
ghost { from Rattle.CRATE.specs use larger };
```

在 AnTT 文件中，导入位于文件开头：

```text
from RattleGenerated.Prelude use List, length, ℕ, ◌>◌, ◌≡◌
from Rattle.CRATE.specs.Sizes use IsSmall, limit as bound
use Rattle.core.specs.Text.Utf8 as utf8
```

要点：

- **`RattleGenerated.Prelude` 提供子句默认可见的名字**：`ℕ` 来自 `Prim.Native.Nat`，`length` 来自 `native.List`。AnTT primer 中 `std.Nat` 的 `ℕ`、`std.List` 的 `length` 不适合直接用在子句中。
- **路径必须写完整**：另一个 `specs/` 文件是 `Rattle.CRATE.specs.File`，`proofs/` 文件是 `Rattle.CRATE.crate.proofs.File`。
- **`pub mod File` 不会让子句写 `specs.File.name`**；需要在 `specs/Lib.antt` 写 `pub from File use *`，或者 `pub use Rattle.CRATE.specs.File as file`。
- **库契约中的 `specs` 指该库自己的 specs**；引用 `specs.utf8.encode` 时要按库的 `specs/Lib.antt` 导出的路径导入。
- **`ghost` 块不能导入与库同名的名字**（如 `text`、`native`、`std`），用 `as` 改名；从这些库导入内容是允许的。
- **命名模块必须有独立文件**；只有 `mod _` 可以有缩进体。
- **证明可以看穿 `abbrev`**；对 `unfoldable` 定义，需要在签名下写 `unfolding NAME`，其他定义在模块外保持不可见，应在定义旁写 `pub` 引理。

## 保留字与有符号整数

AnTT 保留了一些词，在契约里用参数时要用 `«»` 标记，例如 `«data»`。完整保留字列表包括：

`data`、`record`、`module`、`package`、`open`、`elim`、`axiom`、`abbrev`、`unfold`、`unfolding`、`unfoldable`、`ruleset`、`mutual`、`infix`、`infixl`、`infixr`、`Type`、`coe`、`fcoe`、`tcoe`、`com`、`hcom`。

已验证函数的参数还不能叫 `deriving`。函数名本身是保留字时，证明文件也要用标记，例如 `abbrev pub «open» {𝓁} : open-given {𝓁, _}`。

有符号整数在契约中是 `ℤ`，使用自己的运算符：

```text
x <ℤ pos 100
x +ℤ pos 1
```

`-5` 写作 `pos 0 -ℤ pos 5`。这个 `ℤ` 来自 `RattleIntegers.Integer`，不是 `std.Int`。

## 契约描述不了什么

契约不能排除栈耗尽；只有特殊的 limit 可以排除堆中止（例如使用 `try_` 方法的代码）。一个 generic 函数的契约会假定它调用的 trait 方法也满足契约。线程、`async` 和 IO 有各自的限制与子句。

对于 `#[total]` 的终止保证，前提是公平执行：没有线程被饿死。`main` 使用 `println!` 时必须是 unconfined，因此不能同时是 total 或带 `ensures`。

## IO、锁与取消

契约可以描述系统调用、锁和异步取消：

- `tests/programs/cat`：IO 契约，以及 `std` 的 `specs/Lemmas/Io.antt`；
- `tests/programs/counter`：锁、线程与级别；
- `tests/programs/cancel`：`async`、跨 `await` 借用、pinning 与取消契约；
- `tests/programs/keyed`：用 ghost 代数状态证明 channel 的投递内容；
- `library/core/README.md#reading-a-contract`：契约记号读法；
- `compiler/proving/statements/README.md`：子句与 limit 的完整参考。

## 一个细节：unconfined crate

通常，没有 IO 子句的函数默认不做 IO。但有一个例外：如果 crate 的根是 `.rs` 文件，或者根文件是带 `#![dialect(Rust)]` 的 `.rt` 且其 `main` 没有子句或由宏生成，那么这个 crate 中任何没有 IO 子句的函数都是 unconfined 的，即使它位于普通 Rattle 模块中。这样的 crate 称为 **unconfined crate**。

库也可能受影响：如果库根是 unconfined crate，受约束的代码不能调用那些函数。避免这种情况的方法是给库一个普通 Rattle 根文件（例如 `mod all; pub use all::*;`），再把 `#![dialect(Rust)]` 放进 `all` 模块里。

下一章介绍如何用不变式与模型让契约表达类型必须始终满足的性质。
