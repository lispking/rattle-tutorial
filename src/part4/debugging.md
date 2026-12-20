# 调试与错误排查

Rattle 的错误可能出现在多个阶段：前端（解析/宏/类型/借用）、证明生成、AnTT 证明检查、后端与链接、运行时中止。本章按阶段整理常见错误、定位工具与排查流程。Rattle 渲染调试信息的能力有限，理解错误来源比逐行断点更重要。

## 错误出现在哪一层

```text
Rattle 源码
  │  解析 / 宏展开 / cfg / 方言脱糖
  ├─► 类型检查、借用检查、证明生成 ──► 证明检查（AnTT）
  │                                      │
  │                                      ├─► 后端代码生成与链接
  │                                      └─► verdict / 可执行文件
  └─► 运行（可能 panic / abort / 栈溢出）
```

| 阶段 | 常见表现 | 定位方式 |
|---|---|---|
| 解析/宏展开 | 语法错误、宏步数/深度超限、cfg 被拒绝 | 检查宏展开（`rattle expand`）、`docs/MACROS.md`、`--max-macro-*` |
| 名称解析/类型检查 | 找不到名字/方法、`CannotInfer`、`ImplicitNotDetermined`、私有/可见性错误 | 读错误中的类型与建议，显式标注类型/完整路径 |
| 借用检查 | 值在线性作用域结束、借用冲突、字段移动被拒绝 | 检查 `Drop`/`Copy`、拆分借用作用域、`mem::take` 等 |
| 方言限制 | `tests/dialect/README.md#limits` 中列出的形式被拒绝 | 用普通 Rattle 或调整写法 |
| 证明目标 | 构建打印 `missing goal`、上下文与目标 | `?` 看目标，按目标补证明项/不变量/引理 |
| 证明检查（AnTT） | `TypeMismatch`、`unsolved ?k`、`ResourceLimit`、tactic 被拒绝 | 读 AnTT 错误类别；用 `antt check --allow-holes`、`antt info/type/nf` |
| 证明生成 | `compiler bug: the proof generated .. doesn't check`、不支持代码 | 检查 `compiler/proving/proof-terms/README.md#what-is-unsupported`，改用更简单函数/手写证明 |
| 后端/链接 | 目标、ABI、FFI、外部函数符号、栈/表空间错误 | 检查 `processor`、`rules.bzl`、`guest`/`targets`、`table_space` |
| 运行时 | panic（`SIGILL`）、栈溢出（`SIGTRAP`）、堆/表耗尽 abort | `--unproved` 与完整构建对比，使用 trace/剖析工具 |
| AnTT 项目/依赖 | 公理未列出、路径/可见性、导入未 `pub` | 检查 `BUILD.bazel` 的 `axioms`/`logic`/`visibility` 与导入行 |

## 标记与常见定位信息

- **`missing goal: <字段>`**：证明不完整；字段名通常对应子句/循环/调用前提。
- **`proof generated .. doesn't check`**：自动证明生成错误，属于编译器已知限制或 bug；记录最小复现并向维护者反馈（但研究预览不接受外部贡献，可先看文档中的不支持列表）。
- **`-ends` / `-allowed` 目标**：`#[total]` 或 `panics_only_if` 的终止/panic 条件未满足。
- **`requires` 失败**：调用点缺少前置条件；检查调用链契约或不变量。
- **循环 `init`/`preserved` 失败**：不变量不足或循环体改变了状态。
- **`ImplicitNotDetermined`**：隐式参数无法求解，按提示显式写 `{x = ...}`。
- **`ExpectedFunctionType` / `ExpectedRecord`**：λ 或元组缺少期望类型；用带类型的 `let` 或 `where` 辅助定义。
- **`MissingCases`**：模式匹配遗漏情况；补分支或用 `elim i [ ]` 写不可能情况。
- **`NotStructural` / `IndexEquationNotSolved`**：递归不是结构递归或索引方程不匹配；调整参数声明顺序/匹配方式或改用 fuel/WellFounded。
- **`ResourceLimit`**：步骤超限；参见下文。
- **`TacticRefused` / "`search` broke off"**：tactic 自身步数超限（不同于声明的 `ResourceLimit`）；减少搜索空间或显式给引理。
- **`TypeMismatch` / `Scope` / `Parse`**：AnTT 类型/作用域/语法错误；`antt check --allow-holes` 给出文件位置，`antt info FILE:LINE:COL` 查看该处期望类型。

## 证明排查流程

1. **先看目标，不猜**：把证明字段写成 `?`，或用 `.dev -- --only PREFIX` 打印目标；读 `known` 中可用事实。
2. **最小化**：把出问题的函数单独成小 crate 或小例子；保留契约与必要规格，删去无关代码。
3. **检查规格定义**：`specs/` 中定义是否 `abbrev`、是否 `pub`、导入是否正确、是否计算符合预期（`antt nf`）。
4. **检查循环不变量**：初始化、保持、退出三件事分别验证；先临时去掉 `#[total]` 排除度量干扰。
5. **限制 tactic**：用 `grind_qf only (...)`, `omega only (...)`, `grind only [...]`, `first_of(...)`；关闭默认 tactic 测试是否是它引入问题。
6. **加 `prove!`**：暴露关键中间不等式/等式。
7. **查找现成引理**：`library/core/specs/Lemmas/`、`library/std/specs/Lemmas/` 与同 crate 的 `proofs/`；参考 `tests/programs/*` 的相似证明。
8. **步骤上限问题**：
   - 先解决未完成的 `?N`、隐式参数；
   - 用引理改写代替让检查器展开大数计算；
   - 把昂贵右端移到只有变量参数的顶层定义；
   - 拆长 `let` 链、命名中间事实；
   - 用 `steps n` 调整单个 tactic 调用预算；
   - 必要时 `--step-limit N` 调高声明步数上限（默认五千万），但先找根因。
