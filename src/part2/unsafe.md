# Unsafe 与手写证明

在 Rattle 中，`unsafe` 不是「关闭验证」的开关。相反，它标记出借用检查器不足以证明的地方，并要求你在程序逻辑中证明其安全性。**`unsafe` 块和普通代码一起被验证**，因此没有外部代码的已验证程序没有未定义行为。

## 什么时候需要 `unsafe`

一些常见场景：

- 通过原始指针访问内存，例如实现自定义容器；
- 在 `Drop` 实现中配合 `#[may_dangle]` 处理悬垂引用；
- 需要向编译器承诺某些指针或内存布局满足不变式；
- 内联汇编 `asm fn`，其中机器码要对照契约验证。

例如 `Vec::at` 的实现里用 `as_ptr().add(index)` 和 `unsafe` 解引用，但它的契约要求调用者证明 `index < length self.now`，并且 `ensures` 说明返回值正确。

## 手写证明

使用原始指针的代码通常需要在**分离逻辑**中手写证明。这比自动生成的证明工作量更大。参考文档中的 `BY_HAND.md` 介绍了完整流程。对于部分安全代码，目前也可能需要手写证明，例如需要证明终止的 `join`。

手写证明的常用工具与库：

- `std::slot::Slot<T>`：一个没有标志位的存储槽，契约把它视为 `Option T`，让部分填充的缓冲区可以用安全代码表达；
- `stack` 示例（`tests/programs/by_hand/slots`）演示了 `Slot`、不变量和 `AreFullIn`、`contents` 等规格；
- `std::cell::Seen<T>`：不占空间的快照，可以保存一个值曾经的状态，供不变量或模型引用；
- `core` 的 `specs/Unsafe/Slot.antt` 等 AnTT 库提供底层规约与引理。

## 外部函数接口（FFI）

调用 C 或其他外部函数时，它的契约被视为**公理**。这意味着：

- 调用方可以假设该函数的契约成立；
- 但没有任何定理覆盖最终生成的可执行文件；
- 如果程序被外部代码调用（例如作为一个库），通常需要在规则中设置 `proved = False`。

有关 FFI 的规则，见编译器 `compiler/backend/abi/ffi/README.md`。

## 内联汇编

`asm fn` 含有机器码，并且要证明它满足自己的契约。`tests/programs/assembly` 和 `tests/programs/asm_identity` 是入门示例，相关逻辑位于 `logic/assembly/README.md`。

## 不可靠的构建缓存

Rattle 的威胁模型提醒：Bazel 或 AnTT 的缓存不要与不受信任的人或任务共享。一个检查结果不能防御恶意的构建文件或伪造的缓存。

下一部分进入验证与证明的细节：如何写完整的契约、不变量、证明和公理声明。

## Unsafe 的典型场景

### 1. 原始指针与手写容器

```rust
fn main() -> u8
    ensures { result ≡ 7 }
{
    let mut byte: u8 = 0;
    let start = &raw mut byte;
    unsafe {
        let address = addr(start);
        store(with_addr(start, address), 7);
        load(start)
    }
}
```

这段程序来自仓库的 `tests/programs/operations`，演示了用两个指针写并读回一个字节。它的验证目标是 `result ≡ 7`，但证明它需要分离逻辑脚本：

- 追踪 `byte` 占用的存储空间以及所有权；
- 把地址运算与写入/读取对应到内存断言；
- 证明指针有效、对齐、未越界，并最终读回写入的 7。

### 2. 静态不变量与 `Owns`

对于拥有原始内存的自定义类型，例如 `Vec<T>`，需要实现 `Owns`：

```rust
pub struct Vec<T> {
    buffer: NonNull<T>,
    capacity: usize,
    len: usize,
}

unsafe impl<T> Owns for Vec<T> {
    ghost Value = { List T };
    ghost decode = { specs.decode_list T-decode };
    ghost agrees = { true };
    ghost definition = { specs.definition Self-mir T-name };
}
```

- `Value`：契约看到的值（这里是元素列表 `List T`）；
- `decode`：从 MIR 模型（由数字树构成）解码成 `Value`；
- `definition`：说明值拥有哪些内存、借出 `&` 时拥有什么、被 pin 时拥有什么；
- 可选成员包括 `agrees`、`is_elastic`、`facts`、`keeps_invariants`、`reads_ends`、`allows`（ghost 参数）。

`tests/programs/vec/vec` 的实现展示了：

- `new`、`push`、`pop`、`at`、`at_mut` 的契约与证明；
- `Clone` 与 `Drop` 在元素满足条件时的终止/panic 契约；
- `Send` 的不安全 impl；
- 栈上 `Node` 与 `Vec<Node>` 互相调用 `clone` 的跨 crate 终止性证明。

### 3. 内联汇编

`asm fn` 中的机器码按契约验证。相关入口：

- `tests/programs/assembly` 与 `tests/programs/asm_identity`；
- `logic/assembly/README.md`；
- 规则中的 `processor` 字段：`asm fn` 的结果只在指定处理器上有效，验证结论只对该处理器成立。

### 4. FFI 与外部函数

