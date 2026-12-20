# Trait、泛型与借用检查

## Trait 与泛型

### 声明与实现

```rust
pub trait Score {
    ghost value: { Self → ℕ };
    type Item;
    const LIMIT: usize;
    fn score(&self) -> u8 ensures { result ≡ value self.now };
    fn twice(&self) -> u8 where Self: Sized { self.score() + self.score() }
}
```

- Trait 可以有方法、关联类型/GAT、常量、ghost 成员、默认方法、`final` 方法、supertraits；方法与 impl 都可以写契约/标记。
- **默认方法在每个 impl 中都会验证**，除非标 `final`（大规模 Trait 可节省内存）；impl 不覆盖的 `final` 方法不能覆盖；`final` 方法在调用点也没有重写调度。
- Trait 的 ghost 成员由每个 impl 定义（如 `ghost value = { λ it. it.rank };`），Trait 方法契约通过 `T-Trait.member` 或 `value self.now` 引用。
- **impl 规则**：每个 impl 必须满足 Trait 契约；关联常量/类型/ghost 成员必须一致；impl 泛型边界要足够；`impl Trait for Type as Name` 是命名 impl，可用于同一 Trait 的多套实现。
- **派生**：`#[derive(..)]` 生成标准 Trait 实现与目标；`#[derive_where(..)]` 不自动给参数加默认 Drop 等边界；方言中模块类型隐式 Drop；`#[derive(Debug)]` 等受语法限制（不能同时定义冲突字段名、枚举 `repr` 规则等）。
- **泛型证明**：泛型函数一次证明覆盖所有满足边界的类型；每个边界方法的 `total_if`/`panics_only_if` 会被假定（即使从未调用）；若一个边界方法都不调用，可写 `total_if { ⊤ }` 与 `panics_only_if { ⊥ }` 避免调用者负担。
- **`F: Fn(..)`** 调用产生闭包自身 `requires` 目标，除非 `F: Unconditional`；泛型函数指针可用 `where fn(u8): Unconditional` 等边界。
- 关联类型：`Self::Item`、`Trait::Assoc`；GAT（`type Edges<'a>: Iterator`）；一个类型持有每个带关联类型的边界 impl，两个路径到同一 impl 会形成两个类型；避免把 impl 放进类型参数，优先把关联类型作为参数（`struct Map<Place>(Place)`）。
- **关联类型限制**：`where Self: 'a` 在带闭包方法的 Trait 中可能给契约带来困难；`W: 'static` 是常见绕过；Trait 嵌套关联类型边界需重复写；`type It<'a>: Iterator<Item: Display + 'a>` 的生命周期边界有内部限制（见方言 Limits）。
- **对象（`dyn`）**：`dyn Trait` 可带 16 个 Trait（含 `Drop`）；Trait 方法含 `Self` 参数/返回时调用受限；`Box<dyn Trait>`、`&dyn Trait`、`Rc/Arc<dyn Trait>` 的转换、向上转型（upcast）与 `Any` 有具体规则；普通 Rattle 的 `dyn` 在 Trait 缺失 `Debug` 等时不会自动实现；`impl Trait` 返回隐藏实际类型，可能放大类型深度/大小。
- **泛型方法与对象安全**：泛型方法不能用于 `dyn` 调用；带 `where Self: Sized` 的方法可在 `Box<dyn Trait>` 上按值使用；`Self` 出现在参数/结果有专门限制。
- **查找与推断**：实例由唯一 impl/作用域/期望类型决定；关联类型固定结果、泛型调用、运算符重写、`deref` 强制转换等都可能改变实际调用的实现；确定调用时写 `Trait::method(&value)` 或显式类型参数。完整清单见上游 `tests/dialect/README.md#gotchas-in-lookup`。

### 标准 Trait 的法则与证明

