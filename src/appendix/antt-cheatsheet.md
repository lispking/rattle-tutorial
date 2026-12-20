# AnTT 语法速查

## 命令

```sh
antt check --allow-holes FILE     # 开发：允许空洞，打印目标与错误
antt check src                    # 完成：无空洞/错误时退出 0
antt info FILE:LINE:COL           # 某位置/空洞的类型与目标
antt type FILE NAME               # 定义的类型
antt nf FILE NAME                 # 定义的范式
antt report FILE                  # 每个声明步数的 JSON
```

Rattle crate 中对应 `bazel run //PACKAGE:NAME.dev [-- --only PREFIX]` 与完整构建。

## 词法与名字

- Unicode 记法：`→ λ × ≡ ↦ 𝕀`，无 ASCII 拼写；`λ x y. body` 的点结束参数。
- 名字不能含空格与 `( ) { } ⦃ ⦄ . ; , @ " « »`。**运算符两侧要空格**：`n + n`、`x ≡ y`（`n+n` 是名字）。
- `◌` 标记运算符参数位：`◌≡◌`、`◌+◌`、`¬◌`；`_` 不标记参数位。
- 列表：`[ a, b ]` 为 `a ∷ b ∷ []` 语法糖（`[a]` 是名字，`[ ]` 才是空表）。
- 注释：`-- …`、`{- … -}`；布局按缩进。
- 保留字：`data record deriving module where use mod pub package open as unfoldable abbrev axiom unfold unfolding ruleset mutual infix infixl infixr elim let in do λ Type 𝕀 𝔽 coe fcoe tcoe hcom com`；转义名 `«in»`。
- 数字：十进制、`0x`、`0o`、`0b`、`b'a'`，一个 `_` 可分隔数位；模式中不能直接写数字字面量（用 `zero`/`suc`）。

## 声明与签名

```text
f {ℓ} : (x : A) → {y : B} → C
f x y = ...

unfolding g h      -- 在签名与子句之间，显式展开/计算某些定义
```

- 层级参数写在名字后 `{ℓ}`；宇宙 `Type 0`、`Type ℓ`、`Type (ℓ ⊔ κ)`、`Type (ℓ + 1)`，无累积性；
- 绑定：`(x : A) → B`、`(x y : A) → B`、`{x : A} → B`、`A → B`；
- 无类型标注表达式 `(e : T)`；用 `let x : T = e in body` 或加签名的辅助定义。

## 隐式参数与实例

- 隐式 `{x : A}` 只被强制时求解，不猜测；需要时 `f {x = e}`、`{x = _}`；
- 实例参数 `⦃o : Ord A⦄` 总有名字；调用 `f ⦃o = e⦄`；省略时从作用域中的唯一实例查找；
- 实例用 `instance` 定义或在 `let instance` 引入；两条路径算出同一实例需把中间项标 `abbrev`。

## 元组、Σ 与记录

```text
Third : Type 0
Third = (n : ℕ) × (n ≡ n) × ℕ      -- × 是平坦的：.0 .1 .2

Third' = (n : ℕ) × ((n ≡ n) × ℕ)   -- 嵌套类型；字面量要对应嵌套

pair : Nat × Nat
pair = (zero, zero)

record Point where
  x : ℕ
  y : ℕ

p : Point
p = record { x = zero; y = zero }
```

- 投影 `t.0`、`r.f`，点前必须变量/定义/括号表达式；投影比应用紧；
- `A ↔ B` 是 `(A → B) × (B → A)`；
- 记录构造 `record { f = a; g = b }`；更新 `record r { f = a }`。

## 函数、数据与模式

```text
abbrev pub larger : ℕ → ℕ → ℕ
larger x y = cond (ltb x y) y x

data Vec (A : Type 0) : ℕ → Type 0 where
  nil : Vec A zero
  cons : {n : ℕ} → A → Vec A n → Vec A (suc n)

head : {A : Type 0} {n : ℕ} → Vec A (suc n) → A
head (cons a v) = a

pred : ℕ → ℕ
pred = elim [ zero ↦ zero | suc n ↦ n ]
```