调用外部函数时：

- 被调用函数的契约作为**公理**接受；
- 验证结论会列出这些公理；
- 包含 FFI 的程序没有覆盖最终可执行文件的定理；
- 如果外部代码会调用你的 Rattle 函数，通常需要 `proved = False`；
- C 库契约、涉及 FFI 的函数签名与结果规则见 `compiler/backend/abi/ffi/README.md`。

## 手写证明的断言与脚本

手写证明的入口是 `docs/BY_HAND.md`。它的核心概念如下。

### 分离逻辑断言

| 断言 | 拥有的内容 |
|---|---|
| `room c p` | 地址 `p` 上一个 MIR 类型 `c` 的位置（可以尚未写入值） |
| `points c q p v` | 该位置的份额 `q`，且持有值 `v`；任意份额可读，只有 `whole` 可写 |
| `raw_bytes p n` | `p` 处的 `n` 个字节 |
| `own T m v` | 源类型 `T` 的值 `v` 所拥有的全部内容，其模型为 `m`（解码后） |
| `place T m p` | 地址 `p` 持有这样一个值及其全部所有权 |
| `shared T κ m p` | `&'κ T` 指向 `p` 时所持有的共享借用，可复制 |
| `alive τ` | 一个 token，防止生命周期 `τ.lifetime` 结束 |
| `observed λ π. P` | 关于 `&mut` 最后值 `π` 的事实 |

组合规则：

- `P ∗ Q` 同时分别拥有 `P` 与 `Q`；
- `P ⊢ Q` 把 `P` 换成 `Q`（可以忘掉一部分）；
- `itself : P ⊢ P`；`a ⨾ b` 串联两个蕴含；`mono a b` 在 `∗` 两边分别应用蕴含。

### 证明目标与入口

编译器为函数生成 `goals.f`，声称 `f` 的 MIR 在任何具备其依赖条件的程序里满足契约。如果 `proofs/Lib.antt` 导出了 `f-by_hand`，它会替换自动生成的证明（除非函数有 `prove!`）。

一个手写脚本大致结构：

```antt
mod _ ⦃R : Resources⦄ ⦃S : Setting⦄ where
  pub main-by_hand : goals.main
  main-by_hand G B x uses _ _ =
      implementing src.main [] (goal_contract main-contract none B x)
        (known_by G B.callees goals.main-uses uses) refl refl
        λ _ _ _ _ _. do
          _ ← reserving "byte" "storage" refl
          is_place ← learn [ "byte" ] (room_place _ _)
          storing "byte" refl itself
          addressing refl is_place
          past_copies refl
          assigning refl
          past_copies refl
          assigning refl
          storing "byte" refl (points_room _ _ _)
          past_copies refl
          loading _ _ "byte" refl itself
          releasing "byte" "storage" refl (mono (points_room _ _ _) itself)
          returning refl
          leaving [] refl (Written.plain_result G (Ty.int u8) _ (Value.int u8 (pos 7)) λ _. refl)
```

关键参数：

- `G`：每个证明都得到的全局资源/表；
- `B`：调用者想要什么（例如调用是否必须终止）；
- `x`：泛型参数；
- `uses`：程序具有哪些类型、被调用者以及 `goals.f-uses` 中的事实；
- `implementing` 进入函数体，后面的 `λ` 绑定调用者选择的内容（参数、生命周期 token、线程 token 及其事实）。

### 常用步骤

| 源码 / MIR 步 | 脚本步骤 |
|---|---|
| `let mut x`（地址被取） | `reserving` 得到 `room` 与释放权 |
| 赋值 | `storing` 把 `room` 变成 `points` |
| 取地址 `&raw mut` | `addressing`（需要对齐等已知） |
| 复制/地址运算 | `assigning` |
| `load` / `store` | `loading` / `storing` |
| 离开作用域 | `releasing` |
| 返回 | `returning`，再由 `leaving` 证明后置条件 |
| 运算符 | `computing`（附带安全性证明如 `in_range_if`） |
| `if` | `branching` 或 `deciding` |
| `match` | `taking_each_arm` 或 `switching` |
| 分支汇合 | `joining` + `arriving` |
| 循环 | `looping` + `repeating`，带 `Invariant` |
| 函数调用 | `calling_at` 或 `invoking`，需要 `CanCall` / 契约 |
| 改变持有内容 | `have`、`update`、`obtain` |
| 分配器操作 | `performing`、`receiving`、`on_word` 等 |

脚本中的一个 `Invariant` 记录：

- `Ghost`：不变量的数学状态；
- `locals`：哪些 MIR 局部变量在变化；
- `holds`：不变量断言的分离逻辑公式；
- `size`：每次迭代严格减少的度量（若需要终止性）。

### 阅读手写目标

在脚本里写 `?` 会打印目标，例如：

```text
post = ...
after_call τ t "pre" ...
local 0 ...
about (to_run ...)
```

- 跳过 `uses` 列表，找到 `post`；
- 局部断言起初显示为 `after_call τ t "pre"`，之后是各局部变量的编号、类型与值；
- `about (to_run` 之后是剩余的 MIR；
- 步骤失败时会显示哪些断言不匹配。

