# 不变量与模型

类型也可以拥有契约。**不变量（invariant）**是已验证代码必须为每个该类型的值保持的事实；**模型（model）**是契约用来代表该类型的数学值。

## 用 ghost 字段写不变量

```rust
use std::marker::Model;

#[derive(Drop)]
pub struct Even {
    n: u8,
    ghost even: { n % 2 ≡ 0 },
}

impl Model for Even {
    ghost Value = { ℕ };
    ghost Even = { λ n. n };
}

impl Even {
    #[total]
    pub fn new() -> Even
        ensures { result ≡ 0 }
    {
        Even { n: 0 }
    }
}
```

逐部分看：

- **`ghost even: { n % 2 ≡ 0 }`**：这是一个 ghost 字段，只存在于证明中。创建或修改 `Even` 的代码必须证明这个条件；任何拿到 `Even` 的代码都可以假定它成立。
- **`Model` 的 `Value`**：说明契约把 `Even` 看作自然数 `ℕ`。
- **`Model` 的 `Even`**：函数 `λ n. n` 说明如何从字段计算模型值（类似 `|n| n`）。这就是为什么 `new` 可以直接写 `ensures { result ≡ 0 }` 而不提 `n`。

这个例子留下两个证明目标，默认 tactic 可以证明它们（见[证明写作入门](proofs.md)）。

## Trait 的 ghost 成员

Trait 也可以声明 ghost 成员，由契约引用、每个 impl 定义。例如：

```rust
pub trait Score {
    ghost value: { Self → ℕ };

    fn score(&self) -> u8
        ensures { result ≡ value self.now };
}

impl Score for Card {
    ghost value = { λ it. it.rank };

    fn score(&self) -> u8 {
        self.rank
    }
}
```

调用 `score` 的代码知道结果等于 `value self.now`，而在具体类型 `Card` 上，`value` 会展开为 `rank`。

## `Slot` 与部分初始化的数组

标准库的 `std::slot::Slot<T>` 表示「一个可以容纳 `T` 的空间，没有额外的占位标志」。在契约中它被看作 `Option T`，这样部分填充的缓冲区可以用安全代码表达：

```rust
pub struct Stack<T> {
    slots: [Slot<T>; 8],
    len: usize,
    ghost packed: { len ≤ 8 × specs.AreFullIn slots 0 len },
}

impl<T> Model for Stack<T> {
    ghost Value = { List T };
    ghost Stack = { λ slots len. specs.contents (specs.take len slots) };
}

impl<T> Stack<T> {
    pub fn pop(&mut self) -> T
        requires { 0 < length self.old }
        ensures { self.old ≡ self.new ++ [ result ] }
    {
        self.len -= 1;
        self.slots[self.len].take()
    }
}
```

- `Slot` 的 `put`、`get`、`get_mut`、`take`、`clear` 是安全的（除了 `put`，其余要求槽是满的）。
- `slot::empty_array()` 创建数组，`slot::values` 把满槽借成 `&[T]`。
- `core` 的 `specs/Unsafe/Slot.antt` 提供 `AreFullIn`、`contents` 等规格。
- `tests/programs/by_hand/slots` 展示了需要的两个列表引理，以及当不变量提到 `T` 时的 `Stack-is_parametric` 证明。
- 注意 `Slot` 不会丢弃其中的值，因此派生的 `Drop` 会泄漏剩余内容。

## `Seen<T>`：不占空间的快照

`std::cell::Seen<T>` 是一个不占空间的快照。执行 `let before = Seen::of(&x);` 后，`before.1` 就是 `x` 当时的值。字段里可以保存它，让不变量或模型谈论代码手中已经不再存在的值：

```rust
#[derive(Drop)]
pub struct Countdown {
    start: Seen<u32>,
    left: u32,
    ghost within: { left ≤ start.1 },
}
```

这里不变量 `within` 引用了快照 `start.1`，说明剩余计数不会超过初始值。

## ghost 参数

函数可以有 ghost 参数，例如 `ghost limit: { ℕ }`。调用方通过 `proofs/Invariants.antt` 给出它的值：

```text
below-ghosts = record { limit = 5 }
```

这在给通用容器或带层级的锁传递证明参数时很常见。下一章会看到 `Invariants.antt` 的完整结构。

## 小结

- `ghost` 字段把不变量放进类型，使「构造或修改时证明、使用时假定」成为可能。
- `Model` 决定契约看到什么数学值，隐藏内部表示。
- `Slot` 与 `Seen` 是表达部分初始化和历史值的两个标准工具。

