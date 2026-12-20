# 结构体、枚举与模式匹配

Rattle 支持 Rust 风格的复合数据类型：结构体、枚举、模式匹配、泛型、Trait 等。下面的例子来自 `tests/first_programs/rpn`，处于 Rust 方言中：

```rust
#![dialect(Rust)]

#[derive(Debug, Clone, Copy, PartialEq)]
enum Token {
    Number(i64),
    Plus,
    Minus,
    Times,
    Divide,
}

fn tokenize(input: &str) -> Result<Vec<Token>, String> {
    input
        .split_whitespace()
        .map(|word| match word {
            "+" => Ok(Token::Plus),
            "-" => Ok(Token::Minus),
            "*" => Ok(Token::Times),
            "/" => Ok(Token::Divide),
            other => other.parse::<i64>().map(Token::Number).map_err(|_| {
                format!("unknown token: {other}")
            }),
        })
        .collect()
}
```

在方言中，`Clone`、`Copy`、`Debug`、`PartialEq` 等派生和 Rust 基本一致；`match` 的写法和 Rust 相同。

## 普通 Rattle 中的类型

回到普通 Rattle 后，需要额外注意：

- **默认线性**：`struct Pause { is_over: bool }` 不能直接离开作用域；若希望自动丢弃，要写 `#[derive(Drop)]`。
- **Trait 法则**：`PartialEq`、`Ord` 等具有法则语义，手写实现时需要证明其法则；方言中使用的是无法则的宽松比较。
- **`str`、`[T]`、`dyn Trait` 不是类型**：在 Rattle 中每个类型都有确定大小。`&[T]`、`Box<dyn Trait>` 是库提供的二字宽指针结构体，泛型如果要接受它们，需要显式支持。
- **没有 `static mut`、`union`、`repr(packed)`、`repr(C) on enums` 等**，也没有过程宏、构建脚本或包管理器。

## 不变式与 ghost 字段

普通 Rattle 的结构体可以包含 `ghost` 字段。它们只存在于证明中，用来记录类型不变式：

```rust
#[derive(Drop)]
pub struct Even {
    n: u8,
    ghost even: { n % 2 ≡ 0 },
}
```

任何创建或修改 `Even` 的代码都要证明 `n % 2 ≡ 0`；任何持有 `Even` 的代码都可以假定这一点。详细用法见[不变量与模型](../part3/invariants.md)。

## 泛型类型的运行时布局

Rattle 的泛型可以选择单态化，也可以只编译一份并在运行时传入类型的大小和方法，类似 Swift。因此单态化更像一种优化。但代价是：如果泛型代码在运行时布局的类型过大、包含自身或嵌套过深，程序可能中止（与越界不同，这是运行时 abort，不是「证明义务」）。默认类型嵌套深度上限是 128，可用 `--//bazel:max_type_depth` 或编译器的 `--max-type-depth` 调整。

## 枚举与线性字段

线性类型的规则会影响模式匹配：

- 消耗一个线性枚举时，每个分支都必须消耗它的线性字段；
- 某个分支如果只是 `unreachable!()`，仍要写出绑定：`Some(_rest) => unreachable!()`；
- `for` 循环会丢弃迭代器，线性元素建议用 `while let`；
- 带有析构函数（`drop` 有函数体）的类型不能单独移出字段，需要用 `mem::take`、`Option` 或 `ManuallyDrop`。

## 小结

写普通 Rattle 的数据类型时，记住三件事：**默认线性、显式 `Drop`、证明义务替代隐式检查**。方言更适合快速迁移现有 Rust 风格代码；需要契约、不变式或更强保证时再切换到普通 Rattle。
