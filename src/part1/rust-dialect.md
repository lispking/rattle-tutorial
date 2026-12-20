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
