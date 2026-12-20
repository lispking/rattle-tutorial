# 证明系统参考

## 从源码到证明目标

```text
源码 + 契约（.rt）
  │ 前端：解析 / 宏 / 类型检查 / 方言脱糖（被信任）
  ▼
MIR + 契约提升后的命题
  │ 证明生成（自动安全检查 + 契约义务）
  ▼
Rattle.CRATE.crate.needs.<fn>-needs    ← 证明目标 record 类型
  │ proofs/ 提供字段值；默认 tactic 可填空
  ▼
AnTT 检查（证明项类型）
  ├─ 通过 → verdict / 可执行文件（后端证明传递到 x86/Linux 模型）
  └─ 失败 → 非零退出码、missing goal / 目标类型 / 错误
```

- **`needs`**：生成的目标类型记录，每个字段对应一个子句/调用前提/循环目标/Trait 目标；`needs.f-needs` 带泛型参数与宇宙层级。
- **`given`**：`Rattle.CRATE.crate.given` 保存 `Invariants.antt` 提供的 ghost 参数、循环不变量/度量、递归大小等。
- **`ThisTarget`**：证明文件顶部两个参数用的目标类型，让契约引用当前 target。
- 证明文件开头：
  ```antt
  from RattleGenerated.Prelude use ThisTarget
  mod proofs ⦃this_target : ThisTarget⦄ where
  use Rattle.CRATE.crate.needs as needs
  from Rattle.CRATE.crate.given use f-given
  ```
  `proofs/Lib.antt` 模块名为 `proofs`；其他文件一般用文件名。答案用 `{𝓁}` 绑定层级并传递。
- 目标中的 `known` 提供当前点事实：调用 `.requires`/`.ensures.value`/`.ensures.<name>`/`.result`、分支 `.branch`、循环 `.loop-X.invariant`、参数 `args.x`、`prove!` 的 `known.prove`。
- `prove! { P }` 在函数体声明中间目标，后续目标可用；参数进入值用 `args.x`；对 `&mut n` 在 `prove!` 中 `n.old` 是当前指向值。
- 函数提到 `String`/`Vec`/future 等带隐藏组件类型时，证明答案可能需接受隐藏参数（`⦃hidden : ...⦄`）；`Invariants.antt`/`proofs` 从 `known`/`given` 传递。
- `proofs/Invariants.antt`：循环不变量（`loop-<var>`/`loop-<var>-measure`）、递归大小（`f-size`）、调用 ghost 参数（如 `with_level-locked-ghosts`）、trait Brand 成员、隐藏参数；`proofs/Lib.antt` 默认 tactic 仍放这里。
- `proofs/Guarantee.antt` 可选自检：锁定最终 `main` 的保证记录；`ForTests.antt`/`Invariants/ForTests.antt`/`Impls/ForTests.antt` 为测试专用。

## 契约子句全集

| 子句 | 作用 / 细节 |
|---|---|
| 无 | 无 UB、自身不做 IO；可能 panic/不终止/读参数/静态合法 IO；调用者无保证 |
| `requires { P }` / `requires name { P }` | 调用者证明；运行时无检查；命名可用于证明引用 |
| `ensures { Q }` / `ensures name { Q }` | 返回时成立；无名调用事实 `.ensures.value`，命名 `.ensures.name`；`main` 不能有 |
| `#[never_panics]` / `#[total]` / `#[unconfined]` / `#[partial]` | 不 panic / 不 panic+终止+不做 IO / 可退出+任意 IO / 取消 crate 默认 `#![total]` |
| `#![total]` / `#![never_panics]` / `#![total(derives)]` | crate 默认；`total(derives)` 不约束手写 body/宏函数但覆盖标准 derive、常量与静态闭包 |
| `total_if { P }` | 若 `P` 则终止；total 调用者得到 `-ends` 目标；覆盖标记默认 |
| `panics_only_if { P }` | 若 panic 则 `P`；`⊥` 等价不 panic；覆盖标记默认 |
| `canceled { C }` | `async fn` future 在就绪前被丢弃时成立 |
| `ghost x: { T }` | 仅契约可见参数；调用者 `Invariants.antt` 给值 |
| `ghost { from M use a };` / `use` | 在 `.rt` 文件中导入规格名字；块限制见词法章节 |
| `requires io { P }` | 调用者此前系统调用日志满足 `P` |
| `always io { Q }` | 函数每次系统调用后 `Q` 成立（不约束传入 File 的调用） |
| `ensures io { R }` | 函数返回时日志关系 `R`（`io.new`）；`main` 的 `ensures io` 用完整 `io.log` |
| `requires* { F }` / `ensures* { F }` | 原始内存所有权（需要 `BY_HAND` 手写证明） |
| `spec { λ run. limited_to (λ _ _. no_effects) this-clauses run }` | 效果限制；内层 λ 先绑定调用再绑定参数；`Allows.antt`/`no_effects` 见标准库 |
| 闭包子句 | 写在返回类型后、体前；体必须是 block；可带 `ghost`/标记/`canceled` 等 |
| 契约中的值 | `result`；`&T` 用 `x.now`；`&mut` 用 `x.old`/`x.new`；`&mut [T]` 等长；`&pin const T` 用 `x.reference.now`；参数/类型/`specs`/prelude |

