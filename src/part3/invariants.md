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
