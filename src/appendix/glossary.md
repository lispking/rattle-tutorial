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