## 参数、调用与借用

手写脚本对参数和借用的处理比自动证明更显式：

- `"pre"` 包含 `arguments ∗ clause ∗ star₁ ∗ star₂ ..`，其中：
  - `arguments` 是一个组，含每个参数的 `own` 与结尾的 `emp`；
  - `clause` 包含 `requires` 和调用者允许的事项；
  - 每个 `requires*` 是一个 star；只有 `ensures*` 时为 `emp`；
- 使用 ghost 参数如 `model = (ghost_of a).model`；参数是局部编号，但只有通过 `naming_pointer`、`naming_size` 等步骤才知道其形式；
- **读 `&`**：共享借用的断言为 `shared T κ m p`；
- **写 `&mut`**：重新借出、更新，返回时给出新的借用及旧值归还给 lender；
- **返回借用**：用 `lending` / `returning` 等步骤把借用还给调用者，并证明它指向正确位置；
- **调用函数**：状态的改变是一个 `CanCall`，用 `by_contract` 证明；调用后更新持有的内容；
- **结束**：标量结果用 `leaving` 的 `plain_result` / `starred_result`；其他结果先 `choosing` 模型，再 `with_clause` 或 `with_plain`。

## 原子操作的不变量

契约看不到 `AtomicU32` 内部，因此要保持不变量，需要把原子包装在自定义类型中：

```rust
pub struct Even {
    // 底层 AtomicU32
}

unsafe impl Owns for Even {
    // definition 指定始终成立的不变量
}
```

相关逻辑：

- `AtomicInvariant` 记录 `each`（每个写入值都满足）与 `latest`（只有最新值拥有的额外性质）；
- 对 `store`、`fetch_add`、`compare_exchange` 等操作，手写证明使用 `on_word` 步骤与对应行；
- `Relaxed` 的编号为 0，`SeqCst` 为 4；
- 重复/较新方法可能没有对应证明行，需要显式检查 `core/README.md`。

示例：`tests/programs/by_hand/atomic` 保持「只含偶数」的不变量。

## 手写证明的工具与引理

| 需要 | 查看 |
|---|---|
| 每条语句的步骤 | `RattleSep.Statements` |
| 脚本与蕴含 | `RattleSpecs.Proofs.SepScript` / `SepAssertion` |
| `implementing`、`leaving` | `RattleContracts.Steps` |
| `learn`、`obtain`、`choosing`、`give`、`for_each` | `RattleSep.Obtaining` 等 |
| 位置拆分（字节/字段/元素） | `RattleSep.Places` |
| 标量/结构/引用所有权 | `RattleTypes.Builtin` |
| 切片的借用拆分 | `RattleTypes.Slice.References` |
| 原子步骤与线程引理 | `RattleContracts.AtomicSteps`、`Rattle.core.specs.Lemmas.Threads` |
| 参数、调用与结果 | `Rattle.core.specs.Lemmas.Steps` / `Written` |
| 原始内存、切片、分配器 | `Rattle.core.specs.Lemmas.Unsafe` |

建议：

- 从示例的 `use` 行开始，复制最小脚本骨架；
- 一步步添加步骤，每次失败都按目标调整断言名与参数；
- 把 `?` 放在脚本末尾快速查看剩余目标；
- 用 `.dev --only PREFIX` 迭代，最后做完整验证；
- 阅读 `tests/programs/vec/vec/proofs` 学习借用、分支和循环；阅读 `library/bump` 学习静态变量与 `Owns`。

## 当前手写证明的不足

- 没有单一模块导出所有步骤，需要从示例复制 `use` 行；
- 没有步骤能同时借出两段并保留剩余部分（先拆分，再从各半借出）；
- 某些安全代码仍无法自动证明，例如需要终止性的 `join`；
- 递归类型、带模型/不变量的派生 `Drop`、某些 `unsafe` 与 `Cell` 组合需要额外手写证明；
- 涉及 `MaybeUninit`、`ManuallyDrop::take` 等部分库模块没有契约或证明，会阻止程序获得完整 verdict。

## 何时不要用 `unsafe`

如果安全代码能表达同样的逻辑，优先用安全代码：

- 用 `Vec`、`Box`、`Option`、`Slot` 代替裸指针；
- 用 `split_at_mut`、`get_mut`、借用拆分代替多个可变别名；
- 用 `try_from`、检查后的索引代替裸转换；
- 用 `Cell`/`RefCell`？注意它们的契约限制：契约看不到 `Cell`/`RefCell`/`OnceCell` 内部，且只有宽松比较；`KeyedCell`、`KeyedOnce` 提供受控替代。

如果必须 `unsafe`，请准备好：

1. 明确写出从 `unsafe` 获得什么保证，缺少了哪些不变量；
2. 为每个 `unsafe` 函数/类型写契约与文档；
3. 尽量把 `unsafe` 隔离在小的模块内，外部用安全 API 包装；
4. 提供手写证明或说明为什么暂时无法证明；
5. 在 `proofs/` 中保留引理与证明脚本。
