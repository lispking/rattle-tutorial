# 实战一：词频统计

`tests/first_programs/word_frequency` 是入门最合适完整阅读的程序。它只用 Rust 方言，没有任何契约和手写证明，但能展示 Rattle 的工作方式以及方言验证的边界。

## 程序目标

给定一段英文文本：

1. 按空白切分为单词；
2. 去掉非字母字符并转小写；
3. 统计单词出现次数，按次数降序、相同次数按字典序排序；
4. 输出单词数、句子数、平均词长、最长单词、前五高频词以及只出现一次的单词。

核心的规范化与计数代码：

```rust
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
```

完整源码位于 `tests/first_programs/word_frequency/src/main.rt`，第一行开启方言：

```rust
#![dialect(Rust)]
```

## 运行

在仓库的 `rattle/` 目录中运行：

```sh
bazel run //tests/first_programs/word_frequency
```

输出应与 `expected.txt` 一致：

```text
Words: 31
Sentences: 4
Average word length: 3.94
Longest word: lighthouse

Most common words:
1. the      #######
2. was      ####
3. and      ##
4. fell     ##
5. on       ##

Used only once: anyone, awake, keeper, lighthouse, long, longer, night, only, roof, still
```

## 验证给了我们什么

这个程序在方言中被证明为内存安全，且不需要写任何证明。这意味着：

- `counts.iter_mut().find(..)`、`entry.count += 1`、`letters as f64` 等操作不会产生未定义行为；
- 如果某个操作失败（例如整数溢出、越界或除零），方言会把它改写成带检查的版本，失败时 panic 并中止进程，而不是产生错误的内存状态；
- 借用检查和内存模型由编译器统一处理。

但它**没有**证明：

- 程序不会 panic（例如空输入时 `words.len()` 作为浮点除数虽不 panic，但除以零会产生 NaN/无穷；排序、`count += 1` 的溢出在方言里会中止）；
- 程序会终止；
- 输出的词频统计符合数学定义。

要从「安全」提升到「功能正确」，可以把文本处理逻辑提取成普通 Rattle 函数，为它写 `requires` / `ensures`，再证明这些契约。例如对 `count_words`，可以定义一个列表规格 `specs.total_words` 与 `specs.count_of`，然后说明返回的表按单词汇总了输入中的全部出现次数。`main` 因为要打印输出，需要标记为 `#[unconfined]`，功能契约则应放在它调用、不进行 IO 的 `total` 函数上。

## 可以从中学习的 Rust 方言特性

| 代码 | 方言中的含义 |
|---|---|
| `.chars().filter(..).collect::<String>()` | 字符迭代器与集合构造，使用标准库 |
| `entry.count += 1` | 加法被改写为检查版本，不会悄悄溢出 |
| `letters as f64` | 整数到浮点的转换 |
| `counts.sort_by(..)` | 使用宽松比较 trait，只保证安全 |
| `println!("..."` | 方言 crate 默认为 unconfined，可直接 IO |
| `#[derive(Debug)]` | 方言中默认隐式 `Drop`，无需显式派生 |

## 小结

词频统计展示了 Rattle 的低门槛入口：普通 Rust 风格代码无需契约即可获得内存安全证明。下一步可以思考：如果要证明「这个排序确实按次数降序」或「这个统计没有漏掉单词」，需要哪些数学模型、`specs` 定义和证明目标？这正是下一章以及后续练习的方向。
