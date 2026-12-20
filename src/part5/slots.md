# 实战五：手写证明与 Slots

有些代码无法靠自动证明完成：原始指针、部分初始化存储、原子操作的不变量、某些安全但复杂的借用结构。Rattle 为这些情况提供**分离逻辑手写证明**。本章以 `Slot`/`Slots` 与手写证明为核心，展示何时需要它、证明长什么样，以及如何组织。

## 为什么需要手写证明

自动证明擅长处理：

- 借用与所有权；
- 结构化数据与泛型边界；
- 算术、下标、分支与循环不变量；
- 由 `Owns` 定义给出的普通容器操作。

但以下情况通常需要手写：

- 直接通过原始指针读写内存（地址运算、对齐、未初始化内存）；
- 无标志位的存储槽（`Slot<T>`）或 `MaybeUninit`；
- 带自定义 `Owns` 的底层类型（如 `Vec`、分配器、`Held`）；
- 需要原子操作不变量/操作顺序（`history_row`）；
- 某些线程 `spawn`/`join` 的 starred 条款（例如 `counter` 的 `on_new_thread`）；
- 需要终止性的复杂调用（例如某些 `join`）。

## 程序示例：用指针写入并读回

`tests/programs/operations`：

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

它的证明是分离逻辑脚本（`tests/programs/operations/proofs/Lib.antt` 节选）：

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

逐行对应源码：

| 源码/MIR | 脚本步骤 | 作用 |
|---|---|---|
| `let mut byte`（取地址） | `reserving "byte" "storage"` | 获得 `room`（存储位置）与释放权 |
| `let mut byte = 0` | `storing "byte"` | 把 `room` 变为持有值 0 的 `points` |
| `&raw mut byte` | `addressing` | 需要对齐等事实，由 `learn` 从 `room` 得到 |
| `addr` / `with_addr` | `assigning` + `past_copies` | 计算地址并复制 |
| `store(..., 7)` | `storing "byte"`（`points_room` 先忘掉旧值） | 写入 7 |
| `load(start)` | `loading` | 从 `"byte"` 读出 7 |
| 作用域结束 | `releasing "byte" "storage"` | 归还位置与释放权 |
| 返回 | `returning` + `leaving` | 证明结果等于 7 |

## 分离逻辑的核心断言

手写证明中每个断言说明你**拥有**什么，`P ∗ Q` 表示分别拥有 `P` 和 `Q`：

| 断言 | 拥有的资源 |
|---|---|
| `room c p` | 地址 `p` 上一个 MIR 类型 `c` 的位置，可以不持有值 |
| `points c q p v` | 该位置的份额 `q` 与值 `v`；任何份额可读，只有 `whole` 可写 |
| `raw_bytes p n` | `p` 处的 `n` 字节 |
| `own T m v` | 源类型 `T` 的值 `v` 所拥有的全部内容，模型 `m` 已解码 |
| `place T m p` | `p` 处持有该值及其全部所有权 |
| `shared T κ m p` | `&'κ T` 指向 `p` 时的共享借用，可复制 |
| `alive τ` | 生命周期 token，保证 `τ.lifetime` 不结束 |
| `observed λ π. P` | 关于 `&mut` 最后值 `π` 的事实 |

变换规则：

- `itself : P ⊢ P`；
- `a ⨾ b`：先 `a` 再 `b` 的蕴含链；
- `mono a b`：在 `∗` 两侧分别应用蕴含；
- `have [ins] [outs] entailment`：从当前持有中取出/放回断言；
- `learn [names] fact`：从事实中提取名字对应的断言；
- `obtain "pre" proof`：拆开存在量词/乘积；
- `choosing`：选择存在见证；
- `updating` / `exchanging`：更新原子最新值不变量。

## `Slot` 与 `Slots`

`std::slot::Slot<T>` 表示「可以容纳一个 `T` 的位置，没有标志位」。在契约中它被看作 `Option<T>`：

- `put(value)`：放入值（槽可为空或满；满时旧值可能泄漏）；
- `get()` / `get_mut()`：要求槽满，返回引用；
- `take()`：要求槽满，取出值并留下空槽；
- `clear()`：要求槽满，清空（丢弃/泄漏其中的值）。

辅助函数：

- `slot::empty_array()`：创建全空的槽数组；
- `slot::values(&slots)`：把已满槽借用为 `&[T]`；
- 规格 `specs.AreFullIn slots start len`：区间内槽都满；
- `specs.contents(slots)`：把槽列表转成元素列表。

