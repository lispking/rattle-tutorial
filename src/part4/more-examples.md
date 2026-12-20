# 更多示例与代码地图

Rattle 仓库包含大量示例，覆盖从入门到大型系统的不同层次。本章给出按难度探索的路线。

## 入门示例：`tests/first_programs`

这里共有 26 个普通程序，每个只比普通 Rust 多了第一行 `#![dialect(Rust)]`。它们都在没有契约和手写证明的情况下获得安全的验证结论。

选择几个常见方向：

| 示例 | 主题 |
|---|---|
| `word_frequency` | 字符串处理、迭代器、排序与统计 |
| `bank` | 枚举错误、`Result`、可变借用与转账 |
| `rpn` | 逆波兰表达式：词法分析、`Vec`、`match` |
| `game_of_life` / `life` | 网格状态更新与二维数组 |
| `maze` / `maze_solver` | 迷宫表示与搜索 |
| `search_tree` / `generic_search_tree` | 二叉搜索树、泛型 |
| `library_loans` | 借用与数据结构管理 |
| `shapes` / `shape_report` | Trait 对象式设计与报表 |
| `todo` / `settings_parser` | 小型应用与文本解析 |

运行方式统一为：

```sh
bazel run //tests/first_programs/<名字>
```

请注意：有六个示例会以 panic 结束——`bowling_night`、`dungeon_crawl`、`grocery_receipt`、`matrix_product`、`meter_ring_buffer` 和 `weekly_timesheet`。这不是验证失败：它们被证明内存安全，但程序逻辑本身触发了 panic。这再次说明「安全」不等于「不会 panic」。

## 进阶示例：`tests/programs`

这个目录包含更系统的语言与验证特性示例。`tests/programs/README.md` 用表格列出每个程序证明什么、退出码以及「如果不满足什么条件就不应该被证明」。下面是几个值得优先阅读的：

| 程序 | 展示内容 |
|---|---|
| `vec` | `unsafe` 代码、只编译与证明一次的泛型、返回 `&mut`、跨 crate 终止性 |
| `counter`、`dekker` | 线程启动与 join、原子操作、`Mutex`；证明无死锁 |
| `mutex` | 无层级 `Mutex` 与无契约的线程程序 |
| `cat`、`cat/vectored` | IO 契约：短写、分散读写 |
| `quadratic` | 浮点非 NaN 证明与 `MaybeNan` |
| `cancel` | `async`、跨 `await` 借用、pin 与取消契约 |
| `cp`、`replace` | 文件操作、原子重命名与持久化 |
| `text` | UTF-8 文本、整数显示与解析、字符 push/pop 的往返性质 |
| `boxes` | 手工分配器、`Box<T, A>`、堆与 arena |
| `by_hand` | 文档中手写证明的完整示例 |
| `allowing` / `triples` | `limited_to` 与 `spec` 限制 |

每个程序通常都有变体，这些变体应当**无法**通过证明；`variants.sh` 会检查它们各自因正确的原因失败。

## 大型已验证项目：`examples/`

| 项目 | 内容 |
|---|---|
| `exprc` | 一个小型表达式语言的已验证编译器。规约是一个解释器，定理是：Linux 运行它生成的字节会打印解释器返回的值 |
| `zlib` | 已验证的 zlib 解压实现，三个实现满足同一份约 500 行规约，连内联 AVX-512 汇编也被证明 |
| `ray_tracer` | 从实数物理规律到浮点、SIMD 与线程的已验证光线追踪器 |
| `chunks`、`rounding` | 其他值得研究的已验证组件 |

相关阅读：

- `examples/exprc/README.md`
- `examples/zlib/README.md`
- `examples/ray_tracer/README.md`
- `tests/outside`：如何从自己的 Bazel 模块使用 Rattle

## 如何从示例中学习

建议按以下顺序读一个验证示例：

1. 找到 `main`，看它的契约与退出码——这通常是程序对外的总体声明；
2. 找到被调用的关键函数，阅读 `requires` / `ensures`；
3. 读 `specs/` 中契约使用的定义；
4. 如果对证明流程感兴趣，再看 `proofs/` 中的目标回答与 `Invariants.antt`；
5. 读 `tests/programs/README.md` 中该条目，看它说明了哪些「不应该通过」的反例。

记住仓库对阅读契约的建议：**要知道一个 crate 承诺了什么，只需读它的契约、`specs/` 以及它们导入的内容；`proofs/` 由 AnTT 检查即可。**
