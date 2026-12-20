# 契约详解

契约写在函数签名之后、函数体之前，由若干子句和属性组成。本章整理常见的写法与规则；完整的语言参考见 Rattle 仓库的 `docs/REFERENCE.md`。

<figure class="diagram">
  <img src="../images/contract-clauses.svg" alt="动画图解：调用者必须证明 requires；函数体在证明目标约束下执行；返回时调用者获得 ensures 中的 result 与 x.new 等事实">
  <figcaption>图：契约子句的方向。琥珀色 <code>requires</code> 由调用者证明后交给函数；绿色 <code>ensures</code> 在函数返回后成为调用者可用的事实。</figcaption>
</figure>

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

## 子句的完整语义

### 作用与默认值

| 子句/标记 | 调用者必须证明 | 函数返回后可用 | 说明 |
|---|---|---|---|
| 无 | 无（只保证安全） | 无 | 可能 panic 或永不返回 |
| `requires { P }` | `P` | — | 运行时无检查 |
| `ensures { Q }` | — | `Q` | 仅当函数返回时成立 |
| `#[never_panics]` | — | 不会 panic | 可被 crate 级 `#![never_panics]` 设为默认 |
| `#[total]` | — | 不 panic 且终止（公平执行下） | 不做 IO；可被 `#[partial]` 取消默认 |
| `#[unconfined]` | — | 可退出并做任意 IO（如 `println!`） | 可由 crate 级/方言默认开启 |

对 `main` 而言，`#[unconfined]` 的 `main` 不能用 `#[total]`，也不能有 `ensures`（因为它可以退出/做 IO）。功能契约应放在它调用的纯函数上，`main` 只负责 IO 与退出码。

<figure class="diagram">
  <img src="../images/effects-matrix.svg" alt="动画表格：total 不 panic、终止且不做 IO；never_panics 只保证不 panic；unconfined 允许退出和任意 IO；partial 撤销 crate 默认 total">
  <figcaption>图：四种标记的保证对照。动图依次高亮每一行，帮助区分「不 panic」「终止」「可 IO」「覆盖默认」几个容易混淆的维度。</figcaption>
</figure>

### 命名子句与 ghost 参数

- `ensures name { Q }`：目标名为 `returns-clause-name`，调用者得到事实 `.ensures.name`；无名子句得到 `.ensures.value`。
- `requires name { P }`：同样可以命名，便于在证明中引用与在调用处组织事实。
- `ghost name: { T }`：只出现在契约中的参数，调用者的 `Invariants.antt` 给出其值。常见于：
  - 传递锁层级（`Mutex::with_level`）；
  - 传递规格参数（`below-ghosts = record { limit = 5 }`）；
  - 为带 claim 的 `File` / 通道提供语义。

### 终止性与 panic 条件

- `total_if { P }`：如果 `P` 成立，则函数终止。`total` 调用者会得到 `-ends` 目标，需要证明 `P`。
- `panics_only_if { P }`：如果函数 panic，则 `P` 成立；写 `⊥` 表示不 panic。
- 对泛型函数：`total_if` / `panics_only_if` 通常组合边界方法的对应事实，例如 `T-Score.score-total_if this-call x × ...`。
- `#[partial]` 取消 crate 默认的 `#![total]`，用于确实无法保证终止或需要 IO 的函数。

### 异步与 IO

- `canceled { C }`：`async fn` 的 future 在返回 `Ready` 前被丢弃时，`C` 成立。常用于保证 `&mut` 借用被恢复（参见 `cancel`）。
- `requires io { P }` / `ensures io { Q }` / `always io { P }`：描述系统调用日志。详见 [IO 契约精读](io-contracts.md)。
- `requires* { F }` / `ensures* { F }`：描述原始内存所有权（需要手写证明）。
- `spec { λ run. ... }`：最底层的契约形式；`limited_to` 可限制调用可以做什么（例如不允许分配/不允许 panic/不允许某类系统调用）。多数日常代码无需直接写。

### 模块的 limit

一个模块/函数可以通过 `spec` 与 `Allowances.antt` 限制效果：

- 例如禁止堆中止的代码不能调用 `specs/Allows.antt` 中列为 `unrestricted` 的方法（包括 `downcast_ref`、`Waker` 的方法、`partition`、`unzip` 等）；
- 闭包受其自身 crate 的 `Allows.antt` 限制，而不继承其所在函数的限制；
- 极限相关机制用于证明「不会因堆耗尽而 abort」之类更强的性质，学习阶段先了解存在即可。

## 类型、Trait 与 impl 的契约位置

契约不只在函数上：