### `Stack<T>` 例子

```rust
pub struct Stack<T> {
    slots: [Slot<T>; 8],
    len: usize,
    ghost packed: { len ≤ 8 × specs.AreFullIn slots 0 len },
}

impl<T> Model for Stack<T> {
    ghost Value = { List T };
    ghost Stack = { λ slots len. specs.contents (specs.take len slots) };
}

impl<T> Stack<T> {
    pub fn pop(&mut self) -> T
        requires { 0 < length self.old }
        ensures { self.old ≡ self.new ++ [ result ] }
    {
        self.len -= 1;
        self.slots[self.len].take()
    }
}
```

- **不变量 `packed`**：前 `len` 个槽都是满的，且 `len ≤ 8`；
- **`pop` 的证明**：
  1. `requires` 给出 `len > 0`；
  2. `self.len -= 1` 不溢出（`len > 0`）；
  3. `self.len` 新值在 `0..8`；
  4. `slots[self.len]` 是满的（由 `packed` 得），所以 `take()` 满足其 `requires`；
  5. 取出的元素正是列表最后一个，满足 `ensures`；
- `tests/programs/by_hand/slots` 展示完整证明：需要两个关于列表的引理，以及 `Stack-is_parametric`（因为不变量提到泛型 `T`）；
- `Slot` 不丢弃其中的值，所以派生的 `Drop` 会泄漏剩余元素；手写 `Drop` 可以逐个 `take` 后丢弃，或确保调用者先清空。

### `Slots`（连续槽）

`Slots` 提供对连续存储槽的范围操作，适合实现队列/环形缓冲区等结构；其规格与 `Slot` 类似，在 `core` 的 `specs/Unsafe/Slot.antt` 与 `specs/Lemmas/Unsafe/Holes.antt` 中。使用时同样要：

- 在类型不变量中记录哪些槽已满；
- 在方法契约中写 `old`/`new` 的列表关系；
- 为 `Drop` 决定如何清空剩余元素。

<figure class="diagram">
  <img src="../images/owns-memory.svg" alt="动画图解：类型 T 通过 impl Owns 的 Value、decode 和 definition 的 owned/lent/pinned 字段解释自己拥有什么；手写证明用 room、points、own 断言描述内存资源">
  <figcaption>图（动画）：<code>Owns</code> 与分离逻辑断言。先看 <code>Value</code>/<code>decode</code> 解释契约值，再看 <code>definition</code> 把 <code>owned</code>/<code>lent</code>/<code>pinned</code> 与 <code>room</code>/<code>points</code>/<code>own</code> 资源连接起来。</figcaption>
</figure>

## 自定义 `Owns`：`Held` 例子

当类型拥有的资源不能由字段类型直接表达时，实现 `Owns`：

```rust
pub struct Held(NonNull<u64>);

unsafe impl Owns for Held {
    ghost Value = { ℕ };
    ghost decode = { λ _ model. specs.number_of model };
    ghost definition = { specs.definition Self-mir };
}
```

`definition` 是一个记录，包含三个公式：

```antt
abbrev pub definition {𝓁} : ⦃D : Declarations⦄ (self : Concrete) → Definition {𝓁}
definition self = record {
  owned = λ model value.
      fsome ((p : Pointer) × (holding self p ≡ value))
        λ z. value_at word z.0 model ⋆ allocation word z.0 1;
  lent = λ _ _ _. ffalse;
  pinned = none;
}
```

| 字段 | 含义 |
|---|---|
| `owned model value` | 所有者持有什么。这里是「存在一个指针 `p` 使 `holding self p ≡ value`，且 `p` 处有 `word` 值与 1 块分配」 |
| `lent κ model p` | `&'κ` 借用指向 `p` 时持有什么；必须固定契约能看到的一切。若不通过 `&` 读取可写 `ffalse` |
| `pinned` | 被 pin 时可能持有什么，或 `none`（任何类型都可按普通方式 pin） |

可选成员：

| 成员 | 作用 |
|---|---|
| `ghost agrees = { true };` | `decode` 只把 `T-decode` 应用于模型的某些部分，使递归类型可通过 `Box` 等递归；目标是 `NAME-agrees` |
| `ghost is_elastic = { true };` | 内部借用可在单个分支逃逸 |
| `ghost facts = { λ it. .. };` | 每个值都成立的事实 |
| `ghost keeps_invariants = { true };` | `definition` 指名的类型保持其不变量 |
| `ghost reads_ends = { true };` | `decode` 读取 `π` 本身（hidden parts） |
| `ghost allows: { .. };` | 带类型无值时为该类型的 ghost 参数（如 `File`） |