- 多条子句顺序任意，多行首行需在 `{` 下方；子句文本是 AnTT，不在运行时执行；anTT 保留字参数需 `«name»`；有符号整数是 `RattleIntegers` 的 `ℤ`（`x <ℤ pos 100`、负数 `pos 0 -ℤ pos 5`）。
- 契约中的 `specs` 是本 crate 的 `specs/Lib.antt` 导出；`types` 是编译器生成的类型/常量；prelude 提供基础名字；完整路径必须 import（`ghost` 块限制）。
- 哈希依赖的建约必须点名碰撞：写 `result ≡ file ⊎ Collide result file`，不能只写存在某碰撞 `Collision`（重言式）。
- 契约对 `&mut` 参数要求返回时借用结束的值；`&mut [T]` 长度相同；`old/new` 关系是功能证明核心。
- `main`：可返回 `()`、`!`、`u8`、`ExitCode` 或 `Result`；除所列外打印需 unconfined；无参数 `main` 是入口，库不能调用；`main` 可无子句；`#[total]` `main` 不能 IO/读取参数/打印，仅退出码。
- `#[unconfined]` 可配 `limited_to`；unconfined crate 判定：根 `.rs` 或带方言且 `main` 无子句/宏生成（有 IO 子句则不是）；crate 内无 IO 子句的函数都 unconfined；库要避免可把方言放子模块、用普通库根。
- 泛型标记：标记对泛型函数的边界方法同样假定（即使未调用）；不想假定用 `total_if { ⊤ }`/`panics_only_if { ⊥ }`；闭包保留 crate 标记，函数 `panics_only_if` 不自动传给闭包，可给闭包自己的标记。
- 终止假设公平执行（无线程饿死）；`async fn` 每次 poll 结束不等于最终完成；`suspends` 的 await 轮次 measure 不必下降；栈耗尽不可排除；`limit` 可排除堆 abort。
- 编译期值（常量/数组长度）是执行而非证明：调用不证明 `requires`、不假设 `ensures`，故障是编译错误；证明只看最终值（须满足类型不变量）；`const fn` 内调用才被检查；含 tuple/别 crate 类型常量需 `const_eval` 才有运算符目标。

## 证明项、tactic 与目标阅读

### 基础证明项与组合

- `refl`：定义/计算相等；`sym p` 反向；`p ∙ q` 传递；`ap f p` 函数应用等式；`subst P p u` 沿等式传输；`fun_ext h` 函数外延；`path_j`；
- 分支：`elim known.if-x-y.branch [ inl way ↦ ... | inr way ↦ ... ]`；`match` 分支记录类似；`elim i [ ]` 表示不可能分支；
- 组合：`grind_qf only (fact1, fact2)`、`grind only [...]`、`omega only (...)`；`first_of (a, b, ...)` 顺序尝试；`steps n` 限制单次 tactic 步数预算；`assumption` 逐部分匹配假设；`tt` 关闭 `Unit`；`?`/`?name` 空洞，`{! e !}` 探针。
- 路径相等/命题层级：`IsProp A`、`IsSet A`、`Discrete A` 用 `hlevel` 加引理；`∥◌∥₁` 截断；`↔` 为双向蕴含；`≡` 是路径相等，不是布尔等号。

### Tactic 速查

| Tactic | 用途 / 注意 |
|---|---|
| `refl` | 计算/定义相等；`unfolding` /`abbrev` 影响是否可展开 |
| `rw e t` | 用等式重写目标/假设（`rewrite`/`subst` 对应）；只改一处可配合 `unfold` 等 |
| `simp L` | 用等式列表反复化简；`ruleset NAME` 保存命名规则集；`simp unary_clauses` 处理 native 数 |
| `search L` | 用引理/假设反向搜索目标（步数预算独立，失败可能 `TacticRefused`） |
| `grw L t` | 用关系（如 `≤`/`⊢`）重写 |
| `cc L` | 同余闭包、构造子区分、等式求解 |
| `omega L` | 原生 `ℕ` 线性算术；无 `linarith`/`ring`/`decide` |
| `grind L` | 算术 + 等式 + 分支 + 引理搜索；可能慢 |
| `grind_qf L` | 轻量等式/算术/分支搜索（“是否已由事实推出”） |
| `hlevel L` | 按类型结构证 `IsProp`/`IsSet`/`Discrete` |
| `assumption L` | 用现有假设逐部分匹配 |
| `reify c` | 按反射表达式构造证明项 |
| `first_of (c₁, …, cₙ)` | 依次尝试候选，前一个被拒绝再用后一个 |
| `steps n` | 调整单次 tactic 的步数预算（不是声明总步数） |

