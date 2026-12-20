# 第一个契约与证明

这一章从最简单的功能正确性例子出发，把「写契约 → 看到目标 → 写证明 → 构建通过」的完整流程走一遍。

<figure class="diagram">
  <img src="../images/verification-pipeline.svg" alt="契约验证流水线：源码与契约经前端与 MIR 生成证明目标，填证明后由 AnTT 检查，通过产出 verdict，失败反馈 missing goal">
  <figcaption>图 1-1：一次构建中的契约验证流水线。按 1→5 看主流程，虚线是 missing goal 的反馈循环，蓝色小点是流动动画。</figcaption>
</figure>

读图时抓住三个关系：

1. **契约不是运行时检查**，而是写在 `specs/` 数学词汇上的命题；
2. **编译器把契约变成证明目标**，再把证明目标排成 `needs.FN-needs` 记录类型——证明这个函数，就是构造该记录类型的一个值；
3. **AnTT 检查证明项的类型**；通过才产出 `verdict`，失败时根据退出码和 `missing goal` 回到源码、契约或证明。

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

## 把例子落成一个真实的 crate

把 `max` 例子放进 crate 后，目录结构如下：

```text
a/
├── BUILD.bazel
├── src/
│   └── lib.rt
├── specs/
│   └── Lib.antt
└── proofs/
    └── Lib.antt
```

`BUILD.bazel`：

```python
load("//bazel:rules.bzl", "rattle_library")

rattle_library(
    name = "a",
)
```

`src/lib.rt` 中除了 `max` 还有多个函数，例如 `Tally` 模型、`ready` 异步函数和一个 `best` 泛型函数。下面只摘录与本章相关的部分：

```rust
pub trait Score {
    ghost value: { Self → ℕ };

    fn score(&self) -> u8
        ensures { result ≡ value self.now };
}

pub fn best<T: Score>(x: &T, y: &T) -> u8
    ensures { result ≡ specs.larger (T-Score.value x.now) (T-Score.value y.now) }
    total_if { T-Score.score-total_if this-call x × T-Score.score-total_if this-call y }
    panics_only_if { T-Score.score-allows this-call x panic ⊎ T-Score.score-allows this-call y panic }
{
    max(x.score(), y.score())
}

#[derive(Drop)]
#[total]
pub struct Tally {
    count: u8,
}

impl Model for Tally {
    ghost Value = { ℕ };
    ghost Tally = { λ count. count };
}

impl Tally {
    #[total]
    pub fn new(count: u8) -> Tally
        ensures { result ≡ count }
    {
        Tally { count }
    }

    #[total]
    pub fn count(&self) -> u8
        ensures { result ≡ self.now }
    {
        self.count
    }
}
```

对应的 `proofs/Lib.antt` 也为这些函数写出证明：

```text
from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

use Rattle.a.crate.needs as needs
from Rattle.a.contracts use pause-future-Hidden
from std.Logic use inl, inr
from std.Path use refl

pub best {𝓁} : (generics : _) → needs.best-needs {𝓁} generics
best _ = record {
  score-ends = λ _ both. both.0;
  score-allowed = λ _. inl;
  score-2-ends = λ _ both. both.1;
  score-2-allowed = λ _. inr;
  returns = λ known. grind_qf;
}

pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }

pub impl-Tally-new {𝓁} : needs.impl-Tally-new-needs {𝓁}
impl-Tally-new = record { returns = λ _. refl }

pub impl-Tally-count {𝓁} : needs.impl-Tally-count-needs {𝓁}
impl-Tally-count = record { returns = λ known. grind_qf }

pub ready {𝓁} : ⦃hidden : pause-future-Hidden {𝓁}⦄ → needs.ready-needs {𝓁}
ready = record { returns = λ _. record { lower = refl } }
```

从这个真实文件可以看到几个重要模式：

