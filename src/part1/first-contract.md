# 第一个契约与证明

这一章从最简单的功能正确性例子出发，把「写契约 → 看到目标 → 写证明 → 构建通过」的完整流程走一遍。

## 一个求最大值的函数

在普通 Rattle（没有 `#![dialect(Rust)]`）中，可以这样写：

```rust
#[total]
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
{
    if x < y { y } else { x }
}
```

这里有三层信息：

- **`#[total]`**：函数不会 panic，并且只要没有线程被饿死就会终止。因为 `total` 函数不做 IO（系统调用可能阻塞），所以这通常也意味着没有 `println!` 之类的操作。
- **`ensures { .. }`**：如果函数返回，`result ≡ specs.larger x y` 成立。`result` 是返回值的名字。
- **函数体**：普通的比较与返回。没有显式证明，但编译器会为 `ensures` 生成一个证明目标。

契约花括号中的内容是 **AnTT 命题**，它不会在运行时执行。AnTT 用空白表示函数应用，所以 `specs.larger x y` 相当于 `specs::larger(x, y)`。`≡` 表示相等，`×` 表示「并且」，`⊎` 表示「或者」，`→` 表示「推出」。

> 小提示：`#[total]` 要求函数不做 IO，所以带 `println!` 的 `main` 必须标记为 `#[unconfined]`，也就不能同时又 `total` 又写 `ensures`。

## 在 `specs/` 里定义词汇

契约中不能调用 Rattle 函数，需要用 crate 的 `specs/` 目录定义数学词汇。Rattle crate 的典型布局是：

| 路径 | 内容 |
|---|---|
| `src/` | 代码和契约，`.rt` 文件；没有契约的 Rust 代码也可以是 `.rs` |
| `specs/` | 契约引用的定义，用 AnTT 编写 |
| `proofs/` | 证明，也用 AnTT 编写 |
| `lemmas/` | 供其他 crate 导入的证明 |
| `BUILD.bazel` | `rattle_library` 或 `rattle_binary` 规则 |

上面的 `specs.larger` 来自 `specs/Lib.antt`：

```text
from Prim.Native.Nat use ℕ
from native.Bool use ltb
from std.Bool use cond

abbrev pub larger : ℕ → ℕ → ℕ
larger x y = cond (ltb x y) y x
```

逐行读：

- 前两行从 AnTT 库导入 `ℕ`（自然数）、`ltb`（自然数的小于判断）和 `cond`（条件选择）。
- `abbrev pub larger : ℕ → ℕ → ℕ` 声明 `larger` 接受两个自然数并返回一个自然数。
- 第二行把它定义为 `if x < y { y } else { x }`。`cond (ltb x y) y x` 的含义正是如此。
- `abbrev` 让证明可以看穿这个名字、展开到定义。

`specs/Lib.antt` 中的定义可以通过 `specs.name` 在契约中引用。AnTT 的更多语法可以在用到时再学；仓库中的 `antt/docs/primer.md` 是完整的入门材料。

## 契约里能看见什么

编译器会把以下名字放进每个契约子句的作用域：

- **参数**：函数每个参数按原名可用；
- **返回值**：`ensures` 用 `result` 指代返回值；
- **`specs`**：crate 自己的 AnTT 库（`specs/` 目录）；因为子句不能调用 Rattle 函数，所以契约的数学词汇写在这里；
- **`types`**：编译器为 Rattle 类型和常量生成的 AnTT 定义，例如 `types.LIMIT`；
- **prelude**：数字、列表、逻辑等常用定义默认可见；需要更多时用 `ghost { from .. use .. };` 导入。

契约操作的是数学值：`u8` 被视为自然数，`Vec` 被视为列表。有符号整数对应 `ℤ`，使用自己的运算符，例如 `x <ℤ pos 100`、`x +ℤ pos 1`，其中 `-5` 写作 `pos 0 -ℤ pos 5`。

当参数名恰好是 AnTT 保留字（如 `data`、`record`、`open`、`elim`、`abbrev`、`Type` 等）时，在契约里要写成 `«data»`。

## 证明长什么样

编译器为 `max` 的 `ensures` 生成一个证明目标。证明文件是 `proofs/Lib.antt`：

```text
from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

use Rattle.a.crate.needs as needs
from std.Logic use inl, inr

pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }
```

这里假设 crate 名为 `a`。逐部分理解：

- **目标是一个记录类型**：编译器生成 `needs.max-needs`，每个字段对应 `max` 的一个证明目标。证明这个函数，就是构造一个该类型的值——和填满结构体类似。
- **`λ known. ..`**：闭包参数 `known` 持有在当前证明点可以使用的事实。`known.if-x-y.branch` 说明 `if` 走了哪个分支。
- **`elim`**：类似 `match`，对 `if` 的两个分支分别给出一条证明。
- **`grind_qf`**：一个 tactic，用等式和算术搜索证明。每个分支里它都能完成目标。
- **样板代码**：前两行让契约能看到 `ThisTarget`；`{𝓁}` 是宇宙层级参数，需要一路传递；模块名在 `Lib.antt` 中通常叫 `proofs`，其他文件通常使用文件名；`a` 是 crate 名。

> 当前模块名 / crate 名等样板细节可能随版本变化。**以构建打印出的目标为准**：它会告诉你准确的类型与路径。

## 用尚未完成的证明迭代

初学时不需要一次写完证明：

- 在证明中任何未完成的地方写 `?`，构建会打印这里需要什么。
- 用 `{! e !}` 探测某个表达式是否能填入，错误信息会说明它是否符合类型。
- 在 `proofs/Lib.antt` 中设置默认 tactic，它会尝试你没有亲自证明的每个目标：

```text
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

- 使用增量检查命令（例如 `bazel run //PACKAGE:NAME.dev` 或 `NAME.tests.dev`）会重新检查变化的部分，并允许 `?` 空洞；完整的验证仍需要正常构建。

## 构建通过意味着什么

正常构建一个 crate 时，它会验证 crate 的代码、契约、`#[test]` 函数以及证明。验证通过时通常**什么都不打印**（除了可能列出的公理）。构建失败时，Bazel 返回非零退出码——请以退出码为准，而不是检查 `bazel-bin/...` 下的产物是否存在：失败构建后旧的产物可能仍留在那里。

到这里，你已经走完一次「契约 → 目标 → 证明 → 验证」循环。接下来先补齐语言基础，再回到更复杂的契约与证明技巧。