- 参数在冒号左边，索引在右边；构造子在 `where` 下；
- 子句必须同数模式；不可能情况在自身索引排除时省略，否则写 `elim i [ ]`；
- catch-all 可用 `_`/新名；拼错的构造子会当变量（有警告）；
- 无 as-pattern/dot pattern；
- 递归必须结构递归：对模式的一部分递归；其他用 fuel 或 `std.WellFounded`；
- `elim t [ ... ]`、`elim t as (λ x. motive) [ ... ]`、`(n → ih)` 命名归纳假设；
- `mod _ (params) where` / `mod M where` 为节；`use` / `from ... use ...` 导入，`pub` 公开，路径写完整。

## 相等与逻辑（`std.Path` / `std.Logic`）

```text
refl : x ≡ x
sym p : y ≡ x
p ∙ q : x ≡ z
ap f p : f x ≡ f y
subst P p u
fun_ext h
path_j
```

- 命题：`IsProp A ≔ (x y : A) → x ≡ y`；集合：`IsSet A ≔ (x y : A) → IsProp (x ≡ y)`；`hlevel` 证明层级；
- 逻辑：`×` 合取，`⊎` 析取（`inl`/`inr`），`→` 蕴含，`¬ A` 否定，`⊤` 真（`Unit`/`tt`），`⊥` 假（`absurd`），`(x : A) × B x` 存在/Σ；
- 模式匹配构造子区分：`cc`/`grind`；集合中平行路径由 `IsSet` 证明。

## 策略（项）

| 策略 | 用途 |
|---|---|
| `refl` | 定义/计算相等 |
| `rw e t` | 用等式重写 |
| `simp e` | 等式列表反复改写 |
| `search L` | 用假设与引理反向搜索 |
| `grw L t` | 用关系重写（如 `≤`） |
| `cc L` | 同余闭包、构造子区别 |
| `omega L` | 线性算术（原生 `ℕ`） |
| `grind L` | 算术+等式+分支+引理 |
| `grind_qf L` | 轻量搜索（等式/算术/分支） |
| `hlevel L` | 证明 `IsProp`/`IsSet`/`Discrete` |
| `assumption L` | 现有假设逐部分匹配 |
| `first_of (a, b, ...)` | 依次尝试 |
| `steps n` | 调整单次 tactic 步数预算（写在调用末尾） |

- 没有 `sorry`/`postulate`/证明脚本/`Prop`/`Set`/`linarith`/`ring`/`decide`；`sorry` 用 `?`；`postulate` 用 `axiom`（须项目允许）；
- 未完成：`?`、`?name`、`{! e !}` 探针、`_`；
- 定义默认不展开：`abbrev` 可展开；`unfoldable` 或普通定义需 `unfolding f`；
- 步骤上限：默认五千万步（`--step-limit N`）；`ResourceLimit` 先处理 `?N`、用引理替代计算、拆小定义。

## 常见错误类别

| 错误 | 含义 / 处理 |
|---|---|
| `TypeMismatch` | 类型不符；读错误中两类型差异 |
| `unsolved ?k` | 隐式参数/空洞未解决；显式写 `{x = ...}` |
| `CannotInfer` / `ImplicitNotDetermined` | 无法推断；补类型/隐式参数 |
| `Scope` / `Parse` | 名字不在作用域 / 语法错误 |
| `ExpectedFunctionType` / `ExpectedRecord` | λ/元组缺少期望类型；用带类型 `let` 或 `where` |
| `MissingCases` | 模式不完整；补分支 |
| `NotStructural` / `IndexEquationNotSolved` | 递归非结构/索引未解；调整参数顺序或改匹配/使用 fuel |
| `TacticRefused` | 单次 tactic 步数超限；减少搜索空间或显式给引理 |
| `ResourceLimit` | 声明总步数超限；见上 |
| `ImplicitNotDetermined` | 见 `unsolved` |

## 从 Rattle 角度记住

- 契约里的字段：参数、`result`、`specs`、`types`、prelude；保留字参数写 `«name»`；
- `specs/` 中定义 `abbrev` 让证明可计算；`record` 打包条件；`data` 定义归纳结构；
- 证明类型由 `needs.FN-needs` 记录给出；`known` 是局部事实；`prove!` 暴露中间事实；
- `Invariants.antt` 提供循环不变量、度量、ghost 参数。
