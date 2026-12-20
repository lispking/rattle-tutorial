# AnTT 深度参考

本章假设已读完[AnTT 快速入门](../part1/antt-basics.md)，整理写证明与编写规格时会遇到的完整规则。AnTT 仍在演进，以 `antt/README.md`、`antt/docs/primer*.md` 为准。

## 词法与声明

- 记法直接使用 Unicode：`→ λ × ≡ ↦ 𝕀`，无 ASCII 拼写；`λ x y. body` 的点结束参数列表；`λ _ _. body` 可重复参数名。
- 名字不能含空格与 `( ) { } ⦃ ⦄ . ; , @ " « »`；运算符两侧必须有空格（`n + n` 是操作，`n+n` 是一个名字）；`◌` 标记操作符参数位置（如 `◌≡◌`、`◌+◌`、`¬◌`），`_` 不标记参数位置。
- 列表字面量 `[ a, b ]` 是 `a ∷ b ∷ []` 的语法糖（`[a]` 是名字，`[ ]` 才空表）；注释 `-- …` 与 `{- … -}`；保留字：`data record deriving module where use mod pub package open as unfoldable abbrev axiom unfold unfolding ruleset mutual infix infixl infixr elim let in do λ Type 𝕀 𝔽 coe fcoe tcoe hcom com`；保留字作名字用 `«in»`。
- 数字：十进制、`0x`、`0o`、`0b`、`b'a'`（一个 `_` 分隔数位）；模式中不能直接写数字字面量（写 `zero`/`suc`）；字符/字符串有专门规则。
- 声明形式：
  ```antt
  f {ℓ} : (x : A) → {y : B} → C
  unfolding g h        -- 位于签名与子句之间，展开/计算指定定义
  f x y = ...
  ```
  宇宙 `Type 0`、`Type ℓ`、`Type (ℓ ⊔ κ)`、`Type (ℓ + 1)`，无累积性；`ℕ` 等原生类型在 `Prim.Native`/`native`。
- 绑定：`(x : A) → B`、`(x y : A) → B`、隐式 `{x : A} → B`、`A → B`；`(e : T)` 标注；`let x : T = e in body`；无标注的 λ/元组需期望类型（`ExpectedFunctionType`/`ExpectedRecord` 时写带类型 let 或 `where` 辅助）。

## 隐式参数与实例

- 隐式参数只被强制时求解，不猜测；需要时写 `f {x = e}`、`{x = _}`，或补类型；`CannotInfer`/`ImplicitNotDetermined`/`unsolved ?k` 按提示补。
- 实例参数 `⦃o : Ord A⦄` 总有名字；调用可写 `f ⦃o = e⦄`；省略时从作用域中唯一实例查找；`instance` 定义实例，`let instance` 引入局部实例；两条证明路径算出同一实例时要把中间项标 `abbrev`，否则类型不等。

## 数据、记录与模式

```antt
data Vec (A : Type 0) : ℕ → Type 0 where
  nil  : Vec A zero
  cons : {n : ℕ} → A → Vec A n → Vec A (suc n)

record Point where
  x : ℕ
  y : ℕ
```

