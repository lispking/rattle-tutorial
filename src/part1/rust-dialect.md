# 从 Rust 方言起步

对熟悉 Rust 的读者来说，Rattle 最容易的入口是 **Rust 方言**。你几乎可以写普通 Rust，同时自动获得内存安全证明，不需要先写契约。

## 启用方言

有两种方式进入 Rust 方言：

- 在模块开头写 `#![dialect(Rust)]`；
- 直接使用 `.rs` 文件——它等价于在该文件中开启 Rust 方言。

方言中：

- 整数溢出、除零、越界移位和越界下标都会 **panic**；
- panic 直接中止进程，不发生栈展开；
- 浮点数可以是 NaN；
- 整数之间的类型转换会截断，浮点转整数会饱和；
- 模块声明的类型默认可以被丢弃，不需要 `#[derive(Drop)]`。

从 Rattle 的语义角度看，方言是普通 Rattle 的语法糖（desugaring）。借用检查器、MIR、程序逻辑和后端看到的都还是普通 Rattle，所以方言程序得到的是普通的验证结论。和前端其余部分一样，方言的脱糖过程是可信的；它被证明不会破坏内存安全，但没有功能规约，行为细节由测试检查。

## 一个完全不用证明的例子

下面是 `tests/first_programs/word_frequency` 里的词频统计程序，第一行只有 `#![dialect(Rust)]`：

```rust
#![dialect(Rust)]

const TEXT: &str = "The rain fell on the roof, and the rain fell on the road. \
The road was long, and the night was longer. \
Was anyone still awake? Only the lighthouse keeper was!";

#[derive(Debug)]
struct WordCount {
    word: String,
    count: usize,
}

fn normalize(word: &str) -> String {
    word.chars()
        .filter(|c| c.is_alphabetic())
        .collect::<String>()
        .to_lowercase()
}

fn count_words(words: &[String]) -> Vec<WordCount> {
    let mut counts: Vec<WordCount> = Vec::new();
    for word in words {
        match counts.iter_mut().find(|entry| entry.word == *word) {
            Some(entry) => entry.count += 1,
            None => counts.push(WordCount {
                word: word.clone(),
                count: 1,
            }),
        }
    }
    counts
}

fn main() {
    let words: Vec<String> = TEXT.split_whitespace().map(normalize).collect();
    let sentences = TEXT.chars().filter(|c| matches!(c, '.' | '?' | '!')).count();
    let letters: usize = words.iter().map(|w| w.len()).sum();

    println!("Words: {}", words.len());
    println!("Sentences: {sentences}");
    println!(
        "Average word length: {:.2}",
        letters as f64 / words.len() as f64
    );

    if let Some(longest) = words.iter().max_by_key(|w| w.len()) {
        println!("Longest word: {longest}");
    }

    let mut counts = count_words(&words);
    counts.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.word.cmp(&b.word)));

    println!("\nMost common words:");
    for (rank, entry) in counts.iter().take(5).enumerate() {
        println!("{}. {:<8} {}", rank + 1, entry.word, "#".repeat(entry.count));
    }

    let once: Vec<&str> = counts
        .iter()
        .filter(|entry| entry.count == 1)
        .map(|entry| entry.word.as_str())
        .collect();
    println!("\nUsed only once: {}", once.join(", "));
}
```

它不需要任何契约，也不需要手写证明，就能获得验证结论。但请准确理解这个结论：

> 验证只说明程序是**内存安全**的。它仍可能 panic、永远运行，或者打印错误的答案。

例如 `words.len()` 作为除数时如果列表为空就可能把程序打爆，方言会保证这个 panic 是安全的，但不会证明它不会发生。要证明程序不会 panic、会终止或输出正确结果，需要写契约和证明。

## 方言与普通 Rattle 的差别

方言不是另一个编译器后端，而是在名称解析和展开阶段改写设置。除上面提到的操作检查外，还有这些重要差异：

- **隐式 `Drop`**：方言里 `struct S` 默认可以被丢弃；普通 Rattle 需要 `#[derive(Drop)]`（除非你自己写了 `impl Drop`）。
- **隐式边界**：泛型参数、Trait、`dyn Trait` 默认带 `Drop` 或 `Unconditional` 等边界，普通 Rattle 需要显式写出。
- **操作被改写为检查版本**：该检查失败时中止程序，然后把结果交给普通操作；普通 Rattle 的每个运算符都会产生证明义务。
- **宽松比较**：方言中的 `Ord`、`HashMap`、`sort` 等使用 `std::lang::rust` 的无法则版本，只保证安全；普通 Rattle 的 `PartialEq` / `Ord` 有法则需要证明。
- **默认 unconfined**：`.rs` crate 根或带有 `#![dialect(Rust)]` 的 crate 根中，没有 IO 子句的函数默认是 `#[unconfined]`，可以自由使用 `println!` 等 IO。

