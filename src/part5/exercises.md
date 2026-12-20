# 练习与参考答案

以下练习按章节顺序排列，建议先自己动手（读源码、写规格、运行构建），再对照提示与参考思路。答案以思路为主，具体语法请以你的编译器与仓库版本为准。

## 练习 1：`min` 的契约与证明

仿照 `max`，为普通 Rattle 写一个 `min` 函数：

```rust
#[total]
pub fn min(x: u8, y: u8) -> u8
    ensures { result ≡ specs.smaller x y }
{ ... }
```

**任务**：补全函数体，在 `specs/Lib.antt` 中定义 `smaller`，并写出类似 `max` 的证明。

**提示**：

- `smaller` 可以用 `cond (ltb x y) x y` 定义（`cond` 与 `ltb` 来自 `specs/Lib.antt` 的导入）；
- 证明使用 `elim known.if-x-y.branch`（或 `known.if-...` 的实际字段名）对分支分别 `grind_qf`；
- 若字段名不同，运行 `.dev` 看构建打印的 `missing goal`。

**参考思路**：

```text
abbrev pub smaller : ℕ → ℕ → ℕ
smaller x y = cond (ltb x y) x y
```

函数体为 `if x < y { x } else { y }`。证明按 `if` 分支：真分支需证明 `x ≡ cond (ltb x y) x y`，假分支需证明 `y ≡ ...`，`grind_qf` 可自动完成。

## 练习 2：为 `Even` 增加 `add_two`

在[不变量与模型](../part3/invariants.md)的 `Even` 类型上添加方法：

```rust
impl Even {
    pub fn add_two(&mut self) -> &mut Self
        ensures { ... }
}
```

**任务**：写出 `ensures`（`self.new ≡ self.old + 2`），证明不变量保持（`n % 2 ≡ 0` 仍成立），并处理 `&mut` 返回的借用契约。

**提示**：

- 方法体 `self.n += 2;` 产生溢出证明义务与不变量目标；
- 不变量 `n % 2 ≡ 0` 与 `self.old` 的模型值关系需要通过 `Model` 的 `ghost Even` 定义连接；
- 返回 `&mut Self` 需要说明 `result.old` / `result.new` 或 `self.new` 的关系（参考 `Vec::at_mut` 的 `writes_back` 子句）。

**参考思路**：

```rust
pub fn add_two(&mut self) -> &mut Self
    ensures { self.new ≡ self.old + 2 }
{
    self.n += 2;
    self
}
```

证明中需要 `self.old % 2 ≡ 0`（来自不变量）推出 `(self.old + 2) % 2 ≡ 0`，并证明 `n += 2` 不溢出（`Even` 的 `n` 是 `u8`，需 `requires { self.old ≤ 253 }` 或证明范围）。实际实现可把 `n` 改为有界类型或在契约中加前提。

## 练习 3：为循环累加写不变量

写一个函数：

```rust
#[total]
fn sum_all(values: &[u8]) -> u16
    ensures { result ≡ specs.sum_list values.now }
```

其中 `specs.sum_list` 递归定义列表和（空为 0，`x ∷ rest` 为 `x + sum_list rest`）。

**任务**：写循环不变量，使 `total += value` 不溢出且结果满足 `ensures`。

**提示**：

- 循环使用 `for &v in values` 或 `while let`；
- 不变量需要两部分：`sum + specs.sum_list remaining ≡ specs.sum_list all` 以及 `sum + remaining 长度 × 255 ≤ 65535`（或更精确的剩余元素和上界）；
- 初始化由 `sum = 0` 建立；保持由 `sum += v` 不溢出与 `remaining` 缩短证明；退出时 `remaining = []` 得 `sum ≡ sum_list all`；
- 如果元素和可能超过 `u16`，在契约中加 `requires` 限制或在类型上使用更大整数。

**参考思路**：不变量记录：

```text
loop-<iter> = λ now.
  (now.sum + specs.sum_list now.<remaining> ≡ specs.sum_list values.now)
  × (now.sum + 255 * length now.<remaining> ≤ 65535)
```

（`length` 与 `remaining` 的具体名字以循环生成字段为准。）证明 `sum += v` 时，用 `v ≤ 255` 与第二个不等式推出不溢出，再用 `sum_list` 的定义更新第一个等式。

## 练习 4：把银行账户改为普通 Rattle 契约

阅读[银行账户](../part5/bank.md)中的 `Bank::transfer`：

**任务**：为普通 Rattle 版本写出规格与契约骨架：

- 定义 `specs.total_cents : Bank → ℕ`（所有账户余额之和）；
- 定义 `Bank` 的模型或不变量（账户编号互异、余额非负等）；
- 写 `transfer` 的 `requires` / `ensures`：
  - 转账成功时总金额不变，来源减少 `cents`，目标增加 `cents`；
  - 目标不存在或余额不足时状态不变并返回对应错误。

