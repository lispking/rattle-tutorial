# 浮点验证：quadratic

`tests/programs/quadratic` 展示如何验证 IEEE 754 浮点程序：证明普通 `f64` 运算不会产生 NaN、证明浮点公式的数学值、以及在允许 NaN 时给出确定的行为。它是理解「浮点 ≠ 实数」与 `MaybeNan` 用法的关键例子。

<figure class="diagram">
  <img src="../images/float-obligations.svg" alt="动画对比：普通 f64 运算链每一步都要证明结果非 NaN，需要范围与非零前提；MaybeNan 允许 NaN，没有非 NaN 义务，结果对应规范化数学值">
  <figcaption>图（动画）：普通 <code>f64</code> 与 <code>MaybeNan&lt;f64&gt;</code> 的义务差异。上排每个运算都挂着「≠ NaN」目标，需要范围/非零前提；下排可用规范化数学值直接描述结果。</figcaption>
</figure>

## 程序

`tests/programs/quadratic/roots/src/lib.rt`：

```rust
//! A root of `a x² + b x + c`, first on plain floats and then on `MaybeNan`.

use core::num::MaybeNan;

/// An operation on plain floats must be proved not to give a NaN. The bounds keep every product finite,
/// since subtracting one infinity from another would give one.
#[total]
pub fn root(a: f64, b: f64, c: f64) -> Option<f64>
    requires { specs.IsModerate a × specs.IsModerate b × specs.IsModerate c }
    requires { specs.IsNonzero a }
    ensures value { result ≡ specs.root a b c }
    ensures not_nan { specs.HasNoNan result }
{
    let discriminant = b * b - 4.0 * a * c;
    if discriminant < 0.0 {
        return None;
    }
    Some((discriminant.sqrt() - b) / (2.0 * a))
}

/// This needs no precondition, and is still a function of its arguments.
#[total]
pub fn root_or_nan(a: f64, b: f64, c: f64) -> MaybeNan<f64>
    ensures { result ≡ specs.formula a b c }
{
    let (a, b, c) = (MaybeNan::new(a), MaybeNan::new(b), MaybeNan::new(c));
    let discriminant = b * b - MaybeNan::new(4.0) * a * c;
    (discriminant.sqrt() - b) / (MaybeNan::new(2.0) * a)
}

/// A NaN's sign and payload aren't determined, but its exponent is.
#[total]
pub fn exponent(value: MaybeNan<f64>) -> u64
    ensures { specs.IsNan value → result ≡ 2047 }
{
    (value.to_bits() >> 52) & 2047
}
```

三个函数展示了三个验证层次：

1. **`root`**：在「系数适中且 `a` 非零」的前提下使用普通 `f64`，证明返回值的数学值等于 `specs.root a b c`，并且如果返回 `Some(x)`，则 `x` 不是 NaN。
2. **`root_or_nan`**：使用 `MaybeNan<f64>`，没有前置条件；允许 NaN，但返回值仍等于数学模型 `specs.formula a b c`（模型对 NaN 做规范化）。
3. **`exponent`**：对 `MaybeNan` 使用位移与掩码读指数位，证明若值是 NaN，则指数位全 1（`2047`）。

## 规格：精确到 IEEE 运算

`specs/Lib.antt`：

```text
from RattleIeee.Arithmetic use div, mul, sqrt, sub
from RattleIeee.Compare use eq, le, lt
from RattleIeee.Float use Float, binary64, fin, is_nan, with_sign

abbrev pub zero : Float
zero = fin false 0 (pos 0)

abbrev pub two : Float
two = fin false 1 (pos 1)

abbrev pub four : Float
four = fin false 1 (pos 2)

abbrev pub huge : Float
huge = fin false 1 (pos 500)

abbrev pub IsModerate : Float → Type 0
IsModerate x = le (with_sign false x) huge ≡ true

abbrev pub IsNonzero : Float → Type 0
IsNonzero x = eq x zero ≡ false

abbrev pub IsNan : Float → Type 0
IsNan x = is_nan x ≡ true

abbrev pub HasNoNan : Option Float → Type 0
HasNoNan none = Unit
HasNoNan (some x) = is_nan x ≡ false

mod _ (a b c : Float) where
  abbrev pub discriminant : Float
  discriminant = sub binary64 (mul binary64 b b) (mul binary64 (mul binary64 four a) c)

  abbrev pub numerator : Float
  numerator = sub binary64 (sqrt binary64 discriminant) b

  abbrev pub formula : Float
  formula = div binary64 numerator (mul binary64 two a)

  abbrev pub root : Option Float
  root = cond (lt discriminant zero) none (some formula)
```

