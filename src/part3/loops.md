# 循环不变量与终止性

循环是函数验证中最常见的难点。为了证明循环，你需要一个**不变量**：它在每次迭代开始时都成立；如果循环需要终止，还需要一个**度量**：每次迭代都严格减少的数。

## 例子：统计高于阈值的读数

假设 crate 名为 `spikes`，`specs` 中定义：

```text
abbrev pub above : ℕ → List ℕ → ℕ
above _ [] = 0
above limit (x ∷ rest) = cond (ltb limit x) 1 0 + above limit rest
```

它计算列表中有多少个数严格大于 `limit`。对应的函数：

```rust
#[total]
fn count_above(readings: &[u32], limit: u32) -> usize
    ensures { result ≡ specs.above limit readings.now }
{
    let mut count = 0;
    for &x in readings {
        if x > limit {
            count += 1;
        }
    }
    count
}
```

这里 `#[total]` 要求证明循环能终止，`ensures` 要求证明最终计数等于 `above` 的结果。

## 编写 `proofs/Invariants.antt`

```text
from RattleGenerated.Prelude use ThisTarget
mod invariants ⦃this_target : ThisTarget⦄ where

from Rattle.spikes.crate.given use count_above-given
from Rattle.spikes.specs use above
from Prim.Native.Nat use ℕ, ◌+◌, ◌-◌, ◌≤◌
from native.List use length, take
from std.Path use ◌≡◌

abbrev pub count_above {𝓁} : count_above-given {𝓁, _}
count_above = record {
  loop-x = λ now. (now.count + above now.limit now.x-iterator ≡ above now.limit now.readings.now) × (now.count + length now.x-iterator ≤ length now.readings.now);
}
```

要点：

- **循环以变量命名**：`for &x in readings` 的循环变量是 `x`，所以字段名是 `loop-x`。
- **`x-iterator`**：`x-iterator` 是迭代器中剩余的元素列表。
- **第一部分**：`now.count + above now.limit now.x-iterator ≡ above now.limit now.readings.now`。它说「当前计数 + 剩余部分中高于阈值的数量 = 整个输入中高于阈值的数量」。这就是最终 `ensures` 的来源。
- **第二部分**：`now.count + length now.x-iterator ≤ length now.readings.now`。它保证 `count += 1` 不会溢出。
- **`now`**：表示每次循环迭代开始时的状态。
- 默认 tactic 能证明这些目标。

## 终止度量

上面的循环只在固定长度的切片上迭代，不需要额外的度量。对于需要证明终止的 `while` 或递归函数，需要给出一个每次迭代都减少的度量，例如：

```text
loop-index-measure = λ now. length now.bytes - now.index
```

度量写为同一记录中的字段，字段名通常是 `loop-<变量>-measure`。对于递归函数 `f`，则写成 `abbrev pub f-size` 之类的大小度量。

循环不变量中，`&` 变量指向的值通过 `.now` 访问；度量直接看到变量本身。如果函数提到 `String` 这类类型，证明中的答案和不变量可能还需要处理该类型的隐藏部分（hidden parts）。

## ghost 参数与调用契约

`proofs/Invariants.antt` 还负责给函数调用提供 ghost 参数：

- 如果调用者拥有一些没有生命周期或类型参数的参数，ghost 参数通常是这些参数的函数；
- 当调用为没有方法的 Trait 传递 `Brand` 时，它以同样方式给出该 Trait 的成员；
- 完整的规则与示例在 `compiler/proving/proof-terms/tests/examples/ghosts/proofs/Invariants.antt`。

## 其他循环相关细节

- `prove!` 可以声明循环体中多个目标共享的中间事实；
- 对 `async fn`，`#[total]` 只表示每次 poll 会结束；
- 某些终止性证明（如带锁的 `join`）仍需要手写证明；
- 不变量里如果提到泛型参数 `T`，可能还需要证明参数化性质，例如上面的 `Stack-is_parametric`。

下一章讨论公理与 Rattle 的可信基础。