**提示**：

- 可用 `List Account` 或有限映射建模银行；`Account` 记录包含 `id`、`cents`；
- `Model` 可把 `Bank` 解释为账户列表；
- 对 `Result` 的 `ensures` 使用 `elim result [ Ok _ ↦ ... | Err e ↦ ... ]`；
- `transfer` 中 `self.account_mut` 的借用与顺序（先检查目标存在再取款）对应契约中的错误分支；
- 普通 Rattle 中需决定 `Account`、`Bank` 的 `Drop` 与线性；函数返回值与借用关系要写 `old`/`new`。

**参考思路**：定义 `specs.total` 为列表余额之和；`ensures`：

```text
elim result [
  Ok _ ↦ (specs.total bank.new ≡ specs.total bank.old)
       × (specs.balance_of from bank.new ≡ specs.balance_of from bank.old - cents)
       × (specs.balance_of to bank.new ≡ specs.balance_of to bank.old + cents)
  | Err e ↦ (bank.new ≡ bank.old)
]
```

并加 `requires { cents ≤ specs.balance_of from bank.old }` 等。证明按 `account_mut` 的返回分支与 `if source.cents < cents` 分支展开；失败路径要证明没有修改发生。

## 练习 5：修改 `cat` 的缓冲区大小

把 `cat` 的缓冲区从 4096 改为 8192。

**任务**：指出需要同步修改哪些规格、契约与不变量。

**参考思路**：

- `specs.Copying` 中的 `length waiting ≤ 4096`；
- `write_all` 的 `requires io` 中的 `length bytes.now ≤ 4096`；
- `proofs/Invariants.antt` 中 `loop-bytes` 的 `length now.bytes.now ≤ 4096` 与 `loop-count` 的 `length now.buffer ≡ 4096`；
- `copy` 中 `let mut buffer = [0; 8192]`；
- 相关证明引理中的常量（如 `length-replicate 4096 0`、`take_shortens` 的界）需相应调整；
- 若改用常量 `const BUFFER: usize = 8192;` 并让规格引用它，可减少同步点（但规格侧常量需在 `specs/` 中定义并保持两边一致）。

## 练习 6：解释 `MaybeNan` 下的 `root_or_nan`

**任务**：不看证明，用自己的话说明为什么 `root_or_nan` 不需要前置条件也能满足 `result ≡ specs.formula a b c`。

**参考思路**：

- `MaybeNan` 的算术没有非 NaN 义务，任何输入都有确定的规范化数学值；
- `specs.formula` 由 IEEE 运算（对 `MaybeNan` 的规范值）组成；
- 关键在于 `any_nan_will_do`：不同的 NaN 位模式规范化后得到相同的公式结果，因此 `ensures` 是输入的确定函数；
- 证明只是把 `MaybeNan::new`、`discriminant`、`sqrt` 等方法的 `ensures` 等式串联，最后用规范化引理消除 NaN 表示差异。

## 练习 7：为 `Vec` 添加 `is_empty`

在 `tests/programs/vec/vec` 中添加：

```rust
#[total]
pub fn is_empty(&self) -> bool
    ensures { result ≡ (length self.now ≡ 0) }
```

**任务**：写函数体与证明；考虑布尔值与命题的对应（`≡` 与 `true`）。

**参考思路**：

- 函数体 `self.len == 0`；
- 证明需要把 `result ≡ (length self.now ≡ 0)` 展开：当 `self.len == 0` 时返回 `true`，否则 `false`；
- `len` 与 `length` 的关系由已有 `len()` 的 `ensures` 给出；
- 证明可以用 `grind_qf` 处理布尔与等式的分支，或 `elim` 对 `self.len == 0` 分类。

## 练习 8：改变 `take_two` 的返回类型

修改 `cancel` 中的 `take_two` 使其返回 `(u8, u8)` 两个票据（而不是和），并相应更新：

- `ensures` 中两个分量与 `next.old` 的关系；
- `canceled` 保证（仍是不取）；
- `is_all_or_nothing` 的检查。

**参考思路**：

- `ensures`：`result.0 ≡ next.old × result.1 ≡ next.old + 1 × next.new ≡ next.old + 2`；
- 取消时 `next.new ≡ next.old`；
- `is_all_or_nothing` 完成分支检查 `sum.0 == 10 && sum.1 == 11 && next == 12`；
- 注意 `take_ticket` 两次返回的旧值分别是 `old` 与 `old+1`，`first + second` 原来等于 `2*old+1`，现在分开返回即可。

## 练习 9：为什么 `counter` 的 `main` 需要 `2 < lock_limit`

**任务**：解释 `on_new_thread` 的 `total_if` 中 `2 < this-call.lock_limit` 的来源，以及为什么 `spawn_detached` 不需要。

**参考思路**：

