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

## 结构体与枚举的普通 Rattle 对照

Rust 方言与普通 Rattle 的差别可以通过一个对照理解：

```rust
// Rust 方言
struct Point { x: i32, y: i32 }
enum Shape { Circle { radius: f64 }, Rect { w: f64, h: f64 } }
```

```rust
// 普通 Rattle：需要显式声明可丢弃
#[derive(Drop)]
struct Point { x: i32, y: i32 }

#[derive(Drop)]
enum Shape { Circle { radius: f64 }, Rect { w: f64, h: f64 } }
```

如果 `Point` 应可复制且无析构函数，可加 `#[derive(Copy, Clone, ...)]`（注意派生组合的约束）；如果它是资源句柄，应保留线性或手写 `impl Drop`。

## 模式匹配的细节

Rattle 支持常见的模式形式，但有一些值得注意的差异：

- **引用上的模式**：方言中 `(_, &x)` 这样的模式会自动补引用；普通 Rattle 需要显式写 `&(_, &x)` 或相应解引用模式。
- **守卫（guard）**：`match` 分支可以有 `if` 守卫；注意守卫不能改变被匹配值的借用，另一分支不能使用被前一支借用的值。
- **常量作为模式**：部分常量形式（整数、`char`、`bool`、无字段变体常量及其单字段结构体包装）可用于完整匹配检查；其他常量需要把值写出来或使用 `if` 比较。
- **`ref` 绑定**：`ref`、`ref mut` 可以把匹配到的值按引用绑定；在切片/数组上使用 `rest @ ..` 时，借用规则较严格。
- **`match` 与线性**：每个分支都必须消耗线性枚举的线性字段。即使某个分支会 panic，也写成 `Some(_rest) => unreachable!()`，以显式说明字段被忽略。
- **`if let` 与 `while let`**：`while let` 常用于线性迭代；`for` 循环会丢弃迭代器，因此不适合线性元素。
- **没有 `union`**：需要共享存储时用枚举或其他表示；`repr(C)` on enum、`repr(packed)` 等也不支持。

## 极简指针：没有 `str`、`[T]` 和 `dyn Trait`

在 Rust 中，`str`、`[T]`、`dyn Trait` 是未定大小的类型，引用/指针是宽指针。在 Rattle 中：

- **每个类型都有大小**；`str`、`[T]`、`dyn Trait` 不是类型；
- 库把它们表示为两字长的结构体：`&str`、`&[T]`、`Box<dyn Trait>` 等；
- 一个泛型项只有在显式支持时才能接受这些参数，例如通过形式属性（`#[str_form]`、`#[slice_form]`、`#[dyn_form]`）或专门的指针类型；
- 你可以为自己的指针类型添加 `dyn` 支持，参考 `tests/programs/owner/pointer/src/lib.rt`；
- `Box<str>`、`AsRef<[u8]>` 等写法能工作，是因为库类型声明了对应的「形式」（form）；它们背后仍是结构体，不是真正的动态大小类型。

相关后果：

- 不能像 Rust 那样把 `str` 当作类型参数，也不能对 `dyn Trait` 直接按值操作；
- 形式（form）是独立项，有自己的 impl 副本，方法查找会依据期望类型选择形式；
- 某些 trait 如 `AsRef<str>`、`AsRef<[T]>` 被独立的 `AsStr`、`AsSlice` 等替代；
- `ptr` 与 `size_of` 的限制更多：没有指向切片的裸指针，`size_of_val` 不接受切片/文本。

## 数组、元组与大小

- 元组和参数列表长度不限；但每 16 个字段算一个类型深度层级；
- `dyn` 最多列 16 个 Trait（包括 `Drop`）；
- `Option<char>` 占 8 字节，因为 `char` 没有空闲位可用作判别标签（类似的还有 `Duration`、`Instant`、`SystemTime`、`Layout`、`ThreadId`、持有文件描述符的类型）；
- 字段顺序、布局受编译器控制，不应依赖具体偏移（手写证明中通过布局模型访问）；
- 大数组或深度嵌套的类型可能触发类型深度上限；泛型实例化会放大类型大小，运行时可能因布局失败而中止。