| Trait | 要求与证明位置 |
|---|---|
| `PartialEq` / `Eq` | 手写 impl 在 `specs/Impls.antt` 说明其函数，在 `proofs/Impls.antt` 证明自反/对称/传递/等价法则；派生需每个字段满足 |
| `PartialOrd` / `Ord` | 与比较法则对应（反对称、全序、与 `PartialEq` 一致等）；派生调用 `cmp` 的细节见方言章节 |
| `Hash` | 与 `Eq` 一致：相等值哈希相同；哈希碰撞用 `Collide` 显式建模（不能只写 `result ≡ file ⊎ Collision`） |
| `Clone` | `ghost is_clone` 描述逐元素克隆关系；`ExactClone` 可表示精确克隆；可变借用/`_` 字段的限制；`Copy` 类型派生优化 |
| `Copy` | 无析构函数的复制；带 `Owns` 的 `Copy` impl 有以 impl 命名的目标 |
| `Drop` | `ghost dropped` 描述逐元素丢弃；`drop-total_if`/`drop-allows`；有析构体类型不能拆字段、不能 `Copy`；`#[may_dangle]` 规则 |
| `Default` | 默认构造值；`Default` 的 trait 常量/默认方法可按库规则 |
| `Debug` / `Display` | 派生/手写格式化；`Debug` 派生有名称限制；`Display::fmt` 只能写 `String`（或流式 impl），打印可能聚合整个输出 |
| `Error` | `std::error::Error` 及 `source` 链；`dyn Error` downcast 未证明/类型限制 |
| 运算符 Trait | `Add`/`Sub`/`Mul`/`Div`/`Rem`/`Bit*`/`Shl`/`Shr`/`Neg`/`Not`/`Index`/`IndexMut` 通过 `gives` 契约说明结果与检查；自定义 impl 可实现自己的检查 |
| 转换 Trait | `From`/`Into`/`TryFrom`/`TryInto`：部分类型有 `from_gives`/`try_from` 结果；泛型代码需边界 |
| 迭代器 Trait | `Iterator` 可覆盖 `size_hint`/`nth`/`nth_back`/`count`/`last`；后四者要证明与 `next` 一致；没有 `advance_by` |
| 调用 Trait | `Fn`/`FnMut`/`FnOnce`；闭包契约/标记；`Unconditional` 免除 precondition；`async` 闭包限制 |
| `Future` | poll 通过 `&pin mut self`；`finish(pin self)`/默认；`Unpin`/pinning 规则见下 |
| `Send` / `Sync` | 线程安全标记；含 `Owns` 的类型有 `NAME-threads` 目标；手写 `unsafe impl` 需满足边界与定义；引用/裸指针/线程本地变量限制 |
| `Any` / `TypeId` | `T: 'static` 不自动意味着 `Any`；函数指针/闭包/某些 dyn 不是 `Any`；含 impl 字段的类型可能有两个 id |

### 闭包、Future 与 Trait 交互

- 闭包捕获字段级；`move` 捕获全部；闭包 `Send/Sync` 跟随捕获字段及跨 await 持有值；未使用字段可能在闭包构造时延迟捕获/析构。
- future 的 `Send/Sync`：参数和跨 `await` 持有的所有值都要满足；被 `&` 借过且跨 await 的值还需 `Sync`（否则先 `&mut connection`）；函数中曾借用的变量统计到块结束，即使后续未用；返回 `impl Trait` 按真实类型判断，所以改函数体可能破坏调用者。
- 跨 await 借用内部 `unsafe impl` 不能有生命周期：只能对无生命周期类型要求 `T: 'static`，不能有 `F: Fn(&u8)` 等；允许字段 `&'a T` 所隐含的 `T: 'a`。
- `#[total]` async 只逐 poll 结束；`suspends` 为真的 await 轮次不要求 measure 下降；`async fn` 不能递归 await 自身（future 包含自身）、长链 await 增加类型深度；`async fn f` 的 future 路径 `f::future` 与同名模块冲突。
- 重复 poll 就绪 future panic；`Waker` 方法无契约（可能 panic），`Waker` 无 `will_wake` 可靠保证，`Pause` 示例不唤醒。

## 借用检查与生命周期

### 路径敏感的借用

- Rattle 借用检查器按控制流路径追踪贷款（loan），因此一个分支返回借用不会阻塞其他分支；Rust NLL 的思路，但部分规则更宽松；详细边界在 `compiler/borrowck/README.md`。
- 契约描述：`&T` 用 `x.now`，`&mut T` 用 `x.old`/`x.new`，`&pin const T` 用 `x.reference.now`；`&mut [T]` 前后等长。
- 借用/所有权规则速查：
  1. 唯一所有者；移动/借用/部分移动；未使用线性值不能直接离开作用域。
  2. `&T` 多个并发只读；`&mut T` 独占且不能与其他借用/移动共存；生命周期不超过被借用值。
  3. 引用本身 `Drop`；对引用调用 `fn drop(self)` 会被 `Drop::drop` 抢先匹配而拒绝。
  4. 重借用 `&mut` 用于调用；字段级借用可拆；`let value = &mut *boxed;` 可避免 Box 字段借用限制。
  5. 部分移动后只能用剩余字段；移动数组一个元素后其他元素按顺序 drop；移动 Box 字段会把其他字段搬到栈并释放 Box，裸指针可能悬空。
  6. raw pointer/`NonNull` 传入 unsafe fn 或 `transmute_copy` 可能重置借用者的别名假设；跨 unsafe 代码时先复制参数/一次借用。
- 常见限制（两方言共有或方言额外）：
  - `Box` 部分移动、数组模式移动、`mem::discriminant` 非枚举、`format_args!` 保留临时值、某些索引/借用、`Pin::set/get_unchecked` 等。
  - 闭包捕获整体结构/引用字段、`&mut` 捕获需要 `mut`；`&self` 中 `|n| &self.text[..n]` 捕获整个 `*self`，先 `let text = self.text;`。
  - `async` 块借用变量后不能给变量赋值（即使块不再使用），先 drop 块；`r[i] += value` 同时 await/赋值被拒。
  - 跨 await 的变量 `Send` 检查：移动到 await 前再填/借用也会影响。
