# 契约记号基础

Rattle 的契约文字是 AnTT 命题，但契约有自己固定的一批名字与约定。本章汇总读契约时最常见的记号，并解释它们背后的数学含义。

## 契约子句里有哪些名字

对每个子句，编译器把以下名字放进作用域：

| 名字 | 含义 |
|---|---|
| 函数参数 | 按参数原名可用；保留字写成 `«name»` |
| `result` | 在 `ensures` 中代表返回值 |
| `specs` | crate 自己的 AnTT 库（`specs/` 目录）导出的定义 |
| `types` | 编译器为 Rattle 类型和常量生成的 AnTT 定义，例如 `types.LIMIT` |
| prelude | 数字、列表、逻辑等默认定义（`RattleGenerated.Prelude`） |
| `io.old` / `io.new` / `io.log` | 在 `io` 子句中表示系统调用记录 |
| `this-call` | 在 `total_if` / `panics_only_if` 等子句中引用当前调用 |
| `args.*` | 在 `prove!` 中引用参数进入函数时的值 |

引用方式的例子：

```rust
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
```

- 参数 `x`、`y` 是数学自然数（`u8` 在契约中视为 `ℕ` 的一个子集，但类型通常写成自然数）。
- `result` 是返回值。
- `specs.larger` 是 crate 的 `specs/Lib.antt` 导出的定义。
- AnTT 中函数应用不用括号：`specs.larger x y` 即 `larger(x, y)`。

需要额外名字时：

```rust
ghost { from std.List use map };
ghost { from Rattle.CRATE.specs use larger };
```

## 数学值与 Rattle 值的对应

契约看到的是数学值，不是机器表示：

| Rattle 类型 | 契约中的值 |
|---|---|
| 无符号整数 `u8`、`u32`、`usize` 等 | 自然数 `ℕ` |
| 有符号整数 | 整数 `ℤ` |
| `bool` | `Bool`（`true` / `false`） |
| `Vec<T>`、`[T]` | 列表 `List T` |
| `String`、`&str` | 文本 / 字符列表（视规格而定） |
| `Option<T>` | `Option T`，构造子 `None`、`Some` |
| `Result<T, E>` | `Result T E`，构造子 `Ok`、`Err` |
| 元组、记录 | 依字段建模 |
| `Simd<T, N>` | lane 的列表 |
| `Duration` | 纳秒数 |
| 自定义类型 | 由 `Model` / `impl Owns` 定义契约看到的值 |

例如 `push` 的契约：

```rust
ensures { self.new ≡ self.old ++ [ value ] }
```

- `self.old` 是调用前的列表；
- `self.new` 是借用结束后调用者拿回的列表；
- `++` 是列表拼接；
- `[ value ]` 是单元素列表。

## 运算与逻辑记号

AnTT 的命题中常用：

| 写法 | 含义 |
|---|---|
| `a ≡ b` | 相等（路径类型；在集合上就是普通相等） |
| `A × B` | 合取 / 笛卡尔积 / 依赖对 |
| `A ⊎ B` | 析取（和类型），由 `inl`、`inr` 引入 |
| `A → B` | 蕴含 / 函数类型 |
| `¬ A` | 否定，即 `A → ⊥` |
| `⊤` | 真（`Unit` 的单元素） |
| `⊥` | 假（空类型） |
| `∀` 或 `(x : A) → B` | 全称量词 / 依赖函数 |
| `∃` 通常写作 `(x : A) × B x` | 存在量词 / Σ 类型 |

⚠️ 空格非常重要：`x ≡ y` 不能写成 `x≡y`（那会变成一个名字）。

常用的数与列表运算（来自相应 AnTT 库/prelude）：

- 自然数：`+`、`-`（截断减法）、`*`、`<`、`≤`、`%`、`/`、`suc`、`zero`；
- 列表：`[]`、`x ∷ xs`、`++`、`[ x ]`、`length`、`take n xs`、`drop n xs`；
- 布尔：`&&`、`||`、`not`、`cond c a b`；
- 整数 `ℤ`：`pos n` 表示非负整数，`negsuc n` 表示负整数 `-(n+1)`；运算写作 `x +ℤ pos 1`、`x <ℤ pos 100`；`-5` 写作 `pos 0 -ℤ pos 5`。注意它们是 `RattleIntegers.Integer` 的 `ℤ`，不是 `std.Int`。
- `Option` / `Result`：`none` / `some x`（小写构造子来自 `std.Option`）或 `None` / `Some x`（视导入而定）；Rattle 程序里的 `Option` 和 `Result` 在契约中按库的构造子展开。具体以 `tests/programs/.../specs` 中的写法为准，例如 `cat` 用 `elim result [ Ok _ ↦ ... | Err _ ↦ ... ]`，`vec` 用 `Some last`、`None`。

> 小提示：不同规格文件会从不同模块导入 `List`、`Option` 等定义；读一个 crate 的 `specs/` 顶部导入行，能知道它使用的具体记号和构造子。

## 引用与模型

- `x.now`：`&` 当前指向的值；
- `x.old` / `x.new`：`&mut` 的调用前值与借用结束值；
- `x.0`、`x.1` 或 `x.field`：元组投影或记录字段；
- `T-Score.value`：Trait `Score` 的 ghost 成员 `value` 在类型参数 `T` 上的实例化；
- `T-Drop.dropped`：类型 `T` 的 `Drop` 成员；
- `T-FnOnce.pre` / `post`：闭包契约的前后条件；
- `x-model` / `x-mir`：手写证明中逻辑看到的值与 MIR 值。

### `Model` 与自定义类型