## 派生与 Trait 边界

- `#[derive(Drop)]`：为每个类型参数要求 `T: Drop`；可用 `#[derive_where(Drop)]` 去掉这些约束；
- `#[derive(Copy, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Default)]` 等派生在普通 Rattle 中可能需要满足对应的 Trait 法则或额外边界；
- 手写 `Drop` 会让类型不能是 `Copy`；带 `pin` 字段的析构要写 `&pin mut self`；
- `#[repr]` 支持有限：没有 `repr(packed)`、枚举的 `repr(C)` 或 128 位 `repr`；
- `Pin` / `Unpin` / `Send` / `Sync` 的自动推导与字段类型密切相关；`impl Owns` 的类型还有额外的线程与共享目标。

## 泛型的运行时布局与中止

回顾泛型的两种实现策略：

- **只编译一份**：运行时传入类型的大小与所需方法（类似 Swift）；
- **特化/单态化**：为具体类型生成副本（类似 Rust）。Rattle 把单态化视为优化，因此程序不依赖它。

由于一份代码要处理任意布局，运行时可能出现以下中止（注意不是「证明失败」，而是运行时 abort）：

- 类型太大（超过表或栈限制）；
- 类型包含自身（递归但无间接指针）；
- 类型嵌套超过上限（默认 128）；
- 打开太多 `dyn` 组合导致表耗尽（可尝试用块作用域分段打开）；
- 地址空间被表占用过多（规则可调 `table_space`，默认预留 256 MiB）。

类型深度还会影响证明：一个 crate 的证明对其构建时的深度及更大深度成立；依赖的 crate 可能需要 `needs_type_depth`。递归泛型每次增加 impl 边界都会增加深度，约 85 次调用后可能在运行时中止。

## `dyn Trait` 与形式（form）进阶

库中用一组形式属性把 `dyn` 等概念映射到有大小的结构体：

| 属性 | 作用 |
|---|---|
| `#[str_form(X)]` | 定义 `G<str>` 表示 `X` |
| `#[slice_form(X)]` | 定义 `G<[T]>` 表示 `X<T>` |
| `#[dyn_form(X)]` | 定义 `G<dyn Trait>` 表示 `X<dyn Trait>` |
| `#[tail_ref_form(X, O)]` | 让 `&'a W<dyn Trait>` 表示 `X<'a, dyn Trait>` |
| `#[tail_form(X)]` | 让 `G<W<dyn Trait>>` 表示 `X<dyn Trait, W<dyn Trait>, O>` |
| `#[sized_form(X)]` | 当没有其他参数时 `G<T>` 表示 `X<T>` |
| `#[ref_form(X)]` | 让枚举 `Name` 作为无尺寸类型，`&'a Name` 表示 `X<'a>` |
| `#[form_in(G, X)]` | `G<Name>` 表示 `X` |

理解这些属性有助于读懂 `core` 标准库和错误信息，但普通应用代码通常只需要使用现成的 `&str`、`&[T]`、`Box<dyn Trait>` 等；除非要设计指针类型，否则不必自己声明形式。

## 私有字段与接口

普通 Rattle 拒绝把私有类型放在公共函数签名中（方言则延后到无法命名的调用处才拒绝）。因此设计公共 API 时：

- 导出类型必须在接口可见；
- 结构体字段可以保持私有，契约只能通过 `specs/` 与 `Model` 观察其值；
- 必要时使用 `pub use` 重新导出或提供构造函数 / getter。

## 检查清单：设计一个普通 Rattle 数据结构

1. 它是否需要 `Drop`？是否需要 `Copy`？
2. 它是否需要 `Model` 与 ghost 不变量？
3. 字段是否包含线性类型？`Drop` 派生是否满足字段约束？
4. 实现是否使用原始指针或 `Slot`？如果是，是否需要 `Owns` 与手写证明？
5. 是否公开字段？契约是否只通过规格观察？
6. 是否用于泛型或 `dyn`？类型深度与运行时布局是否可控？
7. 是否需要 `Send` / `Sync` / `Unpin`？手写不安全 impl 会产生待证明目标。
