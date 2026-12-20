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

## 证明文件的组织与命名

一个 crate 的 `proofs/` 目录通常包含：

```text
proofs/
├── Lib.antt          # 入口证明文件；定义 mod proofs 并导出函数证明
├── Invariants.antt   # 循环不变量、终止度量、ghost 参数（特殊文件名）
├── <Topic>.antt      # 按主题拆分的辅助证明模块
└── Guarantee.antt    # 可选：最终 verdict 声明的自检
```

规则：

- `proofs/Invariants.antt` 有固定作用，不能随意改名；它需要提供 `given` 中声明的 ghost 参数与 `loop-*` / `*measure` 字段；
- 其他证明文件通常以文件名为模块名（`Lib.antt` 中用 `mod proofs`），需要由 `Lib.antt` 的 `mod Topic` 引入；
- 证明文件顶部的 `from RattleGenerated.Prelude use ThisTarget` 与 `mod proofs ⦃this_target : ThisTarget⦄ where` 让证明能引用目标参数；
- 生成的类型路径是 `Rattle.CRATE.crate.needs`，ghost 参数值是 `Rattle.CRATE.crate.given`；
- 证明一个函数就是给出 `needs.<fn>-needs` 类型的一个值；有泛型参数时目标类型还接受 `(generics : _)` 参数。

## 把 `needs` 记录看成接口

每个函数证明字段的「接口」来自：

- `ensures` 子句（命名：`returns`、`returns-<name>`）；
- 调用其他函数/方法的 `requires`、`always io`、`total_if`、`panics_only_if` 前提；
- 循环的 `init` 与 `preserved`（及可能的 withdraw/返回条件）；
- 分支结构的返回目标（如 `returns-in-err-...`）；
- Trait 方法、impl、派生、ghost 成员、关联常量等类型目标；
- 泛型函数的边界事实（`T-Score.value`、`T-Drop.dropped` 等）。

实践上，你**不需要预先记住字段名**：写一个不完整的证明，构建打印的 `missing goal: <field>` 会告诉你缺少什么。然后把对应字段填上即可。

## 逐步构造证明

### 1. 先配置默认 tactic

在 `proofs/Lib.antt` 中添加：

```text
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

查看有多少目标能自动完成。如果 `auto` 不够，再按[证明策略与引理组织](proof-patterns.md)添加 `with_lists`、`with_iterators` 等集合。

### 2. 为简单目标提供证明项

常见证明项：

| 目标 | 证明项 |
|---|---|
| 定义相等 / 计算 | `refl` |
| 简单等式/分支/算术 | `grind_qf` |
| 分支结构 | `elim known.if-x-y.branch [ inl way ↦ ... | inr way ↦ ... ]` |
| 线性算术 | `omega` 或 `omega only (facts...)` |
| 组合已知事实 | `grind_qf only (known.xxx, ...)` |
| 需要引理重写 | `rw lemma t`、`subst`、`ap`、`∙` |
| 返回某个已知事实 | `known.xxx` 或 `known.xxx.ensures.value` |
| 忽略可证明的 const 目标 | `tt`（当目标是 `Unit`） |

### 3. 利用 `known` 事实

`known` 包含在特定证明点可用的所有信息，通常是结构化记录：

```text
max = record {
  returns = λ known.
    elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ]
}
```

- `known.xxx`：某个调用或子句的已知事实；
- `known.xxx.ensures.value`、`known.xxx.ensures.<name>`：调用后的保证；
- `known.xxx.requires`：调用前满足的前提（证明中用于后续推导）；
- `known.xxx.result`：调用的返回值或返回值的某个投影；
- `known.if-xxx.branch`：`if` 的分支证明；
- `known.match-xxx.branch`：`match` 的分支信息；
- `known.loop-xxx.invariant`：循环不变量；
- `known.args.xxx`：参数进入函数时的值（在 `prove!` 中也可用 `args`）。

确切字段由编译器生成；以打印的目标类型为准。阅读大型证明时，跟着 `known.<...>` 的路径就能追踪每条事实的来源。

### 4. 用 `prove!` 提前声明公共事实

```rust
let (left, right) = (a / 2, b / 2);
prove! { left + right < 256 };
left + right
```

- 生成名为 `prove` 的目标；
- 后续目标可通过 `known.prove` 使用；
- `prove!` 不参与运行，也不出现在函数契约中；
- 它可以引用参数进入时的值 `args.x`，对于 `&mut` 变量 `n`，`n.old` 表示进入时的指向值；
- 适用于多个分支或循环体共享的关键不等式、等式。

### 5. 处理循环目标

循环目标通常包括：

- `loop-<var>-init`：进入循环时由 `requires`/前置代码建立；
- `loop-<var>-preserved`：每次迭代结束时保持；
- 循环出口的 `returns`/后续条件：从循环条件否定与不变量推出 `ensures`；
- `loop-<var>-measure`：终止性度量，由 `Invariants.antt` 提供。

如果 `preserved` 失败，把循环体拆成小步骤，查看哪一步改变了不变量涉及的量；必要时用 `?` 在中间打印目标。

## 空洞、探针与迭代

- **`?`**：任何未填的地方都可以写 `?`，构建打印需要什么；配合 `.dev` 命令可以在证明未完成时继续开发；
- **`?name`**：给空洞命名，便于在输出中引用；
- **`{! e !}`**：探测表达式 `e` 是否能填入当前空洞，错误信息会说明类型不匹配的原因；
- **`_`**：留给上下文求解的隐式参数；如果检查器报 `ImplicitNotDetermined`，按提示显式写出 `{x = ...}`；
- **`bazel run //PACKAGE:NAME.dev -- --only PREFIX`**：只检查名称前缀匹配的函数，快速迭代。

## 从证明目标反推设计

证明失败有时说明程序设计或契约需要调整。常见信号：

- 需要大量证明才能说明一个循环不变量 → 契约可能需要更直接的表达，或实现可以拆成辅助函数；
- 一个 `ensures` 无法从实现推出 → 契约写强了，或缺少前提；
- 每次调用都需要重复证明同一件事 → 把该事实做成 `prove!`，或让上游函数提供更强的 `ensures`；
- 泛型代码满是边界组合 → 把需要的性质包装成 Trait（带 ghost 成员）以简化边界；
- 一个函数总需要手写证明 → 检查是否触发了「自动证明不支持」的构造（原始指针、线程 `spawn`、某些 futures、递归析构等），必要时隔离为小的 `unsafe`/手写模块。

## 进一步阅读证明示例

按难度递增：

1. `tests/programs/separate/a/proofs/Lib.antt`：从 `refl` 到 `grind_qf` 的基础模式；
2. `tests/programs/vec/vec/proofs/`：泛型、`unsafe` 所有权、`Drop`、循环与终止性；
3. `tests/programs/cat/proofs/`：IO 日志与分支证明；
4. `tests/programs/quadratic/roots/proofs/`：路径等式与浮点范围推理；
5. `tests/programs/counter/proofs/`：并发、手写脚本与最终 `Guarantee`。

每读一个证明时，先问三个问题：**目标是什么？`known` 提供了什么？这一步用了哪条引理？** 这样就能把复杂的证明项还原成可理解的推理步骤。
