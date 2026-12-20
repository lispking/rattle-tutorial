# 运算与证明义务

在普通 Rattle 中，整数溢出、越界下标等不再是运行时检查后再 panic，也不会默默回绕。**每个这样的运算都产生一个证明义务**：程序员必须证明它不会出错。

## 运算对应的义务

| 你写的代码 | 需要证明的内容 |
|---|---|
| `a + b`、`a - b`、`a * b`、`-a` | 运算不会溢出 |
| `a / b`、`a % b` | `b` 不为零，且商不会溢出 |
| `a << n`、`a >> n` | `n` 非负，且小于 `a` 的位宽 |
| `a[i]` | `i` 在下标范围内 |
| `&a[i..j]` | 范围在界内；对于字符串还要落在字符边界上 |
| `n as u8` | 数值能放进目标类型 |
| `f32` / `f64` 的算术 | 结果不是 NaN |

这些都没有运行时检查。如果确实想回绕，可以使用 `wrapping_add` 之类的方法；如果想允许 NaN，可以使用 `std::num::MaybeNan<f64>`。

## 几个细节

### `usize` 的宽度

`usize` 可能是 32 位的，除非 crate 声明了：

```rust
#![targets("x86_64-linux")]
```

这会影响涉及 `usize` 转换和范围的证明目标。每个依赖的 crate 都需要支持同样的目标。

### 浮点与 NaN

只有运算符和 `f64::sqrt` 具有「结果不是 NaN」的义务。这意味着 `mul_add`、`hypot`、迭代器的 `sum`、泛型的 `Add` 等都可能产生 NaN，即使程序在验证范围内。若允许 NaN，使用 `MaybeNan`；浮点字面量在需要 `MaybeNan` 的地方可以省去后缀，例如 `m * 2.0`，但 `2.0 * m` 不一定。

从浮点转整数如果使用 `num::casts::FloatCast` 会饱和；在方言中 `as` 也饱和，而普通 Rattle 的 `as` 会产生证明义务。

### 常量求值

编译期计算的常量（例如常量或数组长度）会被**执行**而不是证明：调用不会验证 `requires` 或使用 `ensures`；求值出错就是编译错误，证明只能看到最终值。要让调用被检查，应把计算放进 `const fn`。某些跨 crate 常量运算需要在 Bazel 规则中设置 `const_eval = True`。

### SIMD 的例外

`Simd<T, N>` 的运算符不需要证明：整数按 lane 回绕、浮点 lane 可以变成 NaN、整数除法在零除数时 panic。它与标量浮点的规则不同。

## 用 `prove!` 复用同一个事实

如果多个目标都需要同一个事实，可以在函数体中用 `prove!` 断言一次：

```rust
let (left, right) = (a / 2, b / 2);
prove! { left + right < 256 };
left + right
```

这会增加一个名为 `prove` 的目标；后续目标可以通过 `known.prove` 使用它。`prove!` 不会在运行时执行，也不属于函数契约，可以把它理解为「写给证明者看的中间引理」。

## 小结

普通 Rattle 用证明义务替代了 Rust 的隐式运行时检查。你的程序不会因为整数溢出而悄悄回绕或突然 panic——除非你在契约里允许，或者使用专门的回绕/NaN 类型。

## 逐项理解证明义务

### 整数运算

```rust
let sum = a + b;      // 需要证明 a + b 不超过目标整数类型的最大值
let diff = a - b;     // 需要证明 b ≤ a（无符号）或结果在范围内（有符号）
let ratio = a / b;    // 需要证明 b != 0 且商可表示
```

这里的「值」是数学整数/自然数，证明义务与目标位宽相关（`u8` 上限 255 等）。常见证明方法：

- 在契约里把前提写清楚：`requires { a < 200 }`，再 `ensures { result ≡ a + b }`；
- 在函数体里用 `prove!` 记录中间不等式：
  ```rust
  prove! { a + b < 256 };
  ```
- 循环累加时把「当前值 + 剩余量不超过上限」作为不变量的一部分（参考 `count_above` 例子的第二个不变量）；
- 使用 `wrapping_add` / `wrapping_sub` / `wrapping_mul` 明确要求回绕；
- 使用 `saturating_*`（若库提供且已证明）明确要求饱和。

### 下标、切片与字符串

- `v[i]` 需要 `i < length v.now`；
- `&v[i..j]` 需要 `i ≤ j ≤ length`（以及下溢：`i`、`j` 为非负自然数），对字符串还要求落在字符边界；
- 需要运行时检查时可以使用 `.get(i)` 等返回 `Option` 的方法，避免证明下标条件。

证明下标安全的常用技巧：

- 把 `i < v.len()` 作为 `while`/`for` 条件的一部分，借用检查器与 tactic 都能看到它；
- 在契约中写 `requires { i < length v.old }`；
- 对循环下标保存不变量 `index ≤ length v.now`，并在访问前显式分支；
- 需要随机访问且下标来自外部时，使用 `get` 并在契约里描述 `Some`/`None` 情况，或先检查范围再 `at`。

### 类型转换

`n as u8` 在普通 Rattle 中需要证明数值适合 `u8`。`usize` 的宽度取决于目标：默认要求对 32 位也成立；若 crate 声明 `#![targets("x86_64-linux")]`，则 `usize` 固定为 64 位。

常见处理：

- 先验证范围：`if n <= u8::MAX as ...`，再转换；
- 使用 `u8::try_from(n)`（返回 `Result`，库中有契约时可直接使用）；
- 需要截断时用显式掩码或其他数学表达写进契约，而不是依赖隐式截断；
- 在 Rust 方言中 `as` 会截断/饱和，不需要证明，但要清楚语义差异。

