# 证明策略与引理组织

本章系统整理证明技巧：目标如何产生、tactic 如何选择、规格与引理如何分层组织，以及证明变慢或失败时的排查方法。

## 证明目标从哪里来

编译流程可以概括为：

```text
Rattle 源码 + 契约
        │
        ├─► 自动证明（借用检查、内存安全、部分操作安全）
        │
        ├─► 契约变成命题 ──► needs.FN-needs 记录
        │
        └─► proofs/ 与 Invariants.antt 提供字段值与不变量
```

一个函数的 `needs` 记录可能包含：

| 目标类别 | 常见字段名 | 含义 |
|---|---|---|
| 返回后置条件 | `returns`、`returns-<子句名>` | 函数返回时 `ensures` 成立 |
| 调用前置条件 | `<call>-requires` | 调用某函数/方法前证明其 `requires` |
| 调用的 `always io` | `<call>-always` | 调用后 `always io` 保持 |
| 分支返回 | `returns-in-ok-<call>`、`returns-in-err-<call>` | `Ok`/`Err` 或匹配分支的返回条件 |
| 循环初始化 | `loop-<var>-init` | 进入循环时不变量成立 |
| 循环保持 | `loop-<var>-preserved` | 每轮结束时保持不变量 |
| 终止/panic | `-ends`、`-allowed`、`total-ends` | `total_if` / `panics_only_if` 事实 |
| 类型/Trait | `impl-<Trait>-<method>`、`<Trait>-...` | impl、派生、关联项、ghost 成员 |
| 泛型 | `(generics : _)` 参数 | 泛型函数目标多带泛型见证参数 |

字段命名来自子句名或源码结构；不同版本可能调整。**始终以构建打印的完整类型为准**，上表用于识别类别。

## 选择策略的决策树

关闭目标时可按顺序尝试：

1. **直接计算/定义相等**：`refl`（尤其当定义是 `abbrev` 或已 `unfolding`）。
2. **等式、算术、分支条件**：先 `grind_qf`；构造子区别与等式闭包可用 `cc`。
3. **分支/枚举**：手写 `elim` 分情况，或让 `grind_qf` / `grind` 自动分类。
4. **线性算术**：`omega`，可带显式事实 `omega only (fact1, fact2)`；非线性先试 `grind`。
5. **重写**：`rw e t`（等式重写）、`simp e`（等式列表反复化简）、`rw ... at ...`（改写假设，语法以 primer 为准）。
6. **搜索引理**：`search L` 用给定假设与引理反向证明；或写出证明项让错误信息指出缺哪一步。
7. **命题/集合层级**：`IsProp`、`IsSet` 目标用 `hlevel` 加所需引理。
8. **无法自动完成**：提取中间事实为 `prove!` / 辅助定义 / 顶层引理；减少 tactic 搜索空间；检查是否缺少 `unfolding`、`abbrev` 或导出。

## 默认 tactic 与集合

在 `proofs/Lib.antt` 中设置默认 tactic：