- `join` 被看作获取锁；被 join 的线程本地变量可能获取层级 0 的 Mutex；
- 线程本身有层级 0（由 `Mutex::with_level` 给出 `some 0`），join 等待的层级计算叠加后要求 `lock_limit` 大于 2；
- `spawn_detached` 不等待线程结束，也不需要等待其线程本地析构，因此无此要求；
- `main` 是 `#[total]`，其 `lock_limit` 需足够大以允许 join；若不满足，则 `main` 无法证明 total（或需要 `#[partial]` 并由外部调用者保证）。

## 练习 10：宏与契约

写一个宏 `checked_inc!`，为给定类型生成一个函数：若输入小于给定上界则加一。

**任务**：写出宏规则与调用示例，列出至少三条宏在契约上的限制。

**参考思路**：

```rust
macro_rules! checked_inc {
    ($name:ident: $ty:ty, $limit:literal; $($more:tt)*) => {
        pub fn $name(x: $ty) -> $ty
            requires { x < $limit }
            ensures { result ≡ x + 1 }
        { x + 1 }
        checked_inc! { $($more)* }
    };
    () => {};
}
checked_inc! { inc_small: u8, 255; }
```

限制示例：不能给 `.rs` 文件写契约；不能接收带契约的项；`$literal` 在 AnTT 中成为自然数/Bool/`specs::` 项；不能写重复的 AnTT 文本；不能给调用者的 impl 加 ghost 成员；不能让调用者命名带子句函数的参数。

## 练习 11：排查 `ResourceLimit`

假设构建报 `ResourceLimit`，错误显示两个大数比较时超步数。写出排查步骤。

**参考思路**：

1. 先处理错误点名的 `?N`/未解决隐式参数；
2. 确认目标是否在比较两个应相等的计算结果；若是，证明它们相等（引理）并用 `rw` 重写，避免让检查器计算两边；
3. 把昂贵右端移到只有变量参数的顶层定义；
4. 拆分长 `let` 链或命名中间事实；
5. 限制 tactic 的引理列表/使用 `omega only`、`grind_qf only`；
6. 使用 `steps n` 调整单个 tactic 预算；
7. 仍不足时再调高 `--step-limit`，但记录原因并寻找更稳定的引理分解。

## 练习 12：读一个证明并复述

从 `tests/programs/cat/proofs/Lib.antt` 或 `counter/proofs/Main.antt` 中选一个证明项，写出：

- 目标类型/字段是什么；
- `known` 中用了哪些事实；
- 调用了哪些引理/步骤；
- 为什么这一步能成立。

**参考思路**（以 `cat` 的 `write-written-always` 为例）：

- 目标：调用 `io::write` 后 `always io { Own Copying io.log }` 保持；
- 用 `own_steps` 说明本程序拥有这次调用，用 `write_copies`（来自 `Events.antt`）说明写入操作对 `Lying`/`Copying` 关系的影响；
- `known.loop-bytes.invariant` 提供循环不变量；`write-written` 的结果提供 `was_written` 分支信息；
- 核心是引理 `write_copies` 把单次写入的字节数/内容与 `bytes_out`/`bytes_in` 的列表关系连接起来。

## 练习 13：选择正确的保证层次

对下列需求，选择 Rust 方言、普通 Rattle 无契约、普通 Rattle 带契约，并说明理由：

1. 快速原型一个文本解析器；
2. 证明一个排序函数返回列表是输入的排列；
3. 实现一个可增长的容器并证明其元素列表正确；
4. 写一个并发计数器并证明无死锁与最终值。

**参考思路**：

1. Rust 方言（快速迭代，内存安全自动获得）；
2. 普通 Rattle + 功能契约 + 规格（排列需要列表/计数规格）；
3. 普通 Rattle + `Owns` + 手写/生成证明（可能还要 `Drop`/`Clone` 条件）；
4. 普通 Rattle + `Leveled` 锁 + ghost 份额 + `#[total] main`（无死锁），加上 `ensures` 与循环不变量（最终值）。

## 练习 14：编写 `Guarantee.antt` 自检

为一个简单 crate 写一个 `Guarantee.antt`，确保 `main` 的标记/子句符合预期。

**提示**：参考 `cat/proofs/Guarantee.antt`：定义一个等式 `its_claim : main-guarantee ≡ λ _. record { always = ...; ensures = ...; may_panic = false; total = none; detaches = true; limit = none; }`，并给出 `refl`（或证明该等式）。当 `main` 的标记或子句被修改时，证明会失败。

> 做练习遇到语法、标准库或工具细节问题时，查阅[语言与实现参考](../part6/index.md)。

## 进一步练习来源

- `tests/programs/README.md` 中每个程序都列出「必须不证明」的变体：尝试理解为什么这些变体无法通过；
- 修改示例后运行 `variants.sh` 的对应逻辑；
- 从 `tests/first_programs` 选一个方言程序，提取一个纯函数并尝试加契约与证明。