<figure class="diagram">
  <img src="../images/model-invariants.svg" alt="动画图解：物理字段与 ghost 不变量通过 impl Model 映射为数学值，契约只使用这个数学值；方法和构造函数必须保持不变量">
  <figcaption>图：<code>Model</code> 与 ghost 不变量。契约看到的是 <code>Model</code> 计算出的数学值；任何修改字段的方法都要证明 ghost 不变量仍成立。</figcaption>
</figure>

## 从零编写一个带不变量的类型

以「始终为偶数」的 `Even` 为例，建议按以下步骤设计：

1. **确定逻辑含义**：契约希望把 `Even` 当作自然数 `n`，并始终知道 `n % 2 ≡ 0`。
2. **添加 ghost 字段**：在结构体中加入 `ghost even: { n % 2 ≡ 0 }`。它不占运行时存储，只在构造/修改时要求证明，在读取时提供事实。
3. **实现 `Model`**：
   - `ghost Value = { ℕ }` 指定契约中的类型；
   - `ghost Even = { λ n. n }` 指定如何从字段计算数学值。
4. **为构造函数写契约**：
   ```rust
   impl Even {
       #[total]
       pub fn new() -> Even
           ensures { result ≡ 0 }
       {
           Even { n: 0 }
       }
   }
   ```
   构造函数必须证明 `0 % 2 ≡ 0`（不变量）以及 `ensures`（模型值等于 0）。
5. **为修改方法写契约**：任何写入 `n` 的方法都要证明新的 `n % 2 ≡ 0`，并说明 `self.new` 的模型关系。
6. **让证明器检查不变量保持**：自动证明会为字段写入生成不变量目标；复杂修改需要手写中间事实或辅助引理。

### `Model` 的成员细节

`impl Model for T` 可以定义：

- `ghost Value = { T }`：类型 `Value`，契约看到的数学类型；
- `ghost <TypeName> = { λ fields. expr }`：从字段构造模型值的函数；
- 某些类型还可定义 `ghost any = { ... }` 等默认值（如 `Node` 的 `any`）；
- 若一个结构体实现了 `Owns`（拥有原始内存），模型/定义通常由 `Owns` 的 `Value` / `decode` / `definition` 给出，而不是普通的 `Model`。参见 [Unsafe 与手写证明](../part2/unsafe.md) 与 `Vec` 的实现。

### 多个不变量与字段交互

- 不变量可以相互引用（如 `Stack` 的 `packed` 引用 `slots` 与 `len`）；
- 不变量中引用泛型 `T` 时，证明可能要求参数化性质，例如 `Stack-is_parametric`；
- 不变量声明在结构体字段里，构造字面量时必须为每个 ghost 字段提供证明；若证明由上下文直接给出，可以用 `?`/自动 tactic 完成；
- 私有字段加不变量可以隐藏内部表示：调用者只通过契约与 `Model` 使用类型。

## Trait 中的 ghost 成员

Trait 可以声明契约使用的数学函数，由每个 impl 给出定义：

```rust
pub trait Score {
    ghost value: { Self → ℕ };

    fn score(&self) -> u8
        ensures { result ≡ value self.now };
}
```

使用场景：

- `Score::value` 把类型映射到数值，泛型函数可在契约中直接使用；
- Trait 方法可以有 `ghost` 参数、契约，impl 定义 ghost 成员时必须满足一致性（如果 Trait 有相应规定）；
- 对于 `dyn Trait`，契约通过 Trait 的 ghost 成员解释值；具体隐藏类型的实现由调用处决定；
- ghost 成员不参与运行时，但会影响证明义务与调用者能获得的事实。

## `Slot` 与部分初始化

`Slot<T>` 是核心库提供的不变量模式：

- 物理上是一个可以容纳 `T` 的位置，没有“是否已初始化”的标志位；
- 契约把它解释为 `Option T`：未初始化是 `None`，已初始化是 `Some value`；
- `put` 可覆盖任意槽（可能泄漏旧值）；`get` / `get_mut` / `take` / `clear` 要求槽已满；
- `slot::empty_array()` 创建元素全空的数组；`slot::values` 把已满槽借用为 `&[T]`；
- `Stack<T>` 用 `ghost packed` 说明前 `len` 个槽已满，从而让 `push` / `pop` 安全实现而无需运行时标记；
- `Slot` 不负责析构其中的值，所以派生 `Drop` 会泄漏未取出的值；手写 `Drop` 或确保先 `take`；
- 相关规格在 `core` 的 `specs/Unsafe/Slot.antt`（`AreFullIn`、`contents` 等）。

