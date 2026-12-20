# 泛型与 Trait

Rattle 的泛型、Trait、运算符重载和关联类型与 Rust 很接近，但有两个重要目标：**证明一次，适用于所有满足边界的类型**，以及**让 Trait 的语义成为可证明的法则**。

## 泛型只证明一次

编译器可以把泛型函数只编译一份，在运行时传入类型的大小和方法（类似 Swift），也可以像 Rust 那样单态化。无论采用哪种方式，**每个泛型函数只对满足其边界的类型验证一次**。这降低了大型泛型程序的证明负担，也带来一些约束：

- 运行时的类型布局必须正确。如果一个泛型函数实例化出的类型过大、包含自身或嵌套过深，程序可能中止。默认类型深度上限为 128。
- 每次增加一层 impl 边界，都会增加类型深度的层级。某些递归泛型在约 85 次调用后可能因类型嵌套过深而中止。
- 一个抽象类型 `impl Trait` 的返回值会保存它用到的 impl 见证；多层嵌套调用会放大类型大小。

## Trait 的法则

普通 Rattle 中，`PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Hash` 是有法则的。例如，手写 `Ord` 实现必须证明顺序具有传递性。按惯例：

- 该 Trait 的数学规约放在 `specs/Impls.antt`；
- 法则证明放在 `proofs/Impls.antt`。

方言中的比较、哈希、排序和集合使用 `std::lang::rust` 提供的**宽松版本**，没有法则，只证明安全。要让一个类型重新满足有法则的 Trait，可以从 `std::lang::rust::native` 导入对应 Trait；注意运算符本身仍走宽松 Trait，证明需要的结论时可能要显式调用 `Ord::cmp` 等。

## Trait 的 ghost 成员

Trait 可以声明只用于契约和证明的 ghost 成员：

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

`ghost value` 是一个类型级别的函数；每个 impl 给出自己的定义。编译器在证明调用者的 `ensures` 时可以使用具体的 `value` 定义。

## 命名 impl

一个类型可以用不同方式实现同一个 Trait。除了常规的 impl 外，Rattle 支持**命名 impl**：

```rust
impl Ord for Point as ByX { .. }
```

这样调用方可以选择按 `ByX` 排序，也可以选择另一个命名 impl。具体用法见 `tests/programs/orders/README.md`。

## 闭包边界与 `Unconditional`

调用一个 `F: Fn(u8)` 会为闭包自己的 `requires` 产生目标。如果只希望接受那些总能被调用的闭包，可以加上 `F: Unconditional` 边界，这样调用不会留下关于闭包前置条件的目标。

## 其他规则

- 每个 impl 都会验证它继承的默认方法，大 Trait 可能消耗大量内存；如果某个方法没有任何 impl 覆盖，可以标记为 `final` 避免重复验证。
- `Trait` 的提供方法中如果有泛型调用因边界形式被拒绝，可以尝试先写出内部类型的边界，例如 `where Halves<S>: Source`。
- 对带有 `#[may_dangle]` 类型参数的函数或 impl，要遵守更严格的借用规则，详见参考文档。
- 返回 `impl Trait` 时，实际类型会参与 `Send` / `Sync` / `Unpin` 判断，因此修改实现可能破坏调用方。

## 小结

在 Rattle 中写泛型代码时，把 Trait 当成「类型类」：它们既有方法，也有边界、法则和可选的 ghost 成员。泛型证明一次覆盖所有满足边界的实例，这让抽象代码的推理更稳定。
