# 更多示例与代码地图

本章列出的所有目录都在上游仓库 <https://github.com/anthropics/rattle> 的 `rattle/` 子目录下（先克隆仓库，再进入 `rattle/`）。获取与构建说明见[搭建环境](../part1/setup.md#获取-rattle-源码)。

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

## `tests/first_programs` 全量地图

这个目录有 26 个 Rust 方言程序，每个都是普通程序加上第一行 `#![dialect(Rust)]`。下面按主题列出全部名字（具体实现请直接读各自的 `src/main.rt`）：

| 主题 | 示例 | 适合练习 |
|---|---|---|
| 文本与记录 | `word_frequency`、`settings_parser`、`grades`、`grocery_receipt`、`weekly_timesheet` | 字符串/迭代器、解析、表格与格式化 |
| 计算与算法 | `rpn`、`fraction_arithmetic`、`prime_explorer`、`matrix_product`、`sequences` | 枚举、`Vec`/二维数组、算术检查 |
| 数据结构 | `search_tree`、`generic_search_tree`、`library_loans`、`shapes`、`shape_report`、`meter_ring_buffer` | 递归、泛型、Trait、借用与循环缓冲 |
| 游戏与模拟 | `game_of_life`、`life`、`tic_tac_toe`、`maze`、`maze_solver`、`lunar_lander`、`bowling_night`、`dungeon_crawl` | 网格状态、搜索、输入循环、状态机 |
| 金融/应用 | `bank`、`todo` | 错误处理、借用、应用结构 |

注意：**六个程序会以 panic 结束**——`bowling_night`、`dungeon_crawl`、`grocery_receipt`、`matrix_product`、`meter_ring_buffer`、`weekly_timesheet`。这不是验证失败：方言保证 panic 是安全的，但不保证不发生。读它们时可以观察：

- 哪一行触发了 panic（溢出、下标、`unwrap`、`expect` 等）；
- 若改为普通 Rattle，需要哪些前提或契约才能证明不会 panic；
- 它是逻辑错误（程序本意）还是未处理的输入边界。

运行方式统一为：

```sh
bazel run //tests/first_programs/<名字>
```

## `tests/programs` 进阶索引（补全）

`tests/programs/README.md` 为每个程序记录了：展示什么、退出码、以及「哪些变体应当证明失败」。除前面表格外，还值得关注：

| 程序/目录 | 主题 |
|---|---|
| `allowing`、`triples` | `limited_to`、`spec` 限制与效果上限 |
| `assembling`、`assembly`、`asm_identity` | 内联汇编与 `processor` |
| `assuming`、`asserting`、`bare` | `requires` 假设、断言、裸代码边界 |
| `blocks` | 带契约的 `async` 块 |
| `cells`、`local`、`thread_local_variants.sh` | `Cell`/线程本地与不变量 |
| `chosen`、`destructors`、`ended`、`endless` | 选择/析构/终止性与无限循环的区分 |
| `cp`、`replace`、`save` | 文件操作、原子替换、持久化 |
| `families`、`feeding`、`lending` | GAT、泛型关联类型、借用与 `dyn` |
| `forks`、`promise_variants.sh`、`queue` | 线程/锁/Condvar 承诺与队列 |
| `head`、`hello`、`inputs`、`linux` | 程序参数/环境、基础入口与 Linux 系统调用 |
| `importing`、`reopen`、`showing`、`noting` | 导入、模块/证明组织与输出 |
| `library_variants.sh`、`text_variants.sh` | 变体脚本：验证错误代码会被拒绝 |
| `macros` | 宏生成的契约与证明 |
| `migrating` | 迁移/方言与普通 Rattle 混合 |
| `operations` | 原始指针读写的分离逻辑证明 |
| `orders` | 命名 impl 与排序策略 |
| `owner` | 自定义指针类型与 `dyn` 形式 |
| `printers`、`reports` | 格式化/输出与错误链 |
| `reports`、`set`、`shapes` | 集合、形状与报告生成 |
| `steps`、`text` | 步进/迭代器与 UTF-8 文本契约 |
| `by_hand/held`、`by_hand/atomic`、`by_hand/scan` | 自定义 `Owns`、原子不变量、循环脚本 |
| `keyed`（含 `channel`、`bank` 等） | ghost 代数状态与通道/银行语义 |