### 浮点

普通 Rattle 的 `f32` / `f64` 算术和 `f64::sqrt` 需要证明结果不是 NaN。需要允许 NaN 时使用 `MaybeNan<T>`。注意：

- 浮点字面量在需要 `MaybeNan` 的地方可以省略后缀，如 `m * 2.0`，但 `2.0 * m` 不一定直接成立；
- 参数为浮点数时可能本身就是 NaN，默认 tactic 不一定能证明 `a * 2.0`；需要契约说明参数有限/非 NaN；
- 其他运算（`mul_add`、`hypot`、泛型 `Add`、迭代器 `sum`）可能产生 NaN，即使它们不在证明义务范围内；
- 从浮点转整数：普通 `as` 需要证明；`num::casts::FloatCast` 饱和转换；方言中 `as` 饱和；
- 浮点数学函数（`exp`、`ln`、`sin` 等）有各自的契约与精度说明，详见 `core/README.md` 的 Numbers 部分。

### 移位与位运算

- `a << n`、`a >> n` 需要 `n` 在 `[0, bit_width(a))` 范围内；
- 宽度由具体类型决定，`usize` 取决于目标；
- 移位 trait 对数量类型有限制（如 `u8`、`u32`、`usize`、`i32` 或目标同宽类型，最多 64 位）；其他类型可能找不到 impl；
- 整数类型提供契约化的位运算（`count_ones`、`rotate_left` 等）；`isolate_lowest_one` 等少数方法暂无契约。

## 常量与编译期求值

这是一个容易与证明混淆的规则：

- 编译期计算的常量（如 `const N: usize = f(3);` 或数组长度）是**执行**出来的，不是证明出来的：它的调用不检查 `requires`，也不使用 `ensures`；
- 求值出错是编译错误；
- 证明只能看到最终值，且该值必须满足类型的不可变式；
- 要让调用被检查，应放在 `const fn` 里；
- 常量包含元组或来自其他 crate 的类型时，如果它参与调用或布局，需要规则中的 `const_eval = True`，否则可能产生额外的目标或报错。

同样地，类型深度、宏深度、impl 搜索等都有上限，超出时会拒绝 crate；错误信息会指出可调的选项（如 `--max-macro-depth`、`--max-type-depth`、`--max-implied-bounds`）。其中只有 `--max-implied-bounds` 有已知会改变 crate 含义的情况（`for<'a>` 边界可能以另一种形式陈述），此时 AnTT 通常会以「compiler bug」拒绝跨 crate 调用。

## 运算符的契约与 Trait

普通 Rattle 的运算符背后是 Trait（`Add`、`Sub`、`Mul`、`Neg`、`Div`、`Rem`、`Shl`、`Shr` 等）。它们的规约通过成员 `gives` 等给出，因此：

- 你为自己的类型实现运算符时，需要给出 math 语义或对应的 ghost 成员，才能让调用者获得有意义的结果；
- `String`、`Duration` 与数字的实现提供了 `gives`；
- 整数的 `sub`、`div`、`rem` 还报告检查已通过；
- 索引 `Index` / `IndexMut` 有 `index_gives` / `index_mut_gives`，只有 `Simd`、`VecDeque` 和 map 的索引等少数实现提供；
- 泛型代码调用运算符时，结果由边界与实现决定；如果缺失 `gives`，契约只能看到很少的信息。

## 证明这些目标的实用步骤

1. **把事实写进契约**：`requires { b != 0 }`、`requires { a + b < 256 }`、`ensures { result ≤ n }`。
2. **给循环加不变量**：下标范围、计数器上界、量之间的关系。
3. **在需要的地方用 `prove!`**：把多个目标共享的中间事实写成一条陈述，后续目标用 `known.prove` 引用。`prove!` 中可以用 `args.x` 引用参数进入函数时的值。
4. **优先使用 `grind_qf`**：大多数等式、算术和分支事实可由它自动处理；需要线性算术时 tatic 可能内部调用 `omega`。
5. **补充引理**：涉及非线性、乘法、函数定义的归纳时，把关键事实写成 `abbrev` 定义或 `lemmas/` 中的引理。
6. **检查规格定义是否可展开**：`abbrev` 让 tactic 看到定义；`unfoldable` 需要 `unfolding`；未 `pub` 的规格无法在契约中使用。
7. **看目标失败的反例**：`omega` / `grind` 失败时会给出使前提成立而目标不成立的一组原子赋值；据寻找缺失前提或补充引理。

## 常见错误案例

| 代码 | 可能失败的原因 | 修复方向 |
|---|---|---|
| `a - b`（无符号） | 未证明 `b ≤ a` | 加 `requires { b ≤ a }`，或先判断 `if b <= a` |
| `v[i]` | 未证明 `i < length v.now` | 加范围检查或修改契约 |
| `a / b` | 未证明 `b ≠ 0` 与商不溢出 | 加 `requires { b != 0 }` 等 |
| 循环计数 `count += 1` | 未证明不溢出 | 在循环不变量中证明 `count + length remaining ≤ ...` |
| `n as u32` | 未证明 `n` 适合 `u32` | 使用 `try_from` 或先约束范围 |
| `x * 2.0` | 未证明 `x` 非 NaN | 契约声明 `specs.IsModerate x` 等，或改用 `MaybeNan` |
| `const` 调用 `requires` 失败 | 常量是求值不是证明 | 把计算放入 `const fn` 或确保常量值合法 |