要点：

- 规格中的 `mul`、`sub`、`sqrt`、`div` 来自 `RattleIeee.Arithmetic`，是**带舍入的 IEEE binary64 运算**，不是实数运算；
- `Float` 用符号位、尾数、指数建模（`fin sign significand exponent`），`binary64` 指定格式；
- `IsModerate x` 表示 `|x| ≤ 2^500`；这个上界保证相关乘积有限，不会溢出为无穷，也避免 `∞ - ∞` 得到 NaN；
- `HasNoNan none = Unit`（空结果天然没有 NaN），`some x` 则要求 `is_nan x ≡ false`；
- 规格没有用「近似实数解」的模糊说法，而是把程序实际执行的浮点运算链条表达出来。若需要误差界，必须另外在规格中定义。

## `root` 的证明义务

普通 `f64` 的每个运算符都产生「结果不是 NaN」的义务。`root` 需要依次证明：

1. `b * b` 非 NaN（`b` 适中，平方有限）；
2. `4.0 * a * c` 非 NaN（乘法的中间结果也需有限）；
3. 差值 `b*b - 4*a*c` 非 NaN（避免无穷相减）；
4. `sqrt(discriminant)` 非 NaN（分支条件保证 `discriminant ≥ 0`）；
5. `sqrt(...) - b` 与 `(2.0 * a)` 非 NaN；
6. 最终除法非 NaN（`IsNonzero a` 保证分母非零且有限）。

规格中的 `IsModerate` 上界设计让这些中间结果都能保持在有限范围；具体证明在 `proofs/NoNan.antt`。

## `NoNan.antt`：逐层建立非 NaN 事实

这是一个较长的证明文件，主要结构：

- 关系 `record Within (x bound : Float) : Type 0`：记录 `T (le (abs x) (abs bound))` 与 `bound` 有限；
- `finite`：由 `Within x bound` 得 `IsFinite x`；
- `times`：若 `x` 在 `x'` 内、`y` 在 `y'` 内且 `x'*y'` 有限，则 `x*y` 在 `x'*y'` 内；
- `moderate : IsModerate x → Within x huge`；
- `constants : Within two two × Within four four`；
- `at_least_least`：任何非零且能表示为 binary64 的浮点数，其绝对值至少是最小正浮点数（`least = fin false 1 (negsuc 1073)`）；用于证明 `2*a` 非零；
- `record Coefficients`：把 `root` 的两个 `requires` 打包为 `are_moderate` 与 `is_nonzero`；
- 在节 `mod _ {a b c : Float} (given : Coefficients a b c) where` 中依次证明：
  - `square : NotNan (mul binary64 b b)`
  - `four_a : NotNan (mul binary64 four a)`
  - `four_a_c : NotNan (mul binary64 (mul binary64 four a) c)`
  - `difference : NotNan (discriminant a b c)`
  - `two_a : NotNan (mul binary64 two a)`
  - `two_a_is_nonzero : T (fits binary64 a) → NotZero (mul binary64 two a)`
- 在子节 `mod _ (tested : lt (discriminant a b c) zero ≡ false)` 中：
  - `square_root : NotNan (sqrt binary64 (discriminant a b c))`
  - `less_b : NotNan (numerator a b c)`
  - `quotient : T (fits binary64 a) → NotNan (formula a b c)`

其中 `fits binary64 a` 是「`a` 能表示为 binary64」的假设，由 `root` 的调用路径提供。

文件末尾还证明：

```text
pub any_nan_will_do :
    (a b c : Float) → formula (canonicalize a) (canonicalize b) (canonicalize c) ≡ formula a b c
```

