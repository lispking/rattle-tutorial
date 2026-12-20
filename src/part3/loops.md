# 循环不变量与终止性

循环是函数验证中最常见的难点。为了证明循环，你需要一个**不变量**：它在每次迭代开始时都成立；如果循环需要终止，还需要一个**度量**：每次迭代都严格减少的数。

<figure class="diagram">
  <img src="../images/loop-invariant-cycle.svg" alt="动画演示循环验证：初始化不变量，每轮检查条件、执行循环体、保持不变量，并使终止度量严格减少；条件为假时由不变量推出后置条件">
  <figcaption>图 3-1（动画）：绿色光点沿矩形环路移动一圈 = 一轮迭代；底部橙色条表示终止度量逐轮缩短。注意「初始化」「保持」「退出」分别对应不同证明目标。</figcaption>
</figure>

先把这三件事分开想，就不容易混：

1. **不变量为什么成立**：进入循环前（init）与每轮结束进入下一轮前（preserved）；
2. **循环结束后得到什么**：不变量 `I` 加上循环条件为假，推出函数的 `ensures`（returns）；
3. **为什么会结束**：度量每轮严格递减且非负——终止性通常要单独写、单独证。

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

## 更多循环不变量模式

### 模式一：数组/切片下标与边界

```rust
let mut index = 0;
while index < items.len() {
    let item = &items[index];
    process(item);
    index += 1;
}
```

需要的循环不变量通常包括：

- `index ≤ length items.now`（保证下标不越界；进入循环时由 `index = 0` 建立，循环条件保证 `preserved` 的边界）；
- 若 `items` 是 `&mut` 且循环中借用/修改，需说明 `old` / `new` 关系或使用快照 `Seen`；
- 如果循环中访问 `items[index]`，证明目标需要 `index < length`；循环条件正好给出它。

### 模式二：累加与不溢出

```rust
let mut count = 0;
for &x in readings {
    if x > limit {
        count += 1;
    }
}
```

`count_above` 的不变量同时写：

- 功能部分：`count + above limit remaining ≡ above limit all`；
- 安全部分：`count + length remaining ≤ length all`。

这样 `count += 1` 不溢出由第二个不变量提供，最终 `ensures` 由第一个不变量与 `remaining = []` 推出。

### 模式三：状态机/异步 future

`cancel` 的 `run_for`：

```text
run_for generics = record {
  loop-polls = λ now. generics.F-Future.reaches now.args.future now.future Poll.Pending;
  loop-polls-measure = λ now. now.polls;
}
```

- 不变量说明当前 `future` 是初始 future 通过操作系统调用/轮询到达的 pending 状态；
- 度量是剩余 `polls`；
- 循环每轮 poll 一次并减少 `polls`，当返回 `Ready` 时提前退出。

### 模式四：不变量包含 ghost 计数

`counter` 的 `loop-done` 用一个记录同时写：

- `now.done ≡ pos turns`：运行时的 `done` 与数学轮数对应；
- 份额等于 `counted turns shares`：ghost 状态与数学结果对应；
- `turns ≤ 50`：边界；
- 使用 `loop-done-measure = λ now. 50 - positive_part now.done` 证明终止。

这展示了「运行时状态 + ghost 状态 + 边界」三合一的典型写法。

## `for`、`while`、`loop` 的差异

- **`while`**：最常用；循环条件直接进入证明目标（例如 `index < len`），可以写 measure；
- **`for`**：迭代器会被消耗；对线性元素要用 `while let`；不变量仍需描述“剩余迭代器”的数学内容（如 `count_above` 的 `x-iterator`）；
- **`loop`**：无显式条件，通常通过 `return`/`break` 退出；证明需要说明退出条件（如 `cat` 中 `if count == 0 { return Ok(()) }`）以及循环体保持不变量；终止性度量必须由内部 break/return 或外部条件保证。

## 终止度量的写法与选择

在 `proofs/Invariants.antt` 中：

```text
loop-<变量> = λ now. ...;
loop-<变量>-measure = λ now. ...;
```

要点：

- 度量通常是自然数（如 `50 - done`、`polls`、`length bytes - index`）；
- 每次循环体执行后必须严格减少，且不能为负；
- 对 `usize`/有符号类型，度量表达式可能需要 `positive_part`、`to_nat` 等转换，避免负数问题；
- 如果循环变量是 `&mut` 指向的值，度量中直接使用该变量名（不需要 `.now` 的地方以生成类型为准，常见是直接用当前值）；
- 对递归函数 `f`，用 `f-size` 或 `f-<...>-size` 给出参数/结果的大小度量，并确保递归调用在更小的值上进行；
- 对递归类型的派生 `Drop`（如 `Tree`），写 `Tree-impl-Drop-drop-size`；
- 若循环使用 `break`/`return` 提前结束，终止性证明只需要覆盖真正会继续迭代的路径。

## 隐藏部分（hidden parts）与不变量

当函数提到 `String`、`Vec`、`Future` 等带隐藏组件的类型时，循环不变量或证明答案可能需要处理隐藏参数：

- 生成的目标类型可能带 `ⓛhidden` 等参数；
- 不变量中引用 `now` 的某些投影可能依赖隐藏部分；
- 参照 `vec`、`cancel`、`separate/a` 中 `ready` 的证明写法；
- 如果证明报缺少隐藏参数，通常可以在 `known` 或 `given` 中找到对应字段；不要凭空构造。

## 调试循环证明

1. **先成功初始化**：`loop-x-init` 失败说明进入循环前的事实不足；补充 `requires` 或在循环前用 `prove!`。
2. **再证明保持**：把循环体按操作拆开；每次 `?` 打印中间目标，确认是哪个操作破坏了不变量。
3. **最后证明返回**：循环退出时的目标通常由条件取反与不变量推出；若失败，检查不变量是否足够强（例如缺少“剩余列表为空”的结论）。
4. **终止性单独处理**：先临时去掉 `#[total]` / `total_if` 验证功能部分，再加度量证明终止；这样能区分“不变量功能部分错误”与“度量选择错误”。
5. **用 `only` 限制 tactic**：避免 tactic 在循环相关的复杂定义上超步数；把不变量字段作为 `known.loop-xxx.invariant` 显式传入。

## 循环不变量清单

- [ ] 功能量（累加器、遍历进度、结果关系）是什么？
- [ ] 安全边界（下标、计数、长度、非零、非 NaN）是什么？
- [ ] 循环条件的否定与不变量如何推出后置条件？
- [ ] 每轮结束时每个会变化的量如何保持关系？
- [ ] 是否需要终止度量？它何处严格减少？
- [ ] 不变量是否提及 `&mut` 的 `now` 或参数 `args`？
- [ ] 是否需要处理提前 `return`/`break`/`continue` 分支？
- [ ] 是否遗漏隐藏参数或泛型 `generics` 字段？
- [ ] 不变量中的定义是否 `abbrev`，便于 tactic 展开？