- 每个 tactic 尝试前有内部预选（preprocessing），失败时可用 `?` 看预期；`hlevel` 需要结构简单、有 `IsProp`/`IsSet` 引理；`grind` 与 `grind_qf` 的输入限制能显著改变步数。
- **默认 tactic 集合**：`auto`（默认基础）及 `with_powers`、`with_exact_clones`、`with_lists`、`with_elements`、`with_iterators`、`with_maps`（具体导入路径见附录证明速查/核心 Lemmas）。`auto` 只尝试未亲自回答的目标。
- 当证明变慢/失败：先解决错误点名的 `?N`/隐式参数；把昂贵右端移到只有变量参数的顶层定义；拆长 let/命名中间事实；限制 tactic 引理列表；`steps n`；必要时 `--step-limit N`（默认五千万步）。`ResourceLimit` 是声明总步数超限，`TacticRefused`/`search broke off` 是单个 tactic 内部预算。

### 证明生成边界与不支持类别

- 自动证明生成不覆盖或可能失败的代码类别（名字由编译器打印，完整列表见 `proof-terms/README.md#what-is-unsupported`）：复杂 bounds/闭包、常量/静态、通过 `dyn` 调用或构造、借用组合、函数指针调用、特定类型/递归、`async` 函数、线程本地、锁、复杂不变量、upcast、GAT、pin、星号子句/手写证明、pick/闭包推断等。
- 已知会报 `compiler bug: ... proof generated ... doesn't check` 的某些合法代码存在；研究预览无稳定性承诺。先最小化复现、拆分函数、检查不支持列表；不行则手写证明或记录问题。
- 证明文件路径/模块规则与契约 import 限制见词法章节；AnTT 警告（如拼写像构造子）不是错误，需对逻辑库运行 `antt check`；`rattle_logic` 列出引用库、可见性、公理。
- `proofs/Invariants.antt` 中循环目标包括 `loop-<var>-init`/`preserved`/`measure`；递归 `f-size`；`join`、`spawn` 等安全代码可能需手写证明（`library/std` 的 `on_new_thread` 例子）；手写函数证明用 `goals.f` 与 `f-by_hand` 取代自动证明。

## 手写分离逻辑参考

### 断言与蕴含

| 断言 | 意义 |
|---|---|
| `room c p` | 地址 `p` 上一个 MIR 类型 `c` 的位置（可空） |
| `points c q p v` | 该位置份额 `q` 与值 `v`；任何份额可读，仅 `whole` 可写 |
| `raw_bytes p n` | `p` 处 `n` 字节 |
| `own T m v` | 源类型 `T` 的值 `v` 拥有的全部资源，模型 `m` 已解码 |
| `place T m p` | `p` 处持有值及其全部所有权 |
| `shared T κ m p` | `&'κ T` 指向 `p` 时的共享借用，可复制 |
| `alive τ` | 生命周期 token，保证 `τ.lifetime` 未结束 |
| `observed λ π. P` | 关于 `&mut` 最后值 `π` 的事实 |

- 组合：`P ∗ Q`（分别拥有）、`P ⊢ Q`（蕴含）、`itself`、`a ⨾ b`（链）、`mono a b`（在 `∗` 两侧应用蕴含）。
- 常用断言操作：`reserving`（得到位置与释放权）、`storing`/`loading`（写入/读出值）、`addressing`/`addressing_part`（地址运算与对齐）、`assigning`/`past_copies`（复制与赋值）、`releasing`（归还资源）、`returning`/`leaving`、`computing`、`have`/`learn`/`obtain`/`choosing`/`give`/`update`/`exchanging`。
- 控制流脚本步骤：`branching`/`deciding`/`taking_each_arm`/`switching`（分支），`joining`/`arriving`（汇合），`looping`/`repeating`（循环），`calling_at`/`invoking`（调用）。
- 调用：构造 `CanCall` 并 `by_contract`；参数用 `naming_pointer`/`naming_size`/`naming_latest_pointer` 从 `"arguments"` 取出；结果用 `plain_result`/`starred_result`，非标量先 `choosing` 模型再 `with_clause`/`with_plain`；`pair_in` 组合。
- 目标阅读：`post = ...`、断言名、局部变量编号/类型/值、`about (to_run ...)` 剩余 MIR；失败时用 `?` 查看；`post`、`about` 与参数命名是关键。
- 入口构造：`implementing src.main [] (goal_contract main-contract none B x) (known_by G B.callees goals.main-uses uses) refl refl λ... . do ...`；`implementing`/`implementing_listed`/`implementing_plain` 选择目标字段与子句。