它说明在 `MaybeNan` 下，无论输入 NaN 的符号/载荷如何被规范化，公式结果都一致；这是 `root_or_nan` 的确定性证明基础。

## `Root.antt`：把引理装配到 `needs` 字段

`proofs/Root.antt` 为 `root` 和 `root_or_nan` 填写目标记录。`root` 的主要字段：

| 字段 | 对应义务 |
|---|---|
| `not_nan_mul-discriminant`、`...-2`、`...-3` | `b*b`、`4*a*c` 等乘法的非 NaN |
| `not_nan_sub-discriminant` | 差值的非 NaN（`difference`） |
| `returns-then-discriminant-lt0` | 分支 `discriminant < 0` 时返回 `None`，与 `specs.root` 一致 |
| `returns-then-discriminant-lt0-clause-not_nan` | `None` 情况满足 `HasNoNan`（`Unit`） |
| `sqrt-requires` | 在 `else` 分支中 `sqrt` 的结果非 NaN（由 `square_root` 与 `is_false` 得出） |
| `not_nan_sub-result` | `sqrt(...) - b` |
| `not_nan_mul-result` | `2.0 * a` |
| `not_nan_div-result` | 最终除法（需要 `known.ranges.a.0` 即 `fits binary64 a`） |
| `returns` | 返回 `Some formula` 的数值等于 `specs.root` |
| `returns-clause-not_nan` | `Some formula` 满足 `HasNoNan` |

证明里大量使用路径等式：

```text
root_is known = known.sqrt.ensures.value ∙ ap (sqrt binary64) known.discriminant.is
```

即：先把 `sqrt` 方法的 `ensures` 与实际表达式对齐，再用 `ap` 把 `known.discriminant.is`（`discriminant` 计算值与规格值相等）送进 `sqrt`。随后 `subst`、`sym`、`∙` 等把引理从规格值搬运到实际计算值。

`root_or_nan` 的证明则把 `MaybeNan::new` 的三个 ensures、`discriminant` 的等式、`sqrt` 的 ensures 串起来，最后用 `any_nan_will_do` 把输入的 NaN 规范化掉，得到 `result ≡ specs.formula a b c`。

## 三个核心经验

### 1. 浮点规格必须明确是 IEEE 运算

`specs.formula` 由 IEEE 运算组合而成，因此「结果等于规格」是精确的浮点陈述，不需要证明误差界。如果你想要的是「结果接近实数解」，应在规格里明确写出误差上界并证明。

### 2. `MaybeNan` 让 NaN 成为一等公民

- `MaybeNan<f64>` 的算术没有非 NaN 证明义务；
- `MaybeNan::new` 包装普通 `f64`；
- `to_bits` 可以读取位模式（`exponent` 就是例子：`(to_bits() >> 52) & 2047`，证明 NaN 时等于 2047）；
- 契约看到的数学值经过规范化，因此不同 NaN 位模式给出相同结果；
- `num::casts::FloatCast` 的转换无前置条件；比较与 `Default` 等也由库规格给出。

### 3. 用范围前提换取非 NaN 证明

`root` 的两个 `requires` 是设计取舍：

- `IsModerate` 上界保证中间乘积有限；
- `IsNonzero a` 保证最终除数非零。

这让 `NoNan.antt` 只需做有限范围推理，而不处理溢出/无穷的所有情况。如果你希望无前提版本，使用 `MaybeNan`（如 `root_or_nan`），或者像 `quadratic/solve` 那样显式处理边界输入。

## 延伸阅读

- `tests/programs/quadratic/solve`：从字节输入解析系数并求解，包含独立的 `Bytes`、`Events`、`Guarantee`；系数可达 `2^500`；
- `tests/programs/quadratic/proofs`：公共规格与保证；
- `library/core/specs/Numbers/Elementary.antt`：浮点初等函数（`exp`、`ln`、`sin` 等）的契约与精度；
- `library/core/README.md` 的 Numbers 小节：`MaybeNan`、`FloatCast`、`sqrt`、`_nearest` 系列方法规则；
- `library/core/specs/Lemmas/Numbers/Floats.antt`：比较或 `floor` 之后的转换范围引理。
