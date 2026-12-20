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

## 一个完整的 Trait 契约例子

仓库中 `tests/programs/separate/a/src/lib.rt` 的 `Score` 展示了 Trait 如何携带数学含义：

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

pub fn best<T: Score>(x: &T, y: &T) -> u8
    ensures { result ≡ specs.larger (T-Score.value x.now) (T-Score.value y.now) }
    total_if { T-Score.score-total_if this-call x × T-Score.score-total_if this-call y }
    panics_only_if { T-Score.score-allows this-call x panic ⊎ T-Score.score-allows this-call y panic }
{
    max(x.score(), y.score())
}
```

读法：

- **ghost 成员 `value`**：把一个 `Score` 类型的值映射为自然数。它只用于规格与证明；
- **方法契约**：`score` 返回的值等于 `value self.now`；
- **impl 定义**：对 `Card`，`value` 就是它的 `rank` 字段；
- **泛型调用者**：`best` 不关心 `T` 是什么，只知道它满足 `Score`；因此契约可以直接用 `T-Score.value` 表达数学含义；
- **`total_if` / `panics_only_if`**：泛型函数是否终止/是否 panic 取决于边界方法的对应属性，调用者必须提供这些事实。

这解释了 Rattle 泛型证明的重要模式：**Trait 的规约必须足够精确，泛型函数才能在不展开具体 impl 的情况下证明。**

## Trait 法则与手写实现

普通 Rattle 中以下 Trait 具有代数法则：

- `PartialEq` / `Eq`：自反、对称、传递；`Eq` 要求真正的等价关系；
- `PartialOrd` / `Ord`：与相等一致的全序/偏序法则；
- `Hash`：相等值的哈希相同；
- `Clone`：克隆结果是否等于原值由 `is_clone` 关系描述，默认不保证。

实现要求：

- 手写的 `PartialEq` / `Ord` 实现要证明其法则；公理与契约写在 `specs/Impls.antt`，法则证明在 `proofs/Impls.antt`；
- 派生的比较和哈希通常自动生成对应规约与证明，但受字段类型与派生集合影响；
- `Hash` 的实现必须证明等值哈希一致（`Hash` 规格）；
- 若类型带泛型参数，法则通常要在参数满足相应边界时证明。

`core` 库提供了许多现成引理：

- `specs/Lemmas/Traits/Cmp.antt`：哪些比较有法则以及能推出什么；
- `specs/Lemmas/Traits/CmpLists.antt`、`CmpLoops.antt`：列表/循环比较；
- `specs/Lemmas/Traits/Hash.antt`：等值哈希一致；
- `specs/Lemmas/Traits/Clone.antt`：克隆和等式的关系（`ExactClone`）；
- `specs/Lemmas/Traits/PartialCmp.antt`：`PartialEq` / `PartialOrd` 法则。

默认 tactic `with_exact_clones` 会加入泛型代码中 `IsEquality` 相关克隆事实；集合代码常需要 `ExactClone`。

## 命名 impl

普通 Rattle 允许一个类型以多种方式实现同一个 Trait：

```rust
impl Ord for Point as ByX { .. }
```

- `impl Trait for Type as Name` 给实现命名；
- 调用方可以指定使用哪个实现（例如排序时按 `ByX` 或另一个命名 impl）；
- 这在需要多种排序策略、多种等价关系时非常有用；
- 具体语法与使用见 `tests/programs/orders/README.md`。

## 关联类型、泛型方法与边界

Rattle 的关联类型、GAT（泛型关联类型）、泛型方法在普通 Rattle 中大多可用，但有若干限制：

- 关联类型可以带约束，例如 `type Item: Iterator`；
- GAT 可以是 `type Edges<'a>: Iterator`，但当 Trait 有接受该类型闭包的方法时，契约会忽略部分 `where` 约束，泛型调用可能需要写 `'static`；
- 一个类型不能同时通过两条路径到达同一关联类型的不同实现（否则会被视为不同类型），必要时把关联类型提升为类型参数；
- 关联类型可能让 `Any`、`Send`、`Sync` 的推导复杂化；
- `trait` 的方法可以要求 `final` 避免每个 impl 重复验证默认方法。

### 泛型边界的书写建议

- 显式写出所需边界：`T: Drop`、`F: Unconditional`、`T: ExactClone`；
- 在泛型 struct 保存内含关联类型的值时，要注意「witness」与「两个路径」的问题；可以重构类型参数化，例如 `struct Map<Place>(Place)`；
- 若调用因 `F: Fault<Halves<S>>` 这类嵌套边界被拒绝，尝试在 `where` 中先声明内部类型满足边界，如 `where Halves<S>: Source`；
- 对递归泛型或高阶递归，限制类型深度（默认 128）并关注运行时类型布局。

## `dyn Trait` 与 Trait 对象

Rattle 的 `dyn Trait` 不是无尺寸类型，而是以结构体形式表示（通常两个字）：

- `Box<dyn Trait>`、`&dyn Trait` 在库中有专门的形式；
- 只有显式支持 `dyn` 的指针类型才能接受 `dyn Trait`；可以给自己的指针类型实现 `dyn_form` 扩展；
- Trait 可以有 `ghost` 成员与契约，`dyn Trait` 的调用使用该 Trait 的契约；
- `dyn` 的 `Send`、`Sync`、`Unpin` 以及 supertrait 规则较细，`&dyn Trait` 在方法签名中要考虑对象安全；
- 向上转型（upcast）与 `dyn` 的 trait 绑定可能引入类型差异：重复写 trait 绑定（如 `dyn Bytes<Item = u8>` 与 `dyn Bytes`）可能被视为不同类型；
- 某个 `dyn Trait` 在 `Box`/`Rc`/`Arc` 中的契约与隐藏类型有关；`Box<dyn Trait>` 的 `Drop` 可能是 partial 的，因此「丢弃是否 panic/终止」需要边界说明。

## 方法查找与 impl 重叠

Rattle 的 Trait 查找遵循与 Rust 类似但更严格/更可预测的规则，以下现象常见：

- 标准库的额外方法、trait 方法与固有方法之间可能重名；用完全限定路径消歧；
- blanket impl（如 `impl<T: A> B for T`）可能让某个具体 impl 被跳过或产生歧义；
- `impl<T> Trait for T` 的覆盖范围与 `TypeId`、`Any` 相关时有限制；
- `&`、`&mut`、`Box`、`Rc`、`Arc` 等指针的 impl 不会自动覆盖 `dyn`、切片或文本；
- `where` 子句会隐藏某些 impl，但不会隐藏比较操作中的 impl；
- 对字面量、闭包、元组等，类型可能由后续上下文反推；必要时显式写出类型或完整路径。

## 为泛型代码写证明

泛型函数的证明通常需要：

1. **边界提供的方法契约**：如 `F-FnOnce.pre`、`T-Score.value`、`T-Drop.dropped`；
2. **`total_if` / `panics_only_if` 的条件**：把所有边界方法的终止/panic 事实组合起来；
3. **ghost 成员的定义**：在 impl 上定义 `ghost Value`、`ghost is_clone`、`ghost dropped` 等；
4. **不变量参数化**：如果类型不变量提到泛型 `T`，可能需要 `NAME-is_parametric` 之类的证明，见 `Stack-is_parametric`；
5. **类型参数的契约**：如果规范要求 `T` 的某些性质（如元素互异、克隆相等），以 ghost 成员或 Trait 边界表达。

对于复杂泛型函数，建议先写一个具体类型的实现并证明它，再抽象为 Trait 边界；这样可以区分「规约本身有问题」和「泛型推理缺少边界」。

## 小结

- 泛型证明一次适用所有满足边界的类型；Trait 是承载契约、ghost 成员和法则的主要工具。
- 普通 Rattle 的比较/哈希/克隆具有数学法则；需要法则时使用显式规格与证明。
- `dyn Trait`、关联类型、嵌套边界和名称查找是高级主题，以编译器消息与 `REFERENCE.md` 为准。