- 参数在冒号左边，索引在右边；构造子在 `where` 下；子句必须同数模式；不可能情形在自身索引排除时省略，否则写 `elim i [ ]`；catch-all 用 `_` 或新名；拼错构造子会当变量（警告）；无 as-pattern/dot pattern。
- 元组/Σ：`(x : A) × B x`，`×` 是平坦的（`Third = (n : ℕ) × (n ≡ n) × ℕ` 用 `.0 .1 .2`；嵌套类型需对应字面量）；`A ↔ B` 是 `(A → B) × (B → A)`；记录构造 `record { x = a; y = b }`、更新 `record r { x = a }`；投影 `t.0`/`r.f`，点前须变量/定义/括号表达式，投影比应用紧。
- `elim t [ zero ↦ ... | suc n ↦ ... ]`、`elim t as motive [ ... ]`、归纳假设 `(n → ih)`；对索引族的 motive 要写清；模式覆盖不完整报 `MissingCases`；分支护卫无（if 用 `cond`/`Bool` 的 `elim`）。
- 递归必须结构递归：对模式的一部分递归；其他用 fuel 或 `std.WellFounded`；`NotStructural` 表示不满足；非递归引用跨 mutual 组需 `mutual`。
- `abbrev` 可展开；`unfoldable` 需从定义文件导入并 `unfolding NAME`；其他定义对外关闭；`unfold` 规则或提供 `pub` lemma；`module`/`package`/`open`/`as`/`pub` 导入导出规则；`ruleset NAME` 保存命名引理集；`mutual` 定义互相递归块；`infix[l/r]` 定义操作符；`coe`/`fcoe`/`tcoe` 强制转换；`hcom`/`com` 等立方操作见 `primer-cubes.md`。

## 相等、逻辑与层级

| 概念 | 要点 |
|---|---|
| 路径类型 `≡` | 依赖类型相等；`refl`、`sym`、`∙`、`ap`、`subst`、`fun_ext`、`path_j` |
| 命题/集合 | `IsProp A ≔ (x y : A) → x ≡ y`；`IsSet A ≔ (x y : A) → IsProp (x ≡ y)`；`hlevel` 自动分层；`Discrete A` 可判定相等；`IsHSet`/`IsSet` 引理 |
| 逻辑 | `×` 合取、`⊎` 析取（`inl/inr`）、`→` 蕴含、`¬ A` 否定、`⊤`（`Unit`/`tt`）、`⊥`（`absurd`/`elim`）、`(x : A) × B x` 存在 |
| 截断/商 | `∥A∥₁` 命题截断；`Trunc`/`IsProp`；立方/HIT 与 `hcom` 见 `primer-cubes.md` |
| 路径边界 | 打印目标显示 `boundary`、组合子、计算/展开提示 `(computed: …)`/`(unfolded: …)`；metavariable 仅用上文的 `let`/参数，不用下文局部定义 |

- 技巧：不要只问“类型对不对”，先看**展开后的目标**：`antt nf FILE NAME`、`antt type FILE NAME`、空洞目标里的 `(computed/unfolded)`；用 `?` 看上下文与类型；`{! e !}` 探针验证候选；`antt report` 看步数热点。
- 常见陷阱：
  - 定义不展开：需要 `abbrev` 或 `unfolding`；隐式参数未解决导致搜索原地打转；实例/路径不同造成 `TypeMismatch`；集合上平行路径需 `IsSet`/`hlevel`；定义太大导致超步数（把昂贵右端变成顶层定义、引理重写代替计算）；
  - `elim` 动机错误/索引方程不匹配（`IndexEquationNotSolved`）；模式遗漏或空类型覆盖；`ExpectedFunctionType/Record` 缺期望类型；
  - `search`/`grind` 预算超限（`TacticRefused`）与声明步数超限（`ResourceLimit`）不同；未使用自定义 `ruleset`/默认 tactic 影响性能。

## Tactic 详细语义