```text
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

`auto` 会尝试覆盖未亲自回答的目标。`core/README.md` 还列出若干扩展集合：

| 集合 | 加入的能力 |
|---|---|
| `with_powers` | 2 的幂与 `1 << n` |
| `with_exact_clones` | 泛型代码中要求 `IsEquality` 的精确克隆事实 |
| `with_lists` | 列表/文本的 `==`、排列长度、`fill`、`resize`、`vec![x; n]`、裁剪等 |
| `with_elements` | 在 `with_lists` 基础上增加 `push` 后 `pop`、索引/`get` 即列表 `get_or` |
| `with_iterators` | `collect`、`extend`、`count` 的结果（不含 `take`/`skip`）；闭包计算需补 `maps_by` / `keeps_by` |
| `with_maps` | 默认哈希器下的查找等（含 `with_lists`） |

使用建议：

- 从 `auto` 开始，不要一开始叠加太多集合；
- 按 crate 需求添加，例如使用迭代器收集的代码加 `with_iterators`；
- 在具体证明中局部限制 tactic：`grind_qf only(...)`、`omega only(...)`、`grind only [...]`，避免搜索过量；
- 默认 tactic 集合的导入路径以 `library/core/specs/Lemmas/Auto.antt`、`library/alloc/specs/Lemmas/Collecting.antt`、`library/std/specs/Lemmas/Lookups.antt` 等文件为准。

## 组织规格

目标是：**调用者容易读，tactic 容易算**。

1. **用 `abbrev` 定义契约中要计算的函数**（`larger`、`above`、`sum`、`formula`）；tactic 才能展开。
2. **用记录类型打包条件与状态**（`Coefficients`、`Within`、`Lags`、`Copying`），按字段取用，错误信息也更清晰。
3. **不变式写成命名记录字段**（`loop-done`、`loop-bytes`、`loop-polls`），与证明目标一一对应。
4. **分目录存放**：
   - `specs/`：契约可引用的数学定义；
   - `lemmas/`：对其他 crate 公开的引理（通过 `specs/Lemmas.antt` 等导出）；
   - `proofs/`：证明实现；
   - `proofs/Invariants.antt`：循环不变量、终止度量、ghost 参数。
5. **优先写关系而不是一步算完的函数**：如 `Lags calls waiting`、`Behind`、`IsDone`、`reaches`，允许证明引入中间状态。
6. **写清往返性质与对称性**：如编码/解码往返（`tests/programs/text`）、列表拼接与 `split_at`、`take`/`drop` 的等式，便于复用引理。
7. **谨慎使用复杂定义**：非线性定义或依赖计算的规格容易让 tactic 卡在展开上；必要时提供等价引理。

### 规格与 Rattle 类型的接口

- `Rattle.CRATE.types`：编译器生成类型与常量定义；
- `Rattle.CRATE.specs`：本 crate 规格；
- `Rattle.CRATE.crate.needs` / `given`：生成的目标与 ghost 值；
- 通过 `ghost { from ... use ... };` 在 `.rt` 文件中导入规格名字；
- 规格中的 Rattle 类型路径写作 `Rattle.CRATE.types.TypeName`（以实际生成为准）。

## 组织证明文件

大型 crate 的 `proofs/` 通常按主题拆分：

```text
proofs/
├── Lib.antt          # 入口：导入子模块，导出主要函数的证明
├── Invariants.antt   # 循环不变量、度量与 ghost 参数
├── Events.antt       # IO 事件日志相关引理
├── Guarantee.antt    # 验证最终 verdict 声明与期望一致
├── Main.antt         # 手写证明与特殊构造（线程、异步等）
└── ...
```

拆分的好处：

- 证明单独检查，局部修改只重验相关文件；
- 引理可在同 crate 内共享；
- `Guarantee.antt` 这类自检文件可防止契约/标记被意外删改。

## 路径等式证明

Rattle 证明大量使用路径等式：

| 项 | 作用 |
|---|---|
| `refl` | 定义相等/计算相等 |
| `sym p` | 反转 |
| `p ∙ q` | 传递 |
| `ap f p` | 把等式作用到函数 |
| `subst P p u` | 沿等式在类型族中传输 |
| `rw p t` | 用等式重写目标/假设 |
| `assumption` | 逐部分用现有假设匹配 |
| `first_of (a, b, ...)` | 依次尝试 |

例子（`quadratic`）：

```text
root_is known = known.sqrt.ensures.value ∙ ap (sqrt binary64) known.discriminant.is
```

即先取方法的 `ensures` 等式，再用 `ap` 将 `discriminant` 的相等关系送进 `sqrt`。

实践建议：

- 规格尽量 `abbrev`，减少需要显式重写的定义；
- 把需要的等式保存为 `known` 字段或局部 `let`；
- 在集合上等式通常是命题，`IsSet` 与 `refl` 足够；在路径上注意 `p ∙ refl` 不自动等于 `p`，可能需要库引理；
- 用 `sym` 对齐等式方向；`subst` 适合把引理从规格值搬到计算值。

## 循环、递归与度量

- 为循环写**完整不变量**：目标数学量 + 局部安全条件（索引范围、计数上界、缓冲区长度、所有权关系）。
- 若循环需终止，在 `Invariants.antt` 中写 `loop-<变量>-measure`；循环条件的变化必须让度量严格递减。
- 递归函数终止性可以写 `FN-size`（例如 `Tree-impl-Drop-drop-size`）；AnTT 要求结构递归，Rattle 递归终止性以大小/度量形式给出证明。
- `async` 循环的度量要考虑 `suspends`：`#[total]` 对 `async fn` 表示每次 `poll` 结束，不表示 future 最终完成。
- 不变量需要多字段时用 `record { field : T; ... }`，证明中通过 `.field` 访问。