- **不是每个函数都需要手写所有目标**：`auto` 默认 tactic 会处理很多目标；只有需要特定结构的地方才手写。
- **Trait 方法调用会产生额外目标**：`best` 的 `total_if` 与 `panics_only_if` 引用了 `T-Score.score-total_if`、`T-Score.score-allows`，因此生成的目标里包含 `score-ends`、`score-allowed`、`score-2-ends`、`score-2-allowed` 等字段；证明用 `both.0` / `inl` / `inr` 直接给出。
- **`#[total]` 的时间性目标由调用者负责**：`new`、`count` 是 `total` 的，所以证明里可以直接用 `refl` 或算术完成。
- **`Model` 让契约看到数学值**：`Tally::new` 的 `ensures { result ≡ count }` 之所以能写，是因为 `Model` 把 `Tally` 解释为它的 `count` 字段。
- **泛型函数的目标带有 `generics : _` 参数**：当函数有泛型参数时，证明类型会多出泛型见证参数。

## 一次构建会打印什么

第一次运行构建时，如果证明还有缺口，通常会看到类似：

```text
missing goal: returns
  context: ...
  goal: ...
```

具体格式随版本变化，但阅读方法相同：

1. 找到缺失的目标字段，例如 `returns`、`loop-x-init`、`write-written-requires`；
2. 看它属于哪个函数、在哪个分支或循环点；
3. 看上下文里有哪些 `known.xxx` 事实可用；
4. 尝试用 `grind_qf`、`omega`、`refl`、`assumption`、`simp` 或 `rw` 解决；
5. 如果目标缺少某个事实，用 `prove!` 在 Rattle 函数体里提前声明，或在规格里补充引理。

当证明全部完成，带证明的构建通常**不打印任何内容**并以退出码 0 结束。你可以运行测试或 `bazel test` 进一步确认可执行行为。

## 一个函数的多个契约子句

函数可以有多个命名 `ensures`，证明目标会为每个子句生成字段。例如 `Vec::pop`：

```rust
#[total]
pub fn pop(&mut self) -> Option<T>
    ensures if_empty { result ≡ None → (self.old ≡ []) × (self.new ≡ []) }
    ensures otherwise_last { (last : T) → result ≡ Some last → self.old ≡ self.new ++ [ last ] }
{
    if self.len == 0 {
        return None;
    }
    self.len -= 1;
    Some(unsafe { ptr::read(self.buffer.as_ptr().add(self.len)) })
}
```

调用者得到的事实命名为 `known.pop.ensures.if_empty` 与 `known.pop.ensures.otherwise_last`。证明文件中对应的目标字段也按子句名字命名（例如 `returns-if_empty` 与 `returns-otherwise_last`），或由生成器给出类似名字。命名子句让大型函数的契约更可读，也让调用方按需引用特定事实。

## 为什么契约没有自动成立

一个常见困惑是「这个 `ensures` 看起来很显然是实现的直接结果，为什么还要证明？」原因通常有：

- **契约的数学定义与实现的计算路径不同**：例如循环用累加器实现，而规格用递归函数 `above` 描述；需要不变量把两者联系起来（见[循环不变量与终止性](../part3/loops.md)）。
- **存在隐式前提没有写**：比如 `a / b` 需要 `b` 非零和商不溢出；如果契约没有写 `requires`，证明器不会替你假设它。
- **泛型边界不够**：调用 `T::clone()` 需要证明它终止和不会 panic 时，调用方需要相应的 `total_if` / `panics_only_if` 事实；或者 Trait 的 ghost 成员定义没有提供所需等式。
- **`&mut` 的旧值/新值关系**：契约说 `self.new`，而实现内部进行操作时，需证明每个步骤保持不变量并在返回时与 `self.new` 对齐。
- **未展开的定义**：规格函数若写成 `unfoldable` 或未用 `abbrev`， tactic 看不到其定义；需要 `unfolding` 或改为 `abbrev`。

当你确认契约本身表达正确后，解决方法通常不是改契约，而是补充 `prove!` 中间事实、循环不变量、规格引理，或开启合适的默认 tactic。

## 用测试检查实现行为

证明保证契约成立，但契约可能写错，实现也可能与你的意图不符。因此 Rattle 同时支持普通 `#[test]`：

- 每个带证明的 crate 构建会验证其 `#[test]` 函数，除非规则在 `unproved_tests` 中列出某些模块；
- 只用于测试的 crate 放在 `test_deps` 中；
- 调用带 `io` 子句的函数进行测试时，测试需要写 `always io { ⊤ }`；
- 测试运行的是未验证程序，仓库建议在沙箱中执行。

测试的更多细节见 `tests/runner/README.md` 与本书的[测试与 CI](../part4/testing.md)。