9. **手写证明部分**：涉及原始指针/`spawn`/某些原子操作时，改走 `BY_HAND.md` 脚本；从示例复制 `use` 行，按 `?` 逐步推进。

## 常见问题速查

| 现象 | 可能原因 | 处理 |
|---|---|---|
| 线性值在作用域结束时未使用 | 类型无 `Drop` | 消耗它，或 `#[derive(Drop)]` / `impl Drop` |
| `self.new ≡ ...` 无法证明 | 缺少旧值/中间状态 | 用 `Seen<T>` 保存快照，拆辅助函数，`prove!` 中间等式 |
| 下标操作报边界目标 | 缺 `i < len` 前提 | 写进 `requires`、循环条件或不变量 |
| 除数/NaN 报目标 | 缺非零或有限前提 | 加 `requires` 或用 `MaybeNan` |
| `total` 失败但功能正确 | 终止性度量缺失/错误 | 写 `measure` 并证明每轮递减；检查 `lock_limit` |
| IO 调用无法证明 | 缺 `io` 子句/日志不变量 | 加 `requires io`/`always io`，更新循环不变量中的日志关系 |
| 程序没有 verdict | 可达 `unproved` 模块/FFI/未证明方法 | 检查 `core`/`std` README 的未证明清单；考虑 `proved = False` 并隔离 |
| 证明文件报缺少隐藏参数 | 函数用到 `String`/`Vec`/`Future` 等 | 从 `known`/`given` 获取 hidden 参数；参考类似证明 |
| 构建失败但旧二进制存在 | 失败不会删除旧产物 | 以 Bazel 退出码为准 |
| 运行时 abort 但证明通过 | 栈耗尽、堆耗尽、类型深度布局、表耗尽、NaN 等未建模/未排除情况 | 检查文档限制；用 `try_` 分配/调大栈/检查类型深度；阅读 `core`/`std` 未证明清单 |
| 运行结果与证明不符 | 契约写错、使用了公理/未证明依赖、被前端/环境问题影响 | 审计契约、`verdict.axioms`、未证明模块与环境假设 |

## 调试运行时

Rattle 可执行文件的调试信息有限：

- 只有函数名，**没有行号表或栈展开表**；
- 内联函数在剖析/调试器中显示为调用者；
- 在规则中设 `fuel = 0`（或 `rattle build --fuel 0`）可关闭内联，保留函数边界；O3 下 `tools/frames` 可借助 profile 恢复内联函数名；
- 栈溢出静默地以 `SIGTRAP` 终止；堆/表/泛型布局失败可能 abort；panic 以 `SIGILL` 中止且不运行析构（方言 crate 会打印消息，普通 crate 的 `panic!`/`assert!` 一般不打印）；
- 无 `catch_unwind` 可用（panic 即 abort）。

可用工具：

- **tracer**：给可执行文件副本插桩，观察线程、阶段、锁等待、系统调用与分配（见[工具链与工作流](tooling.md)）；副本不受定理覆盖；
- **profile**：`profile` 规则属性与优化；`tools/profile`；
- **stack-depth / frames**：分析调用栈深度与内联函数名；
- **`rattle expand`**：查看宏与方言展开，**`--unproved --incremental/--watch`**：快速编译迭代；
- **AnTT 命令**：`antt info FILE:LINE:COL`、`antt type FILE NAME`、`antt nf FILE NAME`、`antt report FILE`。

## 命令行选项与限额

| 类别 | 选项 | 说明 |
|---|---|---|
| 证明步数 | `--step-limit N`（AnTT） | 每个声明的步数上限，默认五千万 |
| 类型深度 | `--max-type-depth N` / `--//bazel:max_type_depth` | 默认 128 |
| 宏深度/步数 | `--max-macro-depth` / `--max-macro-steps` | 宏展开限制 |
| implied bounds | `--max-implied-bounds` | 已知极少数改变含义的选项 |
| 内联/优化 | `--fuel N` / `fuel` 属性 | `--fuel 0` 关闭内联 |
| 增量/监视 | `--incremental`、`--watch`、`.dev`、`--only PREFIX` | 仅用于开发迭代，不给完整验证 |
| 跳过证明 | `--unproved`、`proved = False`、`unproved` | 无任何保证，测试在沙箱运行 |
| edition | `--edition` / `crate_edition` | `.rs` 文件默认 2024 |
| 展开 | `rattle expand ROOT ...` | 查看宏/方言展开 |
| AnTT | `antt check --allow-holes FILE`、`antt info`、`antt type`、`antt nf`、`antt report` | 直接调试规格/证明 |

## 调试检查清单

- [ ] 记下确切的 Bazel/编译器退出码与错误类别；
- [ ] 区分「证明目标未完成」与「证明不检查/编译器后端错误」；
- [ ] 确认修改的文件被实际构建（缓存、规则、目标名）；
- [ ] 检查是否误用 `--unproved` / `proved = False` / `unproved` 导致没有验证；
- [ ] 检查公理、FFI、未证明模块是否让结论不完整；
- [ ] 查看 `*.verdict.axioms`；
- [ ] 证明迭代用 `.dev -- --only`，最终用完整构建；
- [ ] 运行时问题准备 trace/剖析副本，并记住副本不受定理覆盖；
- [ ] 提交问题报告时附上最小复现、完整错误输出、编译器版本与规则配置。