读 `tests/programs/README.md` 时特别留意「Must not prove」列：这些反例说明为什么某个前提是必要的（例如去掉非零假设后 `sqrt` 应失败）。试着修改一个示例删除前提，观察构建如何拒绝，是理解契约的好方法。

## 大型已验证项目：`examples/`

| 项目 | 内容与阅读入口 |
|---|---|
| `exprc` | 从小表达式语言到 x86 可执行文件的已验证编译器。规约是解释器，定理：Linux 加载并运行生成的字节时，打印内容等于解释器返回值。见 `examples/exprc/README.md` |
| `zlib` | 已验证的 zlib 解压：三个实现满足同一份约 500 行规约，含内联 AVX-512 汇编的证明；初步基准约比 libdeflate 快 1.5 倍。见 `examples/zlib/README.md` |
| `ray_tracer` | 从实数物理规律证明到浮点、SIMD 与线程的光线追踪器；规约证明收敛到渲染方程。见 `examples/ray_tracer/README.md` |
| `chunks` | 分块并行处理与 `join` 验证，常与线程证明一起阅读 |
| `rounding` | 舍入相关示例 |

阅读大型项目时，不必从第一行读到最后：

1. 先读 `README.md` 的「高层定理」与目录结构；
2. 找到规格（`specs/` 或 `README` 引用的定理）与证明入口；
3. 选一个小的样例或测试，追踪从输入到输出的契约链；
4. 再按兴趣深入后端/汇编/性能相关部分。

## `tests/dialect` 与方言示例

`tests/dialect/README.md` 列出了大量方言行为与测试：

| 目录/示例 | 内容 |
|---|---|
| `varint`、`threads`、`generic_threads`、`shared_statics`、`locals` | 无契约安全证 + 线程/原子/静态/线程本地 |
| `rs_files` | 两种文件混合的已验证程序 |
| `conditions` | `cfg` 各位置与常见库属性 |
| `polls`、`executor` | 轮询任意 future、已就绪再 poll 的拒绝、带取消的 boxed future executor |
| `rules` | 类型转换、NaN、循环、运算符 Trait、drop 与常量 |
| `panics` | 会安全中止的操作（Rattle 中本应是 UB） |
| `mixed`、`macros`、`sizes` | 方言互相调用、宏、`?Sized`/`str`/`[T]` 形式 |
| `early`、`earliest` | impl 法则与手写 `Eq`/`Ord` 规格 |

## 如何选择下一个示例

- **想练契约**：`tests/programs/separate/a` → `text` → `vec` → `cat`；
- **想练并发**：`counter` → `mutex` → `dekker` → `levels` → `keyed`；
- **想练浮点**：`quadratic` → `quadratic/solve` → `examples/rounding`；
- **想练异步**：`blocks` → `cancel` → `tests/dialect/executor`；
- **想练手写证明**：`operations` → `by_hand/held` → `by_hand/atomic` → `by_hand/slots` → `vec/vec/proofs`；
- **想练 IO/文件**：`cat` → `cat/vectored` → `cp` → `replace` → `save`；
- **想练工程规则**：`tests/outside`（独立 Bazel 模块）、`tests/programs/macros`、`tests/runner` 的测试示例。

## 小结

记住仓库对阅读契约的建议：**要知道一个 crate 承诺了什么，只需读它的契约、`specs/` 以及它们导入的内容；`proofs/` 由 AnTT 检查即可。** 当需要理解某个证明为什么失败或如何组合引理时，再按主题查阅 `proofs/` 与 `tests/programs/README.md` 的反例说明。