- **类型不变量**：`ghost` 字段（见[不变量与模型](invariants.md)）。
- **模型**：`impl Model` 的 `Value`、`Model` 成员定义契约看到的值。
- **Trait**：
  - Trait 方法可以有 `requires` / `ensures` / 标记；
  - Trait 可以声明 ghost 成员（`ghost value: { Self → ℕ };`）或 ghost 常量；
  - impl 定义 ghost 成员并证明方法契约；
  - Trait 的默认方法在每个 impl 中都会被验证，除非标为 `final`；
  - 对 `dyn Trait`，调用使用 Trait 的契约；对象安全与绑定规则限制可出现的返回类型与泛型方法。
- **派生**：
  - 派生 `PartialEq`、`Ord`、`Hash`、`Clone`、`Debug` 等会生成规约/证明或目标；
  - 派生 `Drop` 的终止性/不 panic 契约需要元素满足相应条件；
  - 手写的比较/哈希实现必须证明法则，放在 `specs/Impls.antt` 与 `proofs/Impls.antt`。
- **类型的事实（facts）**：某些类型（如带 `Owns` 的类型）可以有类型级事实，通过 ghost 成员/契约访问；详见 `compiler/proving/statements/README.md` 的 Invariants / A type's facts 小节。

## 隐藏部分（hidden parts）

`String`、`Vec`、`File` 等类型在契约中的数学值可能依赖于运行时的隐藏组件（如分配器容量、文件描述符、内部缓冲区）。这些组件通过 `Hidden` 类型与 ghost 参数传入证明：

- 生成的目标类型可能带 `⦃hidden : SomeType {𝓁}⦄` 参数；
- `proofs/Invariants.antt` 或证明文件需要提供或传递这些隐藏参数；
- 函数签名提到这些类型时，答案与不变量可能需要处理 hidden parts；
- 参见 `separate/a/proofs/Lib.antt` 中 `ready` 的 `⦃hidden : pause-future-Hidden {𝓁}⦄`；
- 以及 `compiler/proving/statements/README.md#hidden-parts`。

## 契约设计的实用清单

### 纯函数

- [ ] `requires` 是否写全了安全所需前提（非零、范围、边界、非 NaN）？
- [ ] `ensures` 是否描述了功能结果，而不只是安全性质？
- [ ] `#[total]` / `#[never_panics]` 是否确实成立，且不需要 IO？
- [ ] 规格函数是否用了 `abbrev`，便于 tactic 展开？
- [ ] 是否用了命名子句拆分复杂后置条件？

### `&mut` 函数

- [ ] 用 `old` / `new` 描述修改前后的关系；
- [ ] 是否需要 `Seen<T>` 保存旧值或历史状态？
- [ ] 借用返回时，是否说明返回值指向的 `old` / `new`？
- [ ] 是否指定了失败/panic 时不变量如何保持？

### 循环函数

- [ ] 循环不变量是否包含功能状态与安全边界？
- [ ] 需要终止性时是否给出 measure？
- [ ] 循环初始化/保持/退出条件是否与契约对应？

### 并发函数

- [ ] 锁是否带层级？`this-call.lock_limit` 条件是否写进 `total_if`？
- [ ] 共享状态是否用 ghost 类型/份额建模？
- [ ] `spawn`/`join` 的 `Send`、`Drop`、终止性边界是否齐全？
- [ ] 是否有需要手写证明的 `spawn` 行/原子不变量？

### IO 函数

- [ ] 用 `io.old` / `io.new` / `io.log` 描述调用历史；
- [ ] `always io` 是否在每次调用后成立？
- [ ] 失败路径与短读/短写是否覆盖？
- [ ] `#![never_panics]` 与 IO 的组合是否增加了需要证明的调用前提？

### 泛型与 Trait

- [ ] 边界是否足够表达证明需要的方法契约、ghost 成员与终止性事实？
- [ ] 是否需要 `T: Drop`、`F: Unconditional`、`T: ExactClone` 等边界？
- [ ] 泛型函数的不变量是否需要参数化证明？
- [ ] 是否有 trait 默认方法需要 `final` 标记？

## 一个对照示例：从函数签名读规格

```rust
#[total]
pub fn at(&self, index: usize) -> &T
    requires { index < length self.now }
    ensures { specs.IsAt self.now index result.now }
```

| 契约部分 | 说明 |
|---|---|
| `#[total]` | 无 IO、不 panic、终止 |
| `requires` | 下标在范围内 |
| `ensures` | 返回值是列表中第 `index` 个元素 |
| `self.now` | `&self` 指向的元素列表 |
| `result.now` | 返回引用指向的元素 |

再看 `Vec::push`：

```rust
pub fn push(&mut self, value: T)
    ensures { self.new ≡ self.old ++ [ value ] }
```

- 未标记 `#[total]`（具体规则中可能在其他位置处理终止性）；契约只描述成功返回后的元素列表关系；
- `self.old` / `self.new` 捕获修改前后的列表；
- 调用者不需要知道内部容量变化，只从数学列表获得保证。

通过对比可以看到：**契约应当描述调用者关心且能用于推理的数学事实，而不是复述实现细节。**