默认情况下，契约看到一个结构体的字段组合，或者通过 `Model` 看到一个数学值：

```rust
impl Model for Even {
    ghost Value = { ℕ };
    ghost Even = { λ n. n };
}
```

这里的 `Even` 成员是一个从字段到模型的函数。构造出 `Even` 后，契约里出现的值就是 `n` 对应的自然数。类型不变式由 `ghost` 字段表达：

```rust
ghost even: { n % 2 ≡ 0 }
```

### ghost 参数

契约中的值不一定来自运行时。例如：

```rust
pub fn new() -> Tally
    ensures { result ≡ count }
```

这里的 `count` 如果是一个 ghost 参数，就由调用方在 `proofs/Invariants.antt` 中提供；在 Rattle 代码里看不到它。库中常见的 `specs.AreAlive`、`this-call.lock_limit` 也属于契约专用的概念。

## 定义一个自己的规格

一个 crate 的 `specs/` 目录通常包含 `Lib.antt` 作为入口，按需拆分子模块：

```text
specs/
  Lib.antt
  Buffer.antt
  Elements.antt
```

典型最小示例：

```text
from Prim.Native.Nat use ℕ
from native.Bool use ltb
from std.Bool use cond

abbrev pub larger : ℕ → ℕ → ℕ
larger x y = cond (ltb x y) y x
```

写规格的建议：

1. **用 `abbrev` 定义契约中需要计算的函数**，例如 `larger`、`above`、`sum`。这样 tactic 才能展开它。
2. **用 `record` 组织复杂条件**，例如 `cat` 的 `Coefficients` 或 `Within` 记录；方便在证明中按字段取用。
3. **用 `data` 定义规约中的归纳结构**，例如 `Node`、列表、树；证明时可用结构归纳。
4. **命名要稳定**：`specs/Lib.antt` 导出到契约的名字通过 `specs.name` 使用；子模块中的路径是 `Rattle.CRATE.specs.Name`。
5. **尽量保持规格简单且可计算**：过于复杂的定义会让 `grind_qf`、`omega` 无法展开，也会让证明目标难以阅读。
6. **把公共引理放到 `lemmas/`**，每个引理文件通过 `specs/Lemmas.antt` 列出，供其他 crate 导入。

### `specs/` 与 `proofs/` 的导入关系

- 契约里的 `specs.name` 来自 `specs/Lib.antt` 通过 `pub from ... use ...` 导出的名字；
- 其他 `specs/` 文件之间的引用使用完整路径 `Rattle.CRATE.specs.File.name`；
- 规格使用的 Rattle 类型来自编译器生成的 `Rattle.CRATE.types`；
- `proofs/` 里的文件可以导入 `specs/`、`types/` 以及 `Rattle.CRATE.crate.needs` 与 `given`；
- 规格中如果导入外部 AnTT 库，需要在 Bazel 的 `rattle_logic` 中声明，并按层传递。

## 读一个契约的例子

以 `Vec::at` 为例：

```rust
#[total]
pub fn at(&self, index: usize) -> &T
    requires { index < length self.now }
    ensures { specs.IsAt self.now index result.now }
{
    unsafe { &*self.buffer.as_ptr().add(index) }
}
```

逐项读法：

- `#[total]`：不 panic、不做 IO、终止；
- `requires { index < length self.now }`：调用者必须证明 `index` 小于当前向量的元素列表长度；
- `ensures { specs.IsAt self.now index result.now }`：返回值引用指向的元素，等于当前列表在下标 `index` 处的元素；
- `self.now`：`&self` 指向的向量的数学表示（元素列表）；
- `result.now`：返回的 `&T` 指向的元素的值。

实现中使用 `unsafe` 指针运算，但契约明确写出了前提与保证；证明的目标就是证明在 `requires` 成立时，该指针操作返回的元素满足 `IsAt`。

再以 `Stack::pop` 为例：

```rust
pub fn pop(&mut self) -> T
    requires { 0 < length self.old }
    ensures { self.old ≡ self.new ++ [ result ] }
```

- 旧列表非空；
- 新列表加上弹出元素等于旧列表（也就是弹出了最后一个元素）；
- `Slot::take()` 返回 `T`，其安全性依赖 `packed` 不变量给出的「前 `len` 个槽都是满的」。

## 常见读法陷阱

- **不要用 Rust 语义理解 `as` 之外的转换**：`n as u8` 在契约里没有对应；如果你要写数值关系，直接写数学运算。
- **函数应用没有括号**：`specs.f x y` 而不是 `specs.f(x, y)`。
- **保留字参数**加 `«»`。
- **不同库的 `ℕ` 与 `List`**：契约默认用 `RattleGenerated.Prelude` 中的 `ℕ`（原生 `Prim.Native.Nat`）和 `native.List` 的 `length` 等；规格文件里要显式导入 `from Prim.Native.Nat use ℕ`、`from native.List use length`。AnTT primer 中的 `std.Nat` / `std.List` 版本不适合直接放进契约。
- **全路径不能省略导入**：在 AnTT 中不能像 Rust 那样在子句里临时写完整路径；要么 `from ... use`，要么用 `specs.` 已导出的名字。
- **`= true`**：`cat` 中的 `(all is_copying calls ≡ true)` 把布尔等式写出来；`cc` 与 `grind` 可以识别布尔计算。
- **赋能给证明**：如果契约本身是错的，你只会得到无法完成的目标；先在小例子上运行自己的规格（如用 `antt nf` 计算 `specs.larger 2 3`），再写契约。

下一章进入具体的语言特性与证明实践。
