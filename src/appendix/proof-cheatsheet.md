# 证明与策略速查

## 目标来源与字段

| 目标字段（常见） | 含义 |
|---|---|
| `returns`、`returns-<子句名>` | 函数返回时满足命名/未命名 `ensures` |
| `<call>-requires` | 调用前证明被调用函数的 `requires` |
| `<call>-always` | 调用后 `always io` 保持 |
| `returns-in-ok-<call>` / `returns-in-err-<call>` | `Ok`/`Err`（或匹配）分支返回条件 |
| `<call>-total-ends` / `...-total-allowed` | 终止/panic 相关事实 |
| `loop-<var>-init` | 进入循环时不变量成立 |
| `loop-<var>-preserved` | 循环体保持不变量 |
| `loop-<var>-measure` | 终止度量（写在 `Invariants.antt`） |
| `impl-<Trait>-<method>` | impl 方法证明 |
| `NAME-threads`、`NAME-agrees`、`NAME-is_parametric` | 特殊类型/线程/递归/泛型目标 |

- 泛型函数：`pub f {𝓁} : (generics : _) → needs.f-needs {𝓁} generics`；
- 隐藏部分：`⦃hidden : Type {𝓁}⦄` 参数可能出现在目标类型上；
- **以构建打印的完整目标为准**。

## 证明文件骨架

```antt
from RattleGenerated.Prelude use ThisTarget
mod proofs ⦃this_target : ThisTarget⦄ where

use Rattle.CRATE.crate.needs as needs
from Rattle.CRATE.crate.given use f-given
from std.Logic import ...      -- 实际写作 from std.Logic use inl, inr

pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic

pub f {𝓁} : needs.f-needs {𝓁}
f = record { ... }
```

- 模块名：`Lib.antt` 用 `mod proofs`；其他文件通常用文件名；
- `proofs/Invariants.antt` 固定为循环不变量、度量、ghost 参数；模块通常为 `invariants`；
- `specs/Lib.antt` 导出契约里的 `specs.name`；其他规格用 `Rattle.CRATE.specs.Name`。

## 子句与 ghost 读写

| 写法 | 含义 |
|---|---|
| `known.<call>.requires` | 调用前满足的前提 |
| `known.<call>.ensures.value` / `.ensures.<name>` | 调用后的保证 |
| `known.<call>.result` | 返回值（或其投影） |
| `known.if-<expr>.branch` | `if` 分支证明，`inl`/`inr` |
| `known.match-<expr>.branch` | `match` 分支信息 |
| `known.loop-<var>.invariant` | 循环不变量（含 `.field`） |
| `known.args.<x>` | 参数进入时的值（`prove!` 中也可用 `args`） |
| `known.prove` | 函数体内 `prove!` 声明的事实 |
| `known.<Trait>.<member>` / `T-Trait.member` | ghost 成员/方法契约 |

## 证明项与 tactic 选择

| 需求 | 证明项 |
|---|---|
| 定义/计算相等 | `refl` |
| 等式/分支/简单算术 | `grind_qf` |
| 分支分类 | `elim known.if-x-y.branch [ inl way ↦ ... | inr way ↦ ... ]` |
| 线性算术 | `omega` / `omega only (facts...)` |
| 等式重写 | `rw e t` / `simp e` / `subst P p u` |
| 等式传递/映射 | `p ∙ q` / `ap f p` / `sym p` |
| 关系重写 | `grw L t` |
| 引用已有事实 | `known.xxx` |
| 组合子目标 | `grind_qf only (known.a, known.b, ...)` |
| 命题/集合层级 | `hlevel` + 引理 |
| 布尔/构造子区分 | `cc` / `grind` |
| 顺序尝试候选 | `first_of (t1, t2, ...)` |
| 强制步数预算 | `steps n` 附在 tactic 调用末尾 |
| 简单单元目标 | `tt` |
| 未完成 | `?`、`?name`、`{! e !}` 探针 |

## 默认 tactic 集合

| 集合 | 增加的能力 |
|---|---|
| `auto` | 基础集合 |
| `with_powers` | 2 的幂与 `1 << n` |
| `with_exact_clones` | 泛型 `IsEquality` 精确克隆 |
| `with_lists` | 列表/文本 `==`、排列长度、`fill`、`resize`、`vec![x; n]`、trim |
| `with_elements` | 上述 + `push`/`pop`、索引/`get` 即 `get_or` |
| `with_iterators` | `collect`/`extend`/`count` 结果（不含 `take`/`skip`）；闭包需 `maps_by`/`keeps_by` |
| `with_maps` | 默认哈希器下查找等（含 `with_lists`） |

来源：`library/core/specs/Lemmas/Auto.antt`、`library/alloc/specs/Lemmas/Collecting.antt`、`library/std/specs/Lemmas/Lookups.antt` 等。

## 循环不变量与度量

