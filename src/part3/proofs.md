# 证明写作入门

这一章解释编译器如何把契约变成证明目标，以及证明文件的基本结构。

## 编译器生成了什么

对每个函数，编译器生成两个主要产物：

- `Rattle.CRATE.crate.needs`：每个函数的证明目标，例如 `needs.max-needs`；
- `Rattle.CRATE.crate.given`：`proofs/Invariants.antt` 为它提供的 ghost 参数。

对于 `max`，`needs.max-needs` 是一个记录类型，每个 `ensures` 对应一个字段。证明这个函数就是构造一个该类型的值，就像填补一个结构体。

构建时，编译器会打印未完成的目标，以及在该点已知的事实。初学阶段最重要的工作流就是：**构建 → 读目标 → 填证明 → 再构建**。

## 一个最小的证明文件

```text
from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

use Rattle.a.crate.needs as needs
from std.Logic use inl, inr

pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }
```

分解如下：

| 部分 | 作用 |
|---|---|
| `ThisTarget` | 契约带有目标参数，需要先把它引入 |
| `mod proofs ⦃this_target : ThisTarget⦄` | 生成的目标类型以 target 为参数 |
| `{𝓁}` | 宇宙层级参数，每个证明都要透传 |
| `use Rattle.a.crate.needs` | 引入目标类型；`a` 是 crate 名 |
| `known` | 当前点可用事实的集合 |
| `known.if-x-y.branch` | `if` 的分支标签；`inl` / `inr` 区分两个分支 |
| `elim` | 类似 `match`，对分支分别给证明 |
| `grind_qf` | 用等式和算术寻找证明的 tactic |
| `record { returns = ... }` | 填满头字段的记录；字段名来自生成的目标 |

每个函数的证明是 `needs.FN-needs` 类型的值。这里只有一个字段 `returns`，对应的就是 `ensures`。

## 处理未完成的目标

- **`?`**：任何未完成的地方都可以写 `?`，构建会打印需要的类型与上下文。
- **`{! e !}`（probe）**：探测表达式 `e` 是否能填入该洞；错误信息还会说明不匹配的原因。
- **默认 tactic**：在 `proofs/Lib.antt` 里写：

```text
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

它会对所有你没有亲自回答的目标尝试 `auto`。

- **增量检查**：在 crate 中，`bazel run //PACKAGE:NAME.dev` 相当于 AnTT primer 的 `antt check --allow-holes`，只检查变化的部分。`NAME.tests.dev` 用于测试。完整的验证仍需要正常构建。

## 共享事实：`prove!`

如果多个目标需要同一个事实，可以在函数体中写：

```rust
let (left, right) = (a / 2, b / 2);
prove! { left + right < 256 };
left + right
```

它增加名为 `prove` 的目标，后续目标通过 `known.prove` 使用它的结论。`prove!` 不会在运行时执行，也不属于函数契约。它还可以用 `args.a` 引用参数进入函数时的值；对 `&mut` 变量 `n`，`n.old` 表示它当前指向的值。更多示例在 `compiler/proving/proof-terms/tests/examples/claims`。

## 闭包的契约

闭包的契约写在返回类型后、函数体之前，和普通函数一样：

```rust
let next = |n: u8| -> u8
    requires { n < 9 }
    ensures { result ≡ n + 1 }
{ n + 1 };
```

在证明中调用 `next` 时，需要证明 `n < 9`，并能使用 `next` 的 `ensures`。

## 何时需要手写证明

大多数安全代码只需要处理编译器生成的数学目标。以下情况需要[手写证明](../part2/unsafe.md)（分离逻辑）：

- 使用原始指针的代码；
- 某些安全代码，例如需要证明终止的 `join`；
- 某些涉及 `Slot` 和底层内存布局的代码。

手写证明的入口是仓库的 `docs/BY_HAND.md`。

## 证明文件样板

所有引用目标的证明文件通常以这两行开头，并传递 `{𝓁}`：

```text
from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where
```

模块名在 `Lib.antt` 中通常叫 `proofs`，在其他文件中通常是文件名。不同 crate 的路径以 `Rattle.CRATE.` 开头。请以构建打印出的目标类型和路径为准，因为样板会随语言版本调整。

下一章通过一个完整的循环例子展示不变量和终止度量。