- 生命周期：
  - 省略/显式/`for<'a>` 高阶生命周期；`extern "C" fn` 可带生命周期但不能泛型；函数指针/`dyn Fn` 在生命周期绑定数量上有限制（如 `fn(&u8)` 不能当 `fn(&'static u8)`）。
  - `#[may_dangle]` 放宽析构借用要求；impl 或参数带关联类型时仍可能要求 `T` 存活。
  - GAT 生命周期边界陷阱：`type Edges<'a>: Iterator` + 闭包方法可能使泛型代码拿不到证明；`W: 'static` 常见修复。
  - 生命周期不影响 `Send/Sync` 自动检查？实际规则：跨 await 检查不看生命周期，`unsafe impl` 对 `'static` 的要求受限；`TypeId`/`Any` 需要 `'static`；关联类型/lifetime bound 需显式。
- Pinning 与 `Unpin`：
  - `pin` 字段随容器 pinned；`Unpin` 自动推导的例外：字段的 `Unpin` impl 头部有 `'static`、重复参数、关联生命周期、函数指针、`dyn`、关联类型等；带 `pin` 字段且 `impl Owns` 的类型不能是 `Unpin`；`impl Trait` 返回只有显式声明才 `Unpin`。
  - `&pin mut T` 不能移动值（除 `T: Unpin`）；`Pin::new` 需要 `Unpin`；`Box::pin`/`pin!`/`set` 规则；pinned 数组/切片强转为 `&pin mut [T]` 元素也 pinned；`&pin mut` future 也是 future，`&mut`/`Box` 的 `Unpin` future 也是 future（`dyn` 例外）。
  - `async fn` 的 `pin` 参数按位置接收（实参可能已 pinned），返回线性 future 且只能按名调用；作为函数值使用时其他参数按值传入，返回 `impl Trait` 需 `use<>`。
  - `#[pin]` 字段不能被 `Pin::get_unchecked_mut`/`map_unchecked`/`new_unchecked` 访问；`Option<T>` 匹配出的 `&mut T` 不保证 pinned（只有标 `pin` 的字段保证）；一个 `&mut dyn Fn` 若绑定生命周期可被 `Fn` 覆盖等细节见上游。
- 已知接收/限制：`impl Trait` 返回的递归/泛型深度与大小（嵌套迭代器/闭包约 12/9/6 层）、闭包 `Unpin`、future 大小增长、`Any`/TypeId 限制、方法查找的 `#[derive]` 冲突等。

## 常见错误与修复

| 现象 | 原因 | 修复建议 |
|---|---|---|
| `T` 需要 `Drop` / 线性字段未使用 | 泛型默认线性；模块类型无 Drop | 加 `T: Drop` 边界、派生/实现 `Drop`、消耗值或改 `#[derive_where(Drop)]` |
| 不能移出字段 | 类型有析构函数或 Box/数组部分移动 | `mem::take`/`Option`/`ManuallyDrop`/`destructure`；Box 用 `let value = &mut *boxed` |
| 借用冲突 | `&mut` 独占或闭包捕获过宽 | 缩小生命周期/字段拆分/先复制字段/`split_at_mut`；`let text = self.text;` |
| `Fn` 调用缺少证明 | 闭包有 `requires` | 证明前提取边界或 `F: Unconditional`；显式写闭包契约 |
| future 不 `Send` | 跨 await 持有非 Send/非 Sync 借用 | 缩短跨 await 持有或先 `&mut` 借出；检查字段与 `Ready` 后状态 |
| 证明看不到关联类型保证 | GAT/嵌套关联边界未重复 | 显式重复边界；写 `W: 'static`；用参数替代关联类型 |
| 方法行为与预期不同 | lookup 优先级/强制转换/派生 impl | 用 `Trait::method`/显式类型参数；查看上游 gotchas lookup |
| 泛型调用编译通过运行时 abort | 类型过深/过大/自含或表耗尽 | 增加类型深度/表空间、重构类型、避免递归泛型叠加 |

## 上游依据

- `rattle/docs/REFERENCE.md`（The language：Operators、linearity、threads、pinning、other rules）。
- `rattle/compiler/proving/statements/README.md`（Trait methods、bounds、invariants、facts、levels、clones、derived comparisons）。
- `rattle/compiler/borrowck/README.md`（borrow checker corner cases）。
- `rattle/tests/dialect/README.md`（Comparisons、What has no size、Gotchas in lookup、Limits）。
- `rattle/library/core/README.md` 与 `library/std/README.md`（Trait/type 规则与引理）。
