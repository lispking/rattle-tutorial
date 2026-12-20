# AnTT 快速入门

Rattle 的契约、规格和证明都写在 AnTT 中。你不需要在第一天掌握 AnTT 的全部理论，但要能读懂契约里的命题、看懂构建给出的证明目标，并会写简单的定义和证明项。本章只覆盖与 Rattle 日常开发最相关的部分；完整教程在仓库的 `antt/docs/primer.md`。

## AnTT 是一种证明检查器

AnTT 是一个依赖类型论实现：类型可以依赖值，证明本身就是项（term）。它与 Agda 的语法相近，核心是笛卡尔立方类型论（Cartesian cubical type theory）。

几个重要事实：

- **没有 `sorry` / `admit`**：未完成的地方写 `?`，配合允许空洞的检查模式；
- **没有 `postulate`**：未证明的假设要写 `axiom`，并且必须在项目配置中显式允许；
- **没有证明脚本**：`rw`、`simp`、`search`、`grw`、`cc`、`omega`、`grind`、`grind_qf` 等都是**项**，可以直接写在证明里；
- **没有 `Prop` / `Set`**：宇宙写作 `Type 0`、`Type ℓ`；命题就是类型；
- **相等是路径类型** `x ≡ y`，`refl`、`sym`、`ap`、函数外延性都是库中的普通定义；
- **模式匹配通过子句或 `elim` 进行**，递归默认是结构递归。

## 常用命令

在 AnTT 项目里：

```sh
antt check --allow-holes FILE   # 开发时：检查一个文件，打印目标与错误
antt check src                  # 完成时：目录内无空洞、无错误才退出 0
antt info FILE:LINE:COL         # 查看某位置的类型或空洞目标
antt type FILE NAME             # 查看定义类型
antt nf FILE NAME               # 查看定义的范式
antt report FILE                # 以 JSON 输出每个声明的检查步数
```

在 Rattle crate 中，对应的是 `bazel run //PACKAGE:NAME.dev`（增量、允许空洞）和正常构建（必须完全通过）。

## 词法：名字、空格与运算符

AnTT 只使用 Unicode 记法：`→`、`λ`、`×`、`≡`、`↦`、`𝕀` 没有 ASCII 拼写。

- 名字是除空格和 `( ) { } ⦃ ⦄ . ; , @ " « »` 之外的一串字符。因此 **`n+n` 是一个名字**，运算符两侧必须有空格：`n + n`、`x ≡ y`、`¬ A`。
- `λ x y. body` 中，点号结束参数列表。
- 名字里的 `◌`（U+25CC）标记运算符的参数位置，例如 `◌≡◌`、`¬◌`。`_` 不标记参数位置：`max_len` 是普通名字，`_+_` 也是普通名字。
- 运算符先通过 `infixl 70 ◌⊓◌` 之类的 fixity 声明变成中缀；用完整名字调用时永远可以前缀书写：`◌⊓◌ a b`。
- 列表字面量 `[ a, b ]` 是 `a ∷ b ∷ []` 的语法糖，因此空格很重要：`[a]` 是一个名字，`[ ]` 才是空列表。
- 注释是 `-- …` 与 `{- … -}`，布局靠缩进。

### 保留字

以下词不能直接作名字：

```text
data record deriving module where use mod pub package open as
unfoldable abbrev axiom unfold unfolding
ruleset mutual infix infixl infixr elim let in do λ
Type 𝕀 𝔽 coe fcoe tcoe hcom com
```

`from` 不是保留字，只在导入开头有特殊含义。需要时应使用转义名，例如 `«in»`。Rattle 契约里遇到这些名字也采用 `«data»` 这样的写法。

### 数字

数字字面量根据所处位置的期望类型解释：可以写十进制、十六进制 `0x1f`、八进制 `0o37`、二进制 `0b11111`、字节 `b'a'`，数位间可以放一个 `_`，如 `1_000`。模式中不能直接写数字字面量，应写 `zero`、`suc n` 等构造子形式。

## 声明、签名与宇宙层级

一个声明由一行签名，后面跟子句或 `name = term` 组成：

```text
const' {ℓ κ} : {A : Type ℓ} {B : Type κ} → A → B → A
const' a b = a

at_levels : ℕ
at_levels = const' {0, 0} zero zero
```