## `.rs` 文件的限制

`.rs` 文件用起来最省事，但有些明确的限制：

- 不能在文件中写契约、ghost 代码、`#![dialect(..)]` 或 `#[total]` 这类标记；需要这些时，把文件改名为 `.rt` 并加上 `#![dialect(Rust)]`。
- 作为 crate 根时，它会让整个 crate 变成 unconfined crate（所以无法约束 IO）。
- `ghost`、`requires`、`ensures`、`gen` 在 `.rs` 中是普通标识符；在 `.rt` 文件中不能这样命名（需要写成 `r#gen` 等）。
- 不支持某些措辞的 `cfg`：`.rt` 只支持 `cfg(test)`，而 `.rs` 支持常见的 `cfg`、`cfg_attr`、`cfg!`。

两种方言可以互相调用。要让一个模块回到普通 Rattle，可以在子模块里写 `#![dialect(Rattle)]`。

## 什么时候还需要证明

即使使用方言，以下情况仍可能要求证明：

- 调用一个带 `requires` 的函数，除非该前提只是某个闭包的前置条件；
- 声称函数会终止或不会 panic（例如 `#[total]`、`#[never_panics]`）；
- 覆盖迭代器的 `count`、`last`、`nth`、`nth_back`，这些需要满足 Trait 的 `ensures`。

下一章会从普通 Rattle 的契约与证明正式起步。如果你想先看方言的完整行为差异，可阅读仓库中的 `tests/dialect/README.md`。

## 方言到底改写了什么

Rust 方言不是简单的语法开关，它在名称解析与展开阶段改写了一批设置。理解这些设置能解释「为什么方言里写普通 Rust 就能通过」。下表是 `tests/dialect/README.md` 的核心设置：

| 设置 | 在方言中 | 在普通 Rattle 中 |
|---|---|---|
| `implicit_drop` | `struct S` 自动可丢弃；Trait / 泛型默认有 `Drop` 边 | 需要 `#[derive(Drop)]`，泛型需要 `T: Drop` |
| `implicit_unconditional` | `<F: Fn()>`、`fn()` 调用无需证明前提 | 调用闭包要为 `requires` 产生目标，除非有 `F: Unconditional` |
| `checked_operations` | `a + b`、`a[i]` 等变成「先检查再执行」，失败则 panic/abort | 产生证明义务 |
| `lossy_casts` | `a as T` 调用无前提的转换（整数截断、浮点饱和） | 需要证明结果适合目标类型 |
| `constants_as_methods` | Trait 中的 `const N: usize;` 变为只返回常量的方法 | 直接支持关联常量 |
| `unsized_syntax` | 接受 `T: ?Sized`、`impl Trait for str`、`impl dyn Trait` 等写法 | `str`、`[T]`、`dyn Trait` 不是普通类型；用指针结构体与形式属性支持 |
| `loose_comparisons` | `Ord`、`HashMap`、`sort` 等使用 `std::lang::rust` 的无序/无法则版本 | 使用有法则的 `PartialEq`、`Ord`，需要证明法则 |
| `private_in_interfaces` | 允许私有类型出现在公共接口，直到不可命名处才报错 | 编译期拒绝 |
| `resetting_patterns` | 在引用上匹配 `(_, &x)` 自动补 `&` | 需要显式解引用模式 |
| `unconfined_by_default` | 无 IO 子句的函数默认 unconfined（crate 根） | 默认受限，只能通过参数或静态做有限效果 |

此外，方言里的操作会调用 `core` 中带检查的实现；`&s[i..j]` 变为 `s.get(i..j).unwrap()`；`x.sqrt()`、`s.split_at(n)` 等会切换到无前置条件的版本。这些检查是编译器信任的前端转换的一部分，不产生 MIR 上的证明义务。

### 常量与静态变量

在方言中，函数内部的运算不再产生目标；但**常量或静态变量保留 Rattle 的运算符与下标**，除了一个静态变量或标量常量可以计算出 NaN。单表达式常量中算术的目标会附带答案，但 `usize` / `isize` 移位除外。持有元组或其他 crate 类型的常量需要 `const_eval = True`，否则会被当作运行时求值并检查。

### 条件编译与 `cfg`

- `.rs` 支持完整的 `cfg`、`cfg_attr`、`cfg!`；
- `.rt` 只支持 `cfg(test)`，因为其他条件可能增删契约；
- 被 `cfg` 判为假的部分在早期阶段就被擦除，不检查也不证明，但 `test` 条件例外：构建会分别按测试与非测试两种方式证明；
- `env!` / `option_env!` 只读取规则中 `crate_env` 提供的值，不读取编译器自身环境；
- 没有 lint，`allow` / `deny` / `forbid` 等属性会被忽略。

## 方言中的比较、哈希与集合

这是一个容易踩坑的地方：