- `refl`（定义/计算相等）、`sym`、`∙`、`ap`、`subst`、`fun_ext`；`rw e t`（一项改写）、`simp L`（等式列表化简；`simp unary_clauses` 处理 native 数）、`grw L t`（关系重写）；`ruleset NAME` 定义规则集合。
- 搜索/判定：`search L`（用引理/假设反向搜索）、`cc L`（同余闭包、构造子区分、等式求解）、`omega L`（`ℕ` 线性算术；不支持实数/非线性）、`grind L`（算术+等式+分支+引理）、`grind_qf L`（轻量快速搜索）、`hlevel L`（证明 `IsProp`/`IsSet`/`Discrete` 层级）、`assumption L`（逐部分假设匹配）、`reconcile`（按类型/子句对齐）。
- 组合/控制：`first_of (c₁, …, cₙ)`（依次尝试）、`steps n`（单次 tactic 预算，写在调用末尾）、`let`/`do` 证明项、`reify c`（反射构造证明项）、`absurd`（关闭 `⊥`）、`tt`（关闭 `Unit`）。
- 默认 tactic：`answers`/默认 tactic 在 `proofs/Lib.antt` 用 `use ... as default_tactic` 设置；可导入 `Auto`、`with_powers`、`with_lists`、`with_elements`、`with_iterators`、`with_maps` 等集合（精确路径见 `library/core/specs/Lemmas/Auto.antt` 等）；默认 tactic 只填空洞、不覆盖已写答案。
- 手写证明策略：先细分目标（用 `?`）；把公共事实用 `prove!` 提前声明；限制 tactic 输入（`only`）；把大目标拆成引理；`first_of` 组合；调用 `discharge`/`grind` 等内置策略前先看目标是否已经可 `refl`/`assumption` 关闭。

## 错误与调试

| 错误 | 含义 / 处理 |
|---|---|
| `TypeMismatch` | 两类型不一致；看错误位置与期望类型，补隐式/标注/引理改写 |
| `unsolved ?k` | 隐式/空洞未解决；补 `{x = e}` 或显式类型 |
| `CannotInfer` / `ImplicitNotDetermined` | 缺期望类型/实例；加标注或显式隐式参数 |
| `Scope` / `Parse` | 名字不在作用域 / 语法错误；检查导入、路径、空格、括号 |
| `ExpectedFunctionType` / `ExpectedRecord` | λ/元组字面量缺期望类型；`let` 标注或 `where` 辅助 |
| `MissingCases` | 模式不完整；补分支或 `elim i [ ]` |
| `NotStructural` / `IndexEquationNotSolved` | 非结构递归 / 索引方程未解；调整参数顺序或把递归/动机写成显式子句、使用 fuel/WellFounded |
| `TacticRefused` | 单次 tactic 预算耗尽；缩小输入引理/改 `steps`/拆分目标 |
| `ResourceLimit` | 声明总步数超限（默认五千万）；先解 `?`、引理改写、拆小定义、`--step-limit` |
| `ImplicitNotDetermined` | 见上 |
| 警告：模式绑定变量像构造子 | 拼写或未导入构造子；写全名 `ℕ.zero` 或改名 |

- 调试命令：`antt check --allow-holes FILE`（开发）、`antt check src`（完成必须）、`antt info FILE:LINE:COL`、`antt type`、`antt nf`、`antt report`；缓存与并行选项以 `antt help` 为准；手工项目需 `antt-project.json`；库公理需 `--checked-logic`；`--step-limit` 调大前先找原因。
- 性能提示：把 `let` 链拆开或命名中间 `prove!`；把昂贵右端变成只有变量参数的顶层定义；不要在定义中重复同一条 `let` 链；用引理改写避免检查器展开大数计算；`ResourceLimit` 常被未解决 `?N` 放大。

## 与 Rattle 的连接

- Rattle 生成的目标类型在 `Rattle.CRATE.crate.needs`；ghost 参数在 `given`；`Invariants.antt` 有固定文件名约定；`specs/` 的 `abbrev` 供目标计算；`proofs/Lib.antt` 设置默认 tactic。
- 契约是目标生成的输入：子句名/字段见[证明系统参考](proof-system.md)；逻辑库/公理通过 `rattle_logic` 与 Bazel `logic`/`axioms` 传递；标准库引理位于 `library/{core,std}/specs/Lemmas/`；手写分离逻辑步骤见 `BY_HAND`（`proof-system.md` 已汇总）。

## 上游依据

- `antt/docs/{primer,primer-language,primer-goals,primer-tactics,primer-pitfalls,primer-cubes}.md`。
- `antt/README.md`、`antt/docs/{surface-syntax,layout,tooling,overview,core-checker}.md`。
- `rattle/docs/REFERENCE.md` 的 AnTT 片段与示例。
