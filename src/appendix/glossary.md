# 术语表

| 术语 | 含义 |
|---|---|
| **Rattle** | 本教程介绍的类 Rust 依赖类型语言，面向端到端验证的系统编程 |
| **AnTT** | 依赖类型论与证明助手，契约和证明用它的语言书写 |
| **MIR** | Rattle 编译器的中间表示；契约被提升为 MIR 上的证明义务 |
| **契约（contract）** | 函数或闭包的 `requires` / `ensures` 及属性，描述前置条件与后置保证 |
| **`requires { P }`** | 调用者必须证明的前置条件 |
| **`ensures { Q }`** | 若函数返回，则 `Q` 成立的保证 |
| **`#[total]`** | 函数不 panic 并在公平执行下终止（不做 IO） |
| **`#[never_panics]`** | 函数不会 panic |
| **`#[unconfined]`** | 函数可以退出并执行任意 IO |
| **`#[partial]`** | 让函数退出 crate 级 `#![total]` 默认要求 |
| **证明目标（goal）** | 编译器为契约生成的证明义务，通常一个 `needs.FN-needs` 记录类型的字段 |
| **`known`** | 证明文件中当前点可用事实的参数名 |
| **tactic** | 自动证明策略，例如 `grind_qf`、`auto` |
| **`auto` / 默认 tactic** | 在 `proofs/Lib.antt` 中配置，对未亲自回答的目标尝试自动证明 |
| **`prove! { P }`** | 在函数体内声明一个中间证明目标，后续目标可用 `known.prove` |
| **`?`** | 未完成的证明洞；构建会打印需要什么 |
| **probe `{! e !}`** | 探测表达式 `e` 是否适合某个洞 |
| **公理（axiom）** | 未经证明而被接受的事实；默认不允许，可在规则中列出 |
| **不变量（invariant）** | 每次循环迭代或每个类型值都保持成立的事实 |
| **模型（model）** | 契约用来代表某个类型的数学值，通过 `impl Model` 定义 |
| **ghost 字段 / ghost 参数** | 只存在于契约和证明中的字段或参数，不参与运行时 |
| **线性类型（linear）** | Rattle 默认类型类别：值必须恰好被消耗一次，不能直接离开作用域 |
| **`Drop`** | 允许值离开作用域并自动丢弃（仿射类型）；可有析构函数 |
| **`Copy`** | 可自由复制且无析构函数的类型 |
| **`Slot<T>`** | 无标志位的存储槽，契约视作 `Option T`，用于部分初始化缓冲区 |
| **`Seen<T>`** | 不占空间的快照类型，用于在不变式中引用历史值 |
| **`&pin mut T`** | 语言内置的 pinned 可变引用，future 通过它轮询 |
| **`Pin<&mut T>` / `Pin<Box<T>>`** | `&pin mut T` 与 `PinBox<T>` 的别名，不是独立类型 |
| **`canceled { .. }`** | `async fn` 取消契约：future 就绪前被丢弃时成立的条件 |
| **`io` 子句** | 描述函数系统调用历史的契约子句 |
| **verdict** | 已验证的可执行文件，例如 `NAME.verdict` |
| **needs / given** | 编译器生成的证明目标类型（`needs`）与 ghost 参数值（`given`） |
| **前沿（front end）** | 从 Rattle 源码到 MIR 的编译器部分，当前被视为可信 |
| **自举（bootstrap）** | 用 AnTT 构建首个 Rattle 编译器，再由编译器重建自身并逐字节比较的过程 |
| **分离逻辑（separation logic）** | 手写证明底层指针代码时使用的逻辑 |
| **Rust 方言** | `#![dialect(Rust)]` 或 `.rs` 文件启用的模式，用安全检查和 panic 替代大部分证明义务 |
| **unconfined crate** | 根为 `.rs` 或带方言且 `main` 无 IO 子句的 crate，其中无 IO 子句的函数默认为 unconfined |
| **类型深度（type depth）** | 泛型运行时布局允许的类型嵌套层数，默认 128 |
| **`Owns`** | 类型声明其值拥有哪些原始内存的 Trait；成员 `Value`、`decode`、`definition` 及可选 `agrees`/`facts` 等 |
| **`Model`** | 类型向契约暴露数学模型的 Trait；`Value` 指定模型类型，类型名成员把字段映射为模型值 |
| **`needs` / `given`** | `Rattle.CRATE.crate.needs`（证明目标记录）与 `given`（ghost 参数值） |
| **`ThisTarget`** | 证明文件引用的目标类型参数 |
| **`known`** | 证明目标处理时携带的已知事实集合；`known.<call>.ensures` 等 |
| **默认 tactic 集合** | `auto` 及 `with_powers`、`with_lists`、`with_elements`、`with_iterators`、`with_maps`、`with_exact_clones` |
| **`prove!`** | 在函数体内声明中间证明事实；生成目标 `prove`，后续通过 `known.prove` 使用 |
| **`requires*` / `ensures*`** | 手写证明中原始内存所有权的获取/归还子句 |
| **`spec` / `limited_to`** | 底层契约形式，限制调用可产生的效果；`Allows.antt` 列出的受限方法 |
| **`this-call.lock_limit`** | total 调用可等待的锁层级上限（堆=0，Mutex=层级+1，JoinHandle=层级） |
| **`canceled { .. }`** | `async fn` 的取消契约：future 就绪前被丢弃时成立 |
| **`always io`** | 函数每次系统调用之后都必须保持的 IO 契约 |
| **`Own` / `Kept`** | `std` IO 规格的两种常见形态：只做自己的调用 / 打开文件后的拥有关系 |
| **`ghost` 成员/字段/参数** | 仅存在于规格与证明中的成员、字段或参数 |
| **`Brand`** | 并发示例（如 `counter`）中承载幽灵份额名字的类型参数，使锁/原子内容可被契约区分 |
| **`Slot<T>` / `Slots`** | 无标志位存储槽 / 连续存储槽；契约视作 `Option` 或槽列表，用于部分初始化缓冲 |
| **`Seen<T>`** | 不占空间的快照；`.1` 在证明中给出旧值 |
| **`MaybeNan<T>`** | 允许 NaN 的浮点包装类型；算术无「非 NaN」证明义务 |
| **`Simd<T, N>`** | N lane 向量（N 为 2 的幂，≤64）；运算无需证明；`LaneCount<N>: SupportedLaneCount` 约束泛型 |
| **`&pin mut T` / `PinBox<T>`** | 语言内置 pinned 可变引用 / 堆上 pinned 值；`Pin<..>` 是别名 |
| **`Unpin`** | 被 pin 后仍可移动的标记；auto 推导有例外；`pin` 字段与 `Owns` 交互 |
| **`Leveled` / `this-call.lock_limit`** | 带层级的 `Mutex` 标记；层级规则用于证明无死锁与终止 |
| **`reaches`** | `Future` 相关关系：从某个 future 通过轮询到达某状态（`cancel` 示例） |
| **`as_poll`** | 把 `Option<T>` 映射为 `Poll<T>`（`None`=Pending，`Some x`=Ready x） |
| **`is_parametric`** | 泛型类型不变量提到 `T` 时需要证明的参数化性质（如 `Stack-is_parametric`） |
| **`agrees`** | `Owns` 可选成员：`decode` 只把递归解码应用在模型的部分上，使递归类型可穿过 `Box` 等 |
| **`is_elastic`** | `Owns` 可选成员：内部借用可在单分支逃逸（如 `Option`、`Box`） |
| **`facts` / `keeps_invariants` / `reads_ends`** | `Owns` 可选成员：类型级事实、保持不变量、解码读取 `π` 本身 |
| **TCB（可信计算基）** | 验证结论所依赖的信任基础：前端、AnTT 实现、x86/Linux 模型、环境假设等 |
| **前端（front end）** | 解析、宏、展开、名称解析、类型检查与方言脱糖；到 MIR 的翻译当前可信 |
| **`verdict.axioms`** | 验证结果使用的公理列表文件 |
| **`.dev` / `--only PREFIX`** | 增量检查目标（允许空洞、无完整 verdict）/ 只检查匹配名称前缀的目标 |
| **`proved = False` / `unproved` / `unproved_tests`** | 跳过证明 / 模块级不覆盖 / 测试不验证；均不做保证 |
| **`rattle_logic` / `rattle_test`** | AnTT 逻辑库规则（需 visibility） / 测试规则 |
| **`rattle_library` / `rattle_binary`** | 库规则 / 可执行规则 |
| **`Allows.antt`** | 模块效果允许列表；限制可调用/不可调用的方法集合 |
| **分离逻辑（separation logic）** | 手写证明断言与组合规则；`∗`、`⊢`、`room`/`points`/`place`/`own`/`shared` 等 |
| **路径类型 / `IsProp` / `IsSet`** | AnTT 的相等是路径类型；命题至多一个元素；集合的路径是命题 |
| **`abbrev` / `unfolding` / `unfoldable`** | 可展开定义 / 显式展开声明 / 需展开才能看的定义 |
| **`ruleset`** | 一组 tactic 引理，可在调用时按名称引用 |
| **Rust 方言** | `#![dialect(Rust)]` 或 `.rs` 文件启用的模式，用安全检查和 panic 替代大部分证明义务 |
| **宽松比较（loose）** | 方言中无代数法则的比较/哈希/集合（`std::lang::rust`）；与有法则版本不互通 |
| **`Box<str>` / 形式（form）** | 无尺寸概念通过结构体+属性（`str_form`、`slice_form`、`dyn_form` 等）表示 |
| **`readv/writev`** | 分散/聚集 IO；`cat/vectored` 示例；描述符方法限制最多 1024 缓冲区 |
| **`file claim`** | 程序对 File 日志的 ghost 声明，通过 `Logged`/`Session` 接口使用 |