- **宽松 Trait**：方言中的 `Ord`、`PartialOrd`、`PartialEq`、`Hash` 和运算符指向 `std::lang::rust` 的 `LooseOrd` 等，没有传递性、反对称性等法则要求，只保证内存安全。
- **宽松类型与有法则类型不互通**：一个在方言中定义的类型不能同时满足普通 Rattle 的有法则边界；需要先通过 `std::lang::rust::native` 导入有法则版本。
- **集合不同**：`HashMap`、`HashSet`、`BTreeMap`、`BTreeSet`、堆和排序在方言里是宽松实现，与普通 Rattle 的集合是不同类型，可以用 `from_native` / `into_native` 转换。
- **哈希种子**：方言的 `HashMap::new()` 与 `HashSet::new()` 使用固定种子，对抗性键可能导致二次复杂度；接受外部输入的程序应使用 `RandomState`。
- **去重**：收集到 `BTreeMap` / `BTreeSet` 按 `cmp` 去重，不询问 `==`。
- **`partial_cmp`**：无类型参数且同时派生 `PartialOrd` 与 `Ord` 时，派生的 `partial_cmp` 可能调用 `cmp`。
- **哈希与变体**：派生的 `Hash` 按变体在枚举中的位置（`usize`）区分变体，与 `repr` / 判别值无关。
- **函数指针**：按地址比较，所以只是宽松比较；同一构造子的两次出现（如 `Some`）地址不同。
- **收紧类型**：从 `std::lang::rust::native` 导入有法则 Trait 后，派生和 impl 才参与法则证明；但运算符仍走宽松 Trait，证明需要结论时显式调用 `Ord::cmp`。

## 名称查找的常见坑

无论是哪种方言，方法调用都按「第一个适配」查找，且可能不是你以为的那个方法：

- 标准库的额外方法优先于你的 Trait 方法，例如 `Vec` 的 `try_push`、`File` 的 `close`；当你的 Trait 方法同名时可能产生歧义。
- 对引用调用 `fn drop(self)` 会找到 `Drop::drop` 而被拒绝。
- 标准库缺少某方法时，你自己的 Trait 方法可能悄悄接管；缺少某个 impl 时，查找可能跳过它，例如普通 `String` 没有 `Deref` / `Index<RangeFull>`。
- 导入 `Deref` 不会导入 `DerefStr` / `DerefSlice`，所以对指向文本或切片的指针解引用得到的是指针本身。
- `clone` / `to_owned` 可能只复制引用，而不是深拷贝。
- 元组的 `Default` / `Debug` / `Hash` / 比较在字段很多时也会被查找命中。
- 字面量类型可能由「此处唯一适配的 impl」决定，而不是默认的 `i32`。
- 通过 Trait 调用方法可以避免歧义：写 `Trait::name(&value)` 或 `Ord::cmp`。

如果某个调用出现 `CannotInfer` 或找不到方法，先明确写出类型或 Trait 路径。

## 从 Rust 项目迁移到 Rattle 的清单

1. **先放入 `.rs` 文件**或加 `#![dialect(Rust)]`，不要一开始改写为普通 Rattle；先让编译器证明内存安全。
2. **检查 crate 根**：如果 `.rs` 文件是根，crate 会变成 unconfined crate；库如果需要被受限代码调用，使用普通 Rattle 根文件并只在子模块里加 `#![dialect(Rust)]`。
3. **确认 edition**：`.rs` 默认 2024；旧 crate 用规则中的 `crate_edition`（2015/2018/2021）声明，否则临时值析构时机可能静默变化。
4. **检查 `cfg` / `env!`**：需要 `crate_features`、`crate_env` 等规则参数，不会自动读取构建环境。
5. **检查 `unsafe` 与 C FFI**：外部依赖的契约会成为公理；没有定理覆盖包含 FFI 的可执行文件，调用外部代码的程序若被外部调用可能需要 `proved = False`。
6. **把要写契约的代码迁到 `.rt` 普通 Rattle 模块**：去掉 `#![dialect(Rust)]`（或在该子模块写 `#![dialect(Rattle)]`），逐步添加 `#[derive(Drop)]`、`Copy`、边界与契约。
7. **逐个函数加 `requires` / `ensures`**：先写 `specs/` 定义，再写契约，最后补证明；不要一次改完整 crate。
8. **检查比较与集合**：需要法则证明时切换到 `std::lang::rust::native` 或重写类型；外部输入场景换用 `RandomState`。
9. **查看限制**：方言额外拒绝一些形式（`Box` 中部分字段移动、`mem::discriminant` 类型参数、某些借用与索引、`r#gen` 等）；遇到拒绝时参考 `tests/dialect/README.md#limits`。
10. **以编译器输出为准**：Rattle 是研究预览版，错误消息通常会指出需要证明的目标或被拒绝的规则。