### `Owns` 与自定义底层类型

- `impl Owns` 给出 `Value`（契约值）、`decode`（从 MIR 模型解码值）、`definition`（`owned`/`lent`/`pinned` 记录），可选 `agrees`、`is_elastic`、`facts`、`keeps_invariants`、`reads_ends`、`allows`（带类型 ghost 参数）。
- `definition` 字段：`owned model value`（拥有资源）、`lent κ model p`（共享借用时持有资源，不读则 `ffalse`）、`pinned`（被 pin 时资源或 `none`）。
- 目标：`NAME-agrees`（递归解码通过 `Box` 等）、`NAME-is_parametric`（不变量提到泛型参数）、`NAME-threads`（Send/Sync 定义）、`NAME-is_elastic`、facts/keeps 等；`Copy` 带 `Owns` 有命名目标；每个 `unsafe impl` 都要证明边界提供性质。
- 原子：包装类型用 `definition_under` 指定 `AtomicInvariant`；`each`（每个写入值满足）与 `latest`（仅最新值满足）不变式；`on_word`/`Access` 操作行；`keeping_each`/`keeping_only_latest`/`keeping_either`/`updating`/`exchanging`；`tests/programs/by_hand/atomic` 示例。
- 线程/静态/分配：`std` 的分配器、`thread_local!`、锁行/债务（guard drop 未 unlock 留下债务，partial 函数可持有，total 调用需清债）、`spawn`/`join` 层级行、`Waker`/`Mutex`/`Condvar` 的限度规则。

### 手写证明工作流

1. 先写契约与 `requires*`/`ensures*` 或 `Owns` `definition`；为受控库 API 提供安全封装。
2. 从相近示例复制脚本骨架：`operations`、`by_hand/{slots,held,atomic,scan}`、`vec/vec/proofs`、`bump`。
3. 逐步加步骤；每步失败用 `?` 查看 `post` 与剩余 MIR。
4. 用 `bazel run //PACKAGE:NAME.dev -- --only PREFIX` 迭代；最后完整构建。
5. 先处理控制流（分支/循环），再处理资源拆分与调用契约；把重复引理放入 `lemmas/` 或 `specs/Lemmas/`。

## 公理、逻辑库与可信边界

- 默认无公理；Bazel 规则 `axioms = ["Prim.Axiom.lem", "Prim.Axiom.ac"]` 允许排中律/选择公理；`lem` 仅命题，`ac` 仅集合；所有上层 crate 与 `rattle_test` 需列相同公理；verdict/`.verdict.axioms` 打印；`rattle_logic` 列出库公理；crate 不能声明自己的公理，需独立文件；手工检查库公理步骤需 `--checked-logic`。
- 公理/外部库 `logic` 以 `rattle_logic` 目标列出；上游依赖必须保持相同顺序；AnTT 警告需单独 `antt check`；库不能与内置逻辑名冲突（`collections`/`mathlib` 等注意）。
- 前端可信、AnTT 实现未验证、自举链、x86/Linux 模型与现实对应、环境（无调试器、`/proc` 不可写等）假设、未证明模块、FFI 公理、常量/缓存/脚本输入构成可信基；详见[公理与可信基础](../part3/trust.md)与上游威胁模型文档。
- 已知不可排除：栈耗尽、堆/表/类型布局 abort、Arc 计数错误、部分标准库方法无契约、前端已知 bug、>3,000 生成函数超步数、`unproved`/`proved=False` 无保证、FFI 二进制无整体定理；`--unproved --incremental` 会话对 `str`/`[T]` impl 变更可能不重查，需重启。
- 大 crate 证明：每声明默认五千万步，`--step-limit`/`steps n` 调整；大函数/3,000 函数上限；`large`/`proof_megabytes`; `threads`; `sliced`。

## 上游依据

- `rattle/docs/REFERENCE.md`（Contracts、Proofs、Axioms）。
- `rattle/compiler/proving/statements/README.md`（每个字段/子句的生成含义）。
- `rattle/compiler/proving/derivation/README.md`（目标、answers、默认 tactic、手写边界）。
- `rattle/compiler/proving/proof-terms/README.md`（不支持类别、compiler bug）。
- `rattle/docs/BY_HAND.md`（手写证明完整教程）。
- `rattle/compiler/proving/README` 与 `tests/programs` 中的证明示例。