## 当证明变慢或失败

### `ResourceLimit`（步骤上限）

- 每个声明默认五千万步，可用 `--step-limit N` 调整；
- 先解决错误信息点名的 `?N`（未解决的隐式参数/空洞），它们可能造成无效搜索；
- 检查被比较的两个类型是否需要先用引理改写，避免让检查器展开计算；
- 把昂贵的右端移到只有变量参数的顶层定义，避免子句匹配时重复计算；
- 拆分长 `let` 链 / 命名中间引理；
- 对 tactic 限定引理列表：`grind_qf only (facts...)`、`omega only (...)`、`grind only [...]`；
- 单个 tactic 调用的预算可用 `steps n` 设置（非命令行开关）；
- 使用 `bazel run //PACKAGE:NAME.dev -- --only PREFIX` 小范围迭代。

### 目标无法完成时的排查清单

1. **规格写错或太弱**：先计算规格在小例子的值（`antt nf`）。
2. **缺少前提**：调用的 `requires`、数组边界、除零、溢出条件没有进入契约或不变量。
3. **定义未展开**：`unfoldable`、未 `pub`、路径不一致；改用 `abbrev` 或加 `unfolding`。
4. **泛型边界缺失**：缺少 `total_if` / `panics_only_if` / ghost 成员定义。
5. **循环不变量在某个分支被破坏**：分解 `preserved` 目标看是哪个操作改变状态。
6. **类型宽度/范围**：`usize` 默认对 32 位验证；有符号/无符号混用；字符边界。
7. **默认 tactic 干扰**：临时去掉默认 tactic 或只给必要引理，手动完成后再加回。
8. **名称歧义**：Trait 方法/库方法同名；使用完全限定路径。

### 调试手段

- `?` 打印目标；`{! e !}` 探测表达式并给出更具体错误；
- 函数体内用 `prove! { P }` 暴露关键中间事实（可用 `args.x` 引用入口参数值）；
- 临时去掉 `#[total]` 或把 `ensures` 拆成命名子句，隔离失败点；
- `antt report` 查看每个声明的步数分布与缓存效果；
- 用 `only` 限定 tactic 输入，减少搜索空间。

## 引理与库的组织

- **`lemmas/`**：对其他 crate 公开的引理；由 `specs/Lemmas.antt` 列出模块；
- **`specs/Lemmas/`**：`core` 等库内部引理，按主题分（`Numbers/`、`Unsafe/`、`Traits/`、`Threads/`、`Text/` 等）；
- 自定义引理应尽量一般化（对任意列表/数字成立），再用 `omega`/`grind` 实例化到具体目标；
- 引理尽量只依赖 `specs/`，不依赖实现细节，便于复用与替换实现；
- 引理的名称与文档注释写清它「给出什么等式/关系」，便于搜索。

## 一个反推引理的练习

假设循环累加 `sum += x` 缺少不溢出证明。不要直接调大 step-limit：

1. 打印目标，找到缺失的不等式；
2. 列出相关事实：`x` 的范围、剩余元素个数、当前 `sum`；
3. 把「当前和 + 剩余个数 × 单元素上界 ≤ 上界」写成循环不变量字段；
4. 初始化：用契约前提或 `prove!` 建立；
5. 保持：分解为「本次加法不溢出」与「剩余个数减少」；
6. 用 `omega` / `grind_qf` 关闭算术目标；必要时把关键不等式抽成引理。

`tests/programs/vec`（容量增长、终止性）、`counter`（计数上界、度量）与 `quadratic`（浮点范围）都体现了这一方法。
