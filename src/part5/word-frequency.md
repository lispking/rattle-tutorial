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

## 逐段精读源码

### 文本输入与数据结构

```rust
const TEXT: &str = "The rain fell on the roof, and the rain fell on the road. \
The road was long, and the night was longer. \
Was anyone still awake? Only the lighthouse keeper was!";

#[derive(Debug)]
struct WordCount {
    word: String,
    count: usize,
}
```

- `TEXT` 是静态字符串；`WordCount` 保存单词与其出现次数；
- 方言中 `#[derive(Debug)]` 不需要手写 `Drop`；在普通 Rattle 中需要 `#[derive(Drop)]`。

### 单词规范化

```rust
fn normalize(word: &str) -> String {
    word.chars()
        .filter(|c| c.is_alphabetic())
        .collect::<String>()
        .to_lowercase()
}
```

- `chars()` 返回 Unicode 标量迭代器；`is_alphabetic()` 过滤非字母字符；
- `collect::<String>()` 重新构造字符串，`to_lowercase()` 做小写转换；
- 这些方法在方言中只需证明内存安全；在普通 Rattle 中，`to_lowercase` 的完整 Unicode 大小写行为**没有契约**（`core/README.md` 明确说明），想要证明其功能性质需要改用有契约的 ASCII 方法或自己定义规格。

### 计数

```rust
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

- 对每个单词线性查找已有条目：找到则 `count += 1`，否则追加新条目；
- 方言保证 `iter_mut().find` 的借用安全；`count += 1` 的溢出会中止（检查版）；
- 普通 Rattle 中：`Vec::new`、`push`、`iter_mut`、`find`、`==` 各有契约；`count += 1` 需要证明不超过 `usize` 上限；`String` 的相等需要 `PartialEq` 法则（方言用宽松版本）。

### 输出统计

```rust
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

细节：

- `TEXT.split_whitespace()` 按空白切分；`map(normalize)` 映射后 `collect` 成 `Vec<String>`；
- `letters as f64 / words.len() as f64`：整数转浮点在方言中无证明义务；除法是浮点除法，空输入时产生 NaN/Inf 而不是 panic。
- `letters as f64` 的精度在大输入下可能丢失，这是普通浮点语义；
- `counts.sort_by` 按次数降序、字典序升序；方言使用宽松排序，普通 Rattle 需要 `Ord` 法则；
- `println!` 使用格式化；方言 crate 默认 unconfined，因此可直接打印。

## 运行与预期输出

在 `rattle/` 目录运行：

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

## 验证给了我们什么、没给什么

**给了**（方言自动获得）：

- 内存安全：迭代、`find`/`iter_mut`、字符串构造、排序等不会产生 use-after-free、数据竞争（无并发）或越界内存访问；
- 失败的操作（整数溢出、数组下标越界、除零等）会通过检查版实现安全地中止，而不是未定义行为。

**没给**：

- 不会 panic：例如添加排序/计数逻辑后若整数溢出会中止；空输入时浮点除零产生 NaN（浮点不 panic）；
- 会终止：程序结构简单，但验证器没有给出终止证明（方言中 `main` 是 unconfined）；
- 功能正确：没有证明输出词频统计符合数学定义；`sort_by` 的宽松比较甚至没有传递性法则；
- Unicode 行为：大小写、字母判断由库实现，功能性质无契约。

## 如果要把词频统计改为普通 Rattle 并加契约

这是一条很好的进阶练习路线：

### 1. 拆出纯逻辑

把 `normalize`、`count_words`、排序键等移入普通 Rattle 模块，`main` 只负责 IO（打印）并保持 unconfined。

### 2. 定义数学规格

在 `specs/Lib.antt` 中定义：

- `specs.word_eq` / `specs.normalized`（或先只做 ASCII 规范化，便于规格化）；
- `specs.occurrences word words`：列表中某单词出现次数；
- `specs.total_counts counts`：所有条目计数之和；
- `specs.is_descending_by_count` 与 `specs.sorted_lex` 排序性质；
- 对 `count_words` 的规约：结果中每个单词的出现次数等于输入中的出现次数，输出条目单词互异，总计数等于输入长度。

### 3. 写契约与不变量

```rust
#[total]
fn count_words(words: &[String]) -> Vec<WordCount>
    ensures { specs.PreservesCounts words.now result.now }
{ ... }
```

- 循环不变量需要说明「已处理的条目加上剩余输入合并后仍保持总计数」；
- `Vec::push` 的契约与容量增长证明；`count += 1` 的不溢出（可加 `requires { words.len() < usize::MAX }` 或使用 `u64`）；
- 排序函数的契约（排列 + 有序性）通常需要引用 `core` 的排序规格与 `specs` 定义；
- `String` 相等与克隆的性质需要 Trait 法则/精确克隆边界。

### 4. 处理边界

- 规范化中的 Unicode 大小写没有契约：若要证明功能，先用 ASCII 规范化或自定义规格描述库的实际行为；
- 打印输出需要 `io` 契约或保持 unconfined（无功能契约）；
- 可把「输出格式」的证明留给字符串构造辅助函数（使用已证明的格式化约束）。

### 5. 测试

为 `normalize`、`count_words`、排序键写 `#[test]`，覆盖空输入、重复词、大小写、标点；测试会被证明，但注意在 `#![total]` 下 `assert!` 需要 `panics_only_if { ⊤ }` 或返回 `u8`。

## 小结

词频统计展示了 Rattle 的低门槛入口：普通 Rust 风格代码无需契约即可获得内存安全证明。下一步可以思考：如果要证明「这个排序确实按次数降序」或「这个统计没有漏掉单词」，需要哪些数学模型、`specs` 定义和证明目标？这正是后续章节与练习的方向。