- **层级参数**写在签名中名字之后的 `{ℓ}`；使用时可以推断，或者全部显式写出。
- **宇宙**有 `Type 0`、`Type ℓ`、`Type (ℓ ⊔ κ)`、`Type (ℓ + 1)`，且没有累积性（cumulativity）。
- **绑定形式**：`(x : A) → B`、`(x y : A) → B`、`{x : A} → B`、`A → B`。
- 在类型内部没有 `{x : A}` 这种写法；显式参数要写 `(x : A)`。不过签名中的隐式参数 `{x : A} →` 是允许的。
- **没有类型标注表达式** `(e : T)`；需要时写 `let x : T = e in body`，或者给辅助定义加签名。

## 隐式参数与实例参数

隐式参数用 `{x : A}` 声明，调用时只让 AnTT 在能被强制确定时自动求解，**从不猜测**。需要时按名字补上：`f {x = e}`，或留空让后续内容决定 `{x = _}`。

`primer.md` 的建议很实用：不要预先写一堆层级和隐式参数；先省略，等检查器明确要求 "to decide it, write:" 某个名字时再补。

实例参数是 `⦃o : Ord A⦄`，总有名字，调用时写 `f ⦃o = e⦄`。省略时从作用域中唯一合适的实例里查找；实例用 `instance` 标记定义或 `let instance` 引入。两条不同路径算出同一个实例时，需要把中间实例标成 `abbrev`。

## 元组、Σ 类型与记录

`(x : A) × B x` 是依赖对类型（Σ）。`×` 是**平坦的**：`(a : A) × P a × Q a` 是一个三字段类型，字段依次为 `.0`、`.1`、`.2`，不同于 `(a : A) × (P a × Q a)`。

```text
Third : Type 0
Third = (n : ℕ) × (n ≡ n) × ℕ

third : Third → ℕ
unfolding Third
third t = t.2
```

- 投影写作 `t.0`、`r.f`，点号前必须是变量、定义或括号表达式；投影比函数应用绑定更紧。
- `A ↔ B` 是 `(A → B) × (B → A)` 的记号。
- 记录类型通过 `record { f = a; g = b }` 构造，字段用 `r.f` 访问；修改用 `record r { f = a }`。
- 命名字段用 `record Name ... where` 声明，字段必须有类型签名。

## 数据类型、模式匹配与递归

定义数据类型的参数写在冒号左边，索引写在右边，构造子在 `where` 下：

```text
data Vec (A : Type 0) : ℕ → Type 0 where
  nil : Vec A zero
  cons : {n : ℕ} → A → Vec A n → Vec A (suc n)

head : {A : Type 0} {n : ℕ} → Vec A (suc n) → A
head (cons a v) = a
```

- 函数通过多行子句匹配，每个子句必须有相同数量的显式模式。
- 不可能的情况只有在被匹配值自身的索引排除了它时才能省略；如果由另一个参数的构造子排除，要写出子句并用 `elim i [ ]` 填函数体。
- 允许 catch-all 子句，可以用 `_` 或新名字；但注意拼错的构造子名会被当作变量匹配一切，检查器只会给警告。
- 没有 as-pattern，也没有 dot pattern；需要时用 `let` 或把值绑定到新名字。
- **递归必须是结构递归**：对子句模式的一部分递归调用。其他递归需要额外 fuel 参数，或使用 `std.WellFounded` 的良基递归。
- `elim` 是唯一的匹配表达式：
  - `elim t [ … ]` 按 `t` 的构造子分支；
  - `elim t as (λ x. M x) [ … ]` 给出 motive；
  - `elim s [ p ↦ e | … ]` 是构造子形式；`elim` 也可以按函数意义直接使用。
  - `(n → ih)` 为递归字段命名归纳假设。

## 模块、导入与节

```text
from Prim.Native.Nat use ℕ
from native.Bool use ltb
from std.Bool use cond
use Rattle.core.specs.Text.Utf8 as utf8
```

- `from M use a, b` 导入名字；`use M` 导入模块；`use M as N` 重命名。
- 名字默认私有，`pub` 公开。
- `pub mod File` 需要另有 `File.antt`；只有 `mod _` 可以有缩进体。
- `mod _ (params) where` 把块内声明对参数泛化，是库中常见的节（section）写法；`mod M {ℓ} where` 可以声明一个命名节。
- 路径必须写完整；模块名与名字用 `.` 连接，例如 `Rattle.a.crate.needs`。

## 相等、路径与命题

`x ≡ y` 是路径类型，项是一个从区间 `𝕀` 到类型的函数，端点由 `x`、`y` 固定。

`std.Path` 提供：

| 名称 | 作用 |
|---|---|
| `refl` | `x ≡ x` |
| `sym p` | 反转路径：`y ≡ x` |
| `p ∙ q` | 路径连接 |
| `ap f p` | 应用函数到路径：`f x ≡ f y` |
| `subst P p u` | 沿路径传输 |
| `fun_ext h` | 函数外延性 |
| `path_j` | 路径上的 J 消去子 |

