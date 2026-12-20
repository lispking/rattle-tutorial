# 线性类型、Drop 与 Copy

Rattle 与 Rust 在类型使用规则上的一个重要区别是：**默认类型是线性的**。值离开作用域时会被怎样处理，取决于它属于哪一类类型。

## 三类类型

| 类别 | 默认情况 | 值离开作用域时 | 能否复制 |
|---|---|---|---|
| **线性（linear）** | 默认 | 必须恰好被消耗一次，直接丢弃是错误 | 不能随意复制 |
| **`Drop`** | `#[derive(Drop)]` 或手写 `impl Drop` | 像大多数 Rust 类型一样，被自动丢弃 | 不能随意复制 |
| **`Copy`** | 显式派生或实现 | 可以离开作用域，也可以用 `memcpy` 自由复制 | 可以，无析构函数 |

泛型参数默认也是线性的。因此，泛型代码如果想丢弃一个 `T`，必须要求 `T: Drop`。

<figure class="diagram">
  <img src="../images/linear-consumption.svg" alt="动画高亮对比线性、Drop、Copy 三类类型：线性必须恰好消耗一次，Drop 离开作用域自动丢弃，Copy 可自由复制">
  <figcaption>图 2-3（动画）：动画会依次高亮三类面板。判断一个类型的行为时，先问两个问题：能否复制？离开作用域时是否允许自动丢弃？</figcaption>
</figure>

读图时区分两个容易混淆的点：

- **线性**限制的是「离开作用域时必须已经被消耗」，不是禁止移动或借用；它仍然可以传入函数、放入容器、通过模式匹配拆开。
- **`Drop`** 允许值在作用域结束时自动清理一次，但不能随意复制；**`Copy`** 才能复制。

## 给自定义类型加 `Drop`

```rust
#[derive(Drop)]
struct Pause {
    is_over: bool,
}
```

派生 `Drop` 后，这个类型的行为就和普通 Rust 类型一样：可以离开作用域，编译器会负责丢弃它。

如果想自定义析构，实现 `fn drop(&mut self) { .. }`：

```rust
impl Drop for MyType {
    fn drop(&mut self) {
        // 清理逻辑
    }
}
```

编译器在析构函数执行后会继续丢弃每个字段。因此，含有线性字段的类型不能实现 `Drop`——否则在线性字段被丢弃时没有人负责消耗它。

一个只写 `fn drop(&mut self);` 而不写函数体的写法可以用于「只丢弃字段」的情况，这样用模式取出部分字段仍然可行；但如果写了自定义析构体，就不能把字段单独移出，通常要借助 `mem::take`、`Option` 或 `ManuallyDrop`。

## 消耗线性值

线性值可以通过一个写出全部字段的模式来消耗：

```rust
let Holder { bytes, rest: _ } = holder;
```

这里 `_` 字段会在值离开作用域时被丢弃；如果字段本身是线性的，则不能这样忽略。

对于线性枚举，`match` 的每个分支都必须消耗它的线性字段；即便某个分支会 panic，也要写 `Some(_rest) => unreachable!()`。此外，`for` 循环会丢弃迭代器，因此在线性元素上迭代时要用 `while let` 手动控制。

线性并不等于绝不泄漏：安全代码仍然可以把线性值留在静态变量、`Rc` 循环或一个 `Slot` 里而不消耗它。

## 递归类型与派生 Drop

递归类型派生的 `Drop` 只有在类型（或整个 crate）标记了 `#[total]`，并且在 `proofs/Invariants.antt` 中给出大小度量时，才被证明是终止的。例如 `Tree` 的派生析构需要证明 `Tree-impl-Drop-drop-size`。

`#[derive(Drop)]` 会要求所有类型参数都实现 `Drop`，哪怕它只出现在 `PhantomData` 中。如果不想加这些约束，可以使用 `#[derive_where(Drop)]`。

## 与 Rust 方言的关系

在 Rust 方言中，模块声明的类型默认具有隐式 `Drop` 行为，所以你在方言里写 `struct S` 不需要 `#[derive(Drop)]`。一旦切换到普通 Rattle，默认的线性规则重新生效，需要显式添加 `Drop` 或 `Copy`。

## 小结

- 普通 Rattle 默认线性：值必须被恰好使用一次。
- 需要 Rust 式的自动丢弃时，派生或实现 `Drop`。
- 泛型代码丢弃 `T` 需要 `T: Drop` 边界。
- 线性约束防止「忘记处理」值的错误，但不阻止内存泄漏。

## 如何为类型选择类别

遇到一个新类型，可以按下面的顺序决定：

1. **需要复制吗？** 如果每个值可以自由复制且没有清理动作（如数字、布尔、坐标），用 `Copy`。
2. **需要自动丢弃吗？** 如果值离开作用域时应该自动清理（如 `String`、容器、文件句柄），实现 `Drop`（通常 `#[derive(Drop)]`），并确保字段都能丢弃。
3. **拥有某种资源且消耗时必须转移吗？** 如果遗忘使用它本身就是错误（如「必须提交的事务」「必须归还的锁」「线性列表」），保持线性，不需要 `Drop`。
4. **泛型中呢？** 记住泛型参数 `T` 默认线性；如果函数需要丢弃 `T`，必须加 `T: Drop` 边界。

一个快速对照：