```text
abbrev pub f {𝓁} : f-given {𝓁, _}
f = record {
  loop-index = λ now. (now.index ≤ length now.items.now)
                     × (now.sum + ... ≡ ...);
  loop-index-measure = λ now. length now.items.now - now.index;
  call-ghost-ghosts = record { limit = 5 };
}
```

- 不变量引用 `now`（每轮开始状态）、参数、ghost；
- `&` 变量指向值用 `.now`；度量通常直接用数值；
- 循环 `for` 变量剩余迭代器如 `x-iterator`；
- 递归函数终止性用 `f-size`；递归类型 Drop 用 `NAME-impl-Drop-drop-size`；
- 不变量提到泛型 `T` 可能需要 `NAME-is_parametric`；
- `prove! { P }` 中的 `args.x` 引用入口参数值；对 `&mut n`，`n.old` 是当前指向值。

## 证明目标结构示例（`max`）

```antt
pub max {𝓁} : needs.max-needs {𝓁}
max = record {
  returns = λ known.
    elim known.if-x-y.branch [ inl way ↦ grind_qf | inr way ↦ grind_qf ]
}
```

- `returns` 对应 `ensures`；
- `known.if-x-y.branch` 是 `if` 分支；
- 每个分支 `grind_qf` 关闭目标。

## 常见目标失败对策

| 现象 | 对策 |
|---|---|
| 规格值算不出来 | 规格用 `abbrev`；检查导入与 `pub`；`antt nf` 计算 |
| 调用 `requires` 失败 | 补契约前提/循环不变量/分支条件；检查 `old`/`now` |
| 循环 `preserved` 失败 | 拆分循环体步骤，定位哪个操作改变量 |
| `init` 失败 | 进入循环前 `prove!` 或加强 `requires` |
| 终止性失败 | 检查 `measure` 严格下降；把 `#[total]` 临时去掉隔离功能证明 |
| 泛型边界不足 | 加 `T: Drop`、`F: Unconditional`、`Total`/`Panics` 事实、ghost 成员定义 |
| `ImplicitNotDetermined` | 显式写 `{x = ...}` 或类型 |
| `MissingCases` | 补分支/当前类型；不可能情况用 `elim i [ ]` |
| `ExpectedFunctionType/Record` | 用带类型 `let` 或 `where` 辅助 |
| `ResourceLimit` | 先解 `?N`；用引理改写代替计算；拆定义；`steps n`；`--step-limit` |
| `TacticRefused` | 减少 search 的输入范围，给具体引理 |
| `NotStructural`/`IndexEquationNotSolved` | 调整递归参数顺序、写成子句、使用 fuel/WellFounded |
| `compiler bug: proof doesn't check` | 简化函数/拆小、检查不支持列表、作为已知限制记录 | 

## 手写证明速查

- 目标：`goals.f`；`proofs/Lib.antt` 导出 `f-by_hand` 取代自动证明；
- 入口：`implementing` / `implementing_listed` / `implementing_plain`；
- 断言：`room c p`、`points c q p v`、`raw_bytes p n`、`own T m v`、`place T m p`、`shared T κ m p`、`alive τ`、`observed λ π. P`；
- 组合：`∗`、`⊢`、`itself`、`⨾`、`mono`；
- 常用步骤：`reserving`、`storing`、`addressing`、`addressing_part`、`assigning`、`past_copies`、`loading`、`releasing`、`returning`、`leaving`、`computing`、`branching`、`deciding`、`taking_each_arm`、`switching`、`joining`、`arriving`、`looping`、`repeating`、`calling_at`、`invoking`、`have`、`update`、`obtain`、`learn`、`choosing`、`give`；
- 结果：`plain_result`（无 starred 子句）、`starred_result`（有 starred），非标量先 `choosing` 模型再 `with_clause`/`with_plain`；
- 目标阅读：`post = ...`、断言名、局部变量编号/类型/值、`about (to_run ...)`；
- 资源：`RattleSep.Statements`、`RattleSpecs.Proofs.SepScript`、`RattleContracts.Steps`、`RattleSep.Places`、`Rattle.core.specs.Lemmas.Unsafe` 等。

## 调试命令

```sh
antt check --allow-holes FILE
antt info FILE:LINE:COL
antt type FILE NAME
antt nf FILE NAME
antt report FILE
bazel run //PACKAGE:NAME.dev -- --only PREFIX
rattle expand ROOT --crate-name NAME --output FILE
```

## 提交前检查

- [ ] 完整构建（非 `.dev`）通过，退出码为 0；
- [ ] `NAME.verdict.axioms` 与预期一致；
- [ ] 没有意外触达 `unproved` 模块/FFI；
- [ ] 测试通过（IO 测试写了 `requires io`/`always io`）；
- [ ] 循环度量/不变量文档化；
- [ ] `Guarantee.antt` 等自检未失效。