示例：`tests/programs/by_hand/held` 证明一个拥有裸指针的类型；`library/bump` 展示静态变量与 `Owns`；`tests/programs/vec/vec` 展示复杂容器的 `Owns` 与共享/发送定律。

## 原子不变量

契约看不到 `AtomicU32` 内部。要让证明知道一个原子始终满足某性质，需要包装它：

- 包装类型实现 `Owns`，`definition` 使用 `definition_under` 指定 `AtomicInvariant`；
- `AtomicInvariant` 有两个部分：
  - `each`：每个写入的值都满足；
  - `latest`：只有最新值拥有的额外性质（可为 `none`）；
- 对原子操作使用 `on_word` 步骤与相应行；例如 `fetch_add` 需证明操作保持不变量；
- `Access` 记录操作动作、生命周期、地址、order（0=Relaxed…4=SeqCst）；
- `keeping_each` / `keeping_only_latest` / `keeping_either` / `updating` / `exchanging` 是保持不变量的步骤；
- `tests/programs/by_hand/atomic` 保持「始终为偶数」的不变量，`next` 为 `fetch_add(2, Relaxed)`。

如果所需的原子操作没有现成证明行，或需要更复杂的跨线程历史，请先查阅 `library/core/README.md` 的 Memory and atomics 与 `tests/programs/by_hand` 的示例。

## 手写证明的组织与迭代

1. **函数签名/契约先行**：`requires*` / `ensures*` 写清函数获取/归还的原始内存所有权；`Owns` 描述自定义类型拥有什么。
2. **从示例复制骨架**：手写脚本需要大量 `use` 行；从最接近的示例（`operations`、`by_hand/held`、`by_hand/atomic`、`vec`、`bump`）开始。
3. **逐步添加步骤**：每一步失败时用 `?` 查看目标；阅读 `post` 与 `about (to_run ...)` 中剩余的 MIR。
4. **命名断言**：`"pre"`、`"arguments"`、`"bytes"` 等名字保持清晰；`have`/`obtain` 拆分资源。
5. **循环与分支**：
   - 循环使用 `looping` + `Invariant`（Ghost、locals、holds、size），结尾 `repeating`；
   - 分支使用 `branching` / `deciding` / `taking_each_arm` / `switching`；
   - 汇合使用 `joining` + `arriving`。
6. **调用函数**：使用 `calling_at` 或 `invoking`；构造 `CanCall` 并用 `by_contract` 证明；返回值用 `choosing`、`with_clause`/`with_plain`、`pair_in` 等处理。
7. **参数与结果**：参数是前几个局部变量；用 `naming_pointer`、`naming_size`、`naming_latest_pointer` 等把它们从 `"arguments"` 中取出；标量结果用 `plain_result`/`starred_result`。
8. **迭代命令**：`bazel run //PACKAGE:NAME.dev -- --only PREFIX` 只重验相关函数；最后运行完整构建。

## 何时不该使用 `unsafe`/手写证明

- 能用 `Vec`/`Box`/`Option`/`Slot` 安全表达的，优先用库；
- 能用 `split_at_mut`、`get_mut` 等拆分借用的，优先安全代码；
- 需要原子共享时优先使用带 ghost 份额的包装类型或库原语，而不是裸原子；
- 手写证明成本高、易受实现细节影响；把它隔离在小的底层模块中，对外提供安全 API 与清晰契约；
- 库中未证明的模块（如 `mem/unproved.rt`）会使可达程序无 verdict；避免依赖或先补齐证明。

## 延伸阅读

- `docs/BY_HAND.md`：手写证明完整教程（本章主要来源）；
- `tests/programs/operations`：最小指针读写脚本；
- `tests/programs/by_hand/slots`、`by_hand/held`、`by_hand/atomic`、`by_hand/scan`：Slot、Owns、原子、循环脚本；
- `tests/programs/vec/vec/proofs`：借用、分支、循环与容器证明；
- `library/bump`：静态变量、分配器与 `Owns`；
- `library/core/specs/Lemmas/Unsafe/`、`Steps/`、`SepScript`/`SepAssertion` 等引理库。