| 类型 | `Copy` | `Drop` | 线性（默认） |
|---|---|---|---|
| `u8`、`bool`、`f64` | 是 | 否 | 否 |
| `String`、`Vec<T>`、`Box<T>` | 否 | 是 | 否 |
| 自定义 `#[derive(Drop)] struct Pause` | 否 | 是 | 否 |
| `struct Ticket;`（无 derive） | 否 | 否 | 是 |
| 线性枚举 `enum Step { Next(Ticket), Stop }` | 否 | 否 | 是 |

## 消耗线性值的模式

线性值必须被「用掉」。常见方式：

```rust
// 1. 传给接受所有权的函数
consume(ticket);

// 2. 解构并命名每个字段
let Ticket { id, nonce } = ticket;

// 3. match 枚举，每个分支消耗线性字段
match step {
    Step::Next(t) => consume(t),
    Step::Stop => (),
}

// 4. 在循环中手动控制，不要用 for（for 会丢弃迭代器）
let mut iter = items.into_iter();
while let Some(item) = iter.next() {
    consume(item);
}
```

注意：

- 用 `_` 忽略线性字段时，该字段会在值离开作用域时被丢弃（如果它是线性类型，这本身就是一个错误）。若只想忽略某个线性字段，需要显式匹配并消耗它。
- 在 `match` 的一个会 panic 的分支里，线性字段也必须被消耗或显式说明：`Some(_rest) => unreachable!()`。
- 可以把线性值方法化传递，如 `self.0.take()`，但 `Option` 的 `take` 等库方法要求类型是 `Drop` 或自身正确管理。

## 自定义析构函数的约束

```rust
impl Drop for Connection {
    fn drop(&mut self) {
        self.close();
    }
}
```

约束与行为：

- 析构函数 `fn drop(&mut self)` 由编译器调用，**不能手动调用**。
- 编译器随后会丢弃每个字段；因此类型不能同时拥有需要手动处理的线性字段。
- 有自定义析构体的类型不能把字段单独移出；需要 `mem::take`、`Option` 字段或 `ManuallyDrop`。
- 想消耗一个线性元素容器时，需要取出其组成部分并调用 `unsafe` 的 `mem::forget_linear`。
- 如果类型有 `pin` 字段，析构函数参数要写成 `&pin mut self`。
- 写 `fn drop(&mut self);`（没有函数体）只丢弃字段；这样类型仍可用模式拆出字段。它不提供自定义析构，因此不会阻止 `Copy`？——不，它仍算作析构器，不能同时是 `Copy`。当需要自己的 Drop 边界或契约时，可用这种声明代替 derive。

在契约中，`drop(&mut self)` 的子句也覆盖随后对字段的丢弃，且 `self` 表示被丢弃的值本身。`Drop` 还有第二个库内部使用的方法 `needs_drop`，一般的 `Drop` 边界会在 `drop` 之后列出它。

## 泛型、派生与边界

- `#[derive(Drop)]` 会为每个类型参数添加 `Drop` 边界（即使参数只出现在 `PhantomData` 中）。若不想这样，用 `#[derive_where(Drop)]`。
- 递归类型派生的析构只有在类型（或 crate）标记 `#[total]`，且在 `proofs/Invariants.antt` 中给出大小度量时，才被证明终止。例如 `Tree` 需要 `Tree-impl-Drop-drop-size`。
- 泛型代码的 `Drop` 边界可以携带额外契约：析构是否终止（`total_if`）、是否 panic（`panics_only_if`）、丢弃的元素具有哪些性质（`dropped`、`drop-total_if`、`drop-allows`）。`Vec<T>` 的证明就展示了这些。
- `Copy` 类型也可能手写 `clone`；`extend_from_slice` 等会调用它。泛型代码若要保证克隆结果相等，可使用 `ExactClone` 或 `IsEquality` 相关约束。

## 处理线性元素容器

标准库提供 `Slot<T>`（契约视为 `Option T`）和 `Slots` 等工具，让部分初始化、无标志位数组等场景可用安全代码读写：

- `Slot::put` 不要求槽为空，但放入后旧值可能泄漏；
- `get` / `get_mut` / `take` / `clear` 要求槽已满；
- `Slot` 不会自动丢弃其中的值，所以派生 `Drop` 会泄漏尚未取出的元素。

如果你手写一个线性元素容器，通常需要：

1. 用手写证明实现 `Owns`，说明容器拥有哪些元素；
2. 为 `push` / `pop` / `drop` 写契约与证明；
3. 用 `Slot` 或 `ManuallyDrop` 管理未初始化存储；
4. 注意 `mem::forget_linear` 等 `unsafe` 操作的契约。

## 线性类型与并发、异步

线性规则在并发与异步中尤其重要：

- 一个线性值不能跨 `await` 存活，因为 future 可能被丢弃；持有线性锁守卫跨 `await` 会被拒绝。
- `thread::join`、`spawn` 涉及的所有权转移会要求闭包和返回值满足 `Send`、`Drop` 等边界；具体见[线程、锁与 SIMD](threads-simd.md)。
- `async` 块和闭包不能捕获线性值。

## 小结

线性类型是 Rattle 表达资源纪律的核心。写类型时问自己两个问题：「这个值离开作用域时应不应该自动清理？」「如果忘记使用它，应该编译失败吗？」答案决定选择线性、`Drop` 还是 `Copy`。对于泛型和容器，边界与契约往往比类型本身更复杂。