<figure class="diagram">
  <img src="../images/slot-state.svg" alt="动画图解：Slot 数组前 len 个槽已满，push 把 v3 放入 slot 2 并使 len 从 2 变为 3，packed 不变量覆盖前 len 个槽">
  <figcaption>图（动画）：<code>Slot&lt;T&gt;</code> 与 <code>packed</code> 不变量。绿框随 <code>len</code> 扩展或收缩；<code>take()</code> 能安全读取槽，是因为不变量保证该槽已满。</figcaption>
</figure>

关于 `Slot` 的契约细节：

```rust
pub struct Stack<T> {
    slots: [Slot<T>; 8],
    len: usize,
    ghost packed: { len ≤ 8 × specs.AreFullIn slots 0 len },
}

impl<T> Model for Stack<T> {
    ghost Value = { List T };
    ghost Stack = { λ slots len. specs.contents (specs.take len slots) };
}
```

这里的 `specs.take len slots` 从槽数组取前 `len` 个；`AreFullIn slots 0 len` 说该范围内所有槽都是满的。`pop` 的前提 `0 < length self.old` 与不变量一起保证 `slots[len-1]` 是满的，从而 `take()` 满足其 `requires`。

## `Seen<T>`：引用历史值

`Seen<T>` 不占运行时空间，它记住某个值在某时刻的状态：

```rust
let before = Seen::of(&x);
// before.1 就是 x 当时的值
```

在结构体中使用：

```rust
#[derive(Drop)]
pub struct Countdown {
    start: Seen<u32>,
    left: u32,
    ghost within: { left ≤ start.1 },
}
```

要点：

- `Seen<T>` 的字段访问 `start.1` 在契约与不变量中给出快照值；
- 它允许不变量引用「代码手中已经不再存在的旧值」，对实现递推式算法很有用；
- `Seen` 不占用运行时空间，因此不会改变类型布局；
- 与 `&mut` 的 `old` / `new` 配合，可以描述一个时间段内的变化。

## 不变量与 loop / ghost 参数

- `proofs/Invariants.antt` 中的循环不变量可引用 `now`（每次迭代开始的状态），并可引用函数参数与 ghost 参数；
- 对 `&mut` 参数 `n`，不变量中 `n.now` 表示当前指向值；而度量 `measure` 通常直接使用数值字段；
- ghost 参数由 `Invariants.antt` 的 `*-ghosts` 记录提供，例如：
  ```text
  with_level-locked-ghosts = record { level = some 0 }
  ```
- 需要隐藏部分（hidden parts）的类型可能要求不变量/答案带上隐藏参数，例如泛型类型、future、带分配器的容器；
- 对于递归类型，需要给出大小度量（如 `Tree-impl-Drop-drop-size`）来证明派生 `Drop` 终止。

## 编写不变量的常见错误

| 错误 | 后果 | 修正 |
|---|---|---|
| 不变量中忘了写 `len` 的取值范围 | 下标/切片目标无法证明 | 增加 `len ≤ slots 长度` 等 |
| 用 `Model` 暴露可变字段但未加 ghost 不变量 | 调用者可以构造非法值 | 将约束字段设为私有并在构造器/方法中证明 |
| 不变量过强，构造函数无法证明 | 类型无法创建 | 放松到实际需要的性质，或计算时满足它 |
| 忘记 `ghost` 字段不会参与计算 | 以为运行时检查存在 | 记住不变量仅在证明中使用，运行时无开销也无保护 |
| `Seen` 引用错误字段 | 证明无法建立关系 | 用 `Seen::of(&field)` 并核对 `.1` 的含义 |
| 对 `dyn Trait` 使用具体类型的不变量 | Trait 边界不足以知道该不变量 | 把不变量写进 Trait 的 ghost 成员/契约 |

## 不变量的阅读方法

读一个带不变量的类型时：

1. 找 `Model` 或 `Owns`，确定契约看到的数学值；
2. 找 `ghost` 字段，列出所有始终成立的事实；
3. 看构造函数：它如何建立不变量；
4. 看修改方法：契约如何说明修改后的不变量保持；
5. 看不变量在循环/证明中的引用方式（`now.field`、`args.xxx`）。

理解了这三层——**模型（契约看到什么）、不变量（始终成立什么）、方法与证明（如何建立与保持）**——就掌握了 Rattle 处理抽象类型的核心方法。