命题是至多有一个元素的类型：`IsProp A` 展开为 `(x y : A) → x ≡ y`。集合是其路径都是命题的类型：`IsSet A` 展开为 `(x y : A) → IsProp (x ≡ y)`。常见命题层级证明由 `hlevel` 等自动化。

逻辑连接词在 `std.Logic`：

- 合取用 `×`；
- 析取用 `⊎`（`inl` / `inr` 引入，`elim` 消去）；
- 真用 `Unit {0}` 及其元素 `tt`；
- 假用 `⊥`，由 `absurd` 消去；
- 否定是 `¬ A`，即 `A → ⊥`。

对数据类型做模式匹配时，若需要区分构造子，可用 `cc` 或 `grind`；库中的库函数按 Inductive 的生成规则计算。

## 策略（tactic）是项，可以直接调用

| 名称 | 用途 |
|---|---|
| `rw e t` | 用等式 `e` 重写目标或假设 |
| `simp e` | 用等式列表反复重写直到不再匹配 |
| `search L` | 反向应用假设与引理列表证明目标 |
| `grw L t` | 用 `≤` 等关系进行重写 |
| `cc L` |  congruence closure，处理等式与构造子区别 |
| `omega L` | 线性算术（主要面向原生 `ℕ`） |
| `grind L` | 综合算术、等式、分类讨论与引理搜索 |
| `grind_qf L` | 仅从当前事实出发的 limited search，适合等式和算术 |
| `hlevel L` | 按类型结构证明 `IsProp` / `IsSet` / `Discrete` |
| `assumption L` | 逐部分用现有假设匹配目标 |
| `first_of (c₁, …, cₙ)` | 依次尝试候选策略 |
| `reify c` | 把表达式反射为项以便计算 |

Rattle 文档中常见的 `grind_qf`、`auto` 都可以这样理解。`auto` 实际上是 Rattle 提供的一个默认 tactic 组合，定义在 `Rattle.core.specs.Lemmas.Auto` 中，可在 `proofs/Lib.antt` 里设置为 `default_tactic`。

### 注意事项

- **`omega` 只理解线性算术**；没有 `linarith`、`ring`、`decide`。非线性问题先试 `grind`，再考虑引理或手写。
- **`omega` 读 `Prim.Native.Nat` 的原生数**，不读 `std.Nat` 的一元数；Rattle 的 `length` 等来自 `native.List`。
- **默认不展开定义**：一个关闭的定义在模块外不可见；`abbrev` 可以展开，`unfoldable` 需要 `unfolding f`。在 Rattle 的规格中大量使用 `abbrev` 正是为了让证明看到定义。
- **步骤上限**：每个声明默认五千万步（`--step-limit N` 可调）。报 `ResourceLimit` 时，先解决被点名的 `?N`，再看被比较的两个类型是否需要在引理中改写，不要把大量计算留给 tactic。
- **λ 或元组需要类型**：作为参数时通常有期望类型；否则会报 `ExpectedFunctionType` / `ExpectedRecord`，可用带类型的 `let` 或 `where` 辅助函数解决。

## 读目标

`antt check --allow-holes` 会打印空洞的上下文和目标。典型目标长这样：

```text
… (context of variables and hypotheses) ⊢ goal
```

其中：

- 竖线 `⊢` 左边是可以使用的事实；
- `(computed: …)` 或 `(unfolded: …)` 表示目标展开/计算后的样子；
- 洞的名字如 `?14` 可以在其他地方引用；
- 用 `?name` 给洞命名，用 `{! e !}` 探测 `e` 是否能填洞并得到更具体的错误；
- `_` 留给由上下文自动确定的参数。

在 Rattle 的证明文件中，`known` 参数就是这些可用的局部事实的集合；`known.xxx` 取出某个子句、分支或循环的已知条件。

## 与 Rattle 的接口

在 Rattle 中：

- **契约**里的花括号内容是一个 AnTT 命题，可以使用参数、`result`、`specs`、`types` 和 prelude。
- **`specs/`** 是用 AnTT 写的普通模块，供契约引用；通常把常用定义标成 `abbrev`。
- **`proofs/`** 是证明文件，证明类型由编译器生成的 `needs` 记录给出。
- **`proofs/Invariants.antt`** 提供循环不变量、度量和 ghost 参数。
- **`ghost { from .. use .. };`** 在 `.rt` 文件中导入契约需要的名字，相当于 AnTT 的 `from ... use ...`。

下一章把契约中常见的记号整理成一份速查，然后你可以开始读真实的规格文件了。
