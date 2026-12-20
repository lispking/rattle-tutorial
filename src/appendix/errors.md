# 错误信息指南

本章按来源整理 Rattle、AnTT 与文档发布中的常见错误，给出含义、定位方式与修复方向。错误消息格式随版本变化，请结合完整输出与编译器版本使用。

## 构建与证明类

| 错误/现象 | 来源 | 含义与修复 |
|---|---|---|
| `missing goal: <field>` | 证明未完成 | 在对应 `proofs/` 记录中填入字段；用 `?` 看目标、`.dev -- --only` 迭代 |
| `proof ... doesn't check` / `compiler bug` | 自动证明生成 | 属于已知限制；简化函数、拆分辅助函数、检查不支持代码列表；必要时手写证明 |
| `ResourceLimit` | AnTT 步数上限 | 默认五千万步：先解 `?N`/隐式；用引理改写代替展开计算；拆长 let/顶层定义；限制 tactic 输入；`steps n`；最后 `--step-limit` |
| `TacticRefused` / `search broke off` | 单个 tactic 超限 | 缩小 `search`/`grind` 的引理列表；显式写中间步骤 |
| `TypeMismatch` | AnTT | 读错误中两类型与差异位置；用 `antt info` 查看期望类型 |
| `unsolved ?k` | AnTT | 隐式参数/空洞未解决；按提示显式写 `{x = e}` |
| `CannotInfer` / `ImplicitNotDetermined` | AnTT/契约 | 补类型、显式隐式参数或 `let` 标注 |
| `Scope` / `Parse` | AnTT/源码 | 名字不在作用域 / 语法错误；检查导入、路径、拼写、空格（运算符两侧要空格） |
| `MissingCases` | AnTT 模式 | 补分支；不可能情况用 `elim i [ ]` 或调整索引匹配 |
| `ExpectedFunctionType` / `ExpectedRecord` | AnTT | λ/元组缺期望类型；带类型 `let`、`where` 辅助或显式隐式参数 |
| `NotStructural` / `IndexEquationNotSolved` | AnTT 递归 | 结构递归/索引方程问题；调整参数顺序、写成子句、使用 fuel 或 WellFounded |
| `ImplicitNotDetermined` | AnTT | 见上 |
| `possible loop` / 递归终止失败 | AnTT | 递归不是结构递归或度量失败；见 `NotStructural` |
| `axiom` 未允许 | 构建/AnTT | 公理必须在规则 `axioms` 中列出并逐层传递；库公理也需 `--checked-logic`（手工运行时） |
| `cannot find` / 未定义名字 | 前端/AnTT | 路径、`pub`、导入、模块文件（`NAME.antt` 与 `pub mod`）是否正确 |
| `rattle test` 拒绝 `requires io` | IO 测试 | 测试声明 `requires io { [] ≡ io.old }` 与 `always io` 并由 `auto` 证明；检查是否调用 unconfined 代码 |
| `unproved` / no verdict | 可达未证明模块/FFI | 检查 `core`/`std` README 未证明清单、`proved = False` 与 `unproved` 设置；必要时隔离 |
| `drop_at_exit` | 线程本地 | `thread_local!` 值的 drop 不 total；让析构 total 或改用受限方式 |
| `always_returns` / allocation 目标 | 分配器 | 分配器 crate 的 `specs/Allows.antt` 是否写 `("", fallible_allocations)` 等 |

## 前端、类型与借用类

| 错误/现象 | 含义与修复 |
|---|---|
| 线性值在作用域结束时未使用 | 值类型没有 `Drop`；消耗它或派生/实现 `Drop` |
| 无法移出字段 | 类型有析构体；用 `mem::take`/`Option`/`ManuallyDrop`，或只写无 body 的 `fn drop` |
| 借用冲突 | 缩小借用范围、拆分字段、`split_at_mut`、先复制小值 |
| `.rs` 文件中写契约被拒 | 改名 `.rt` 并加 `#![dialect(Rust)]` |
| `cfg` 被拒绝 | `.rt` 仅支持 `cfg(test)`；`cfg` 不能删元组元素/宏片段内受限位置 |
| 方言限制拒绝 | 见 `tests/dialect/README.md#limits`（如 Box 部分移动、某些索引/借用/模式、`mem::discriminant` 类型参数） |
| 方法查找错误/歧义 | 标准库额外方法优先、Trait 同名、blanket impl；用完全限定路径 `Trait::name` 或明确类型 |
| 私有类型出现在接口 | 普通 Rattle 要求公开接口类型可见；调整可见性或重导出 |
| 运算符/转换证明义务失败 | 补 `requires`、循环不变量、`prove!`、引理；见[运算与证明义务](../part2/operations.md) |
| `const_eval` 相关错误 | 常量/静态调用库或 `thread_local!`；规则加 `const_eval = True` |
| 类型深度/宏深度/步数超限 | 调整上限或重构类型/宏；注意 `--max-implied-bounds` 的已知语义风险 |

## 运行时错误

| 现象 | 原因 | 处理 |
|---|---|---|
| 进程 `SIGILL` | panic（无展开） | 查找 panic 源（方言可能打印消息；普通 Rattle 常无消息）；检查断言/索引/溢出/`unwrap` |
| 静默 `SIGTRAP` | 栈溢出 | 减少递归/增大栈；注意契约不排除栈耗尽 |
| 无消息 abort | 堆耗尽、泛型表耗尽、类型布局失败、`Arc` 计数满、线程创建失败等 | 用 `try_` 分配/预留、减少类型嵌套、检查 `table_space`、阅读 `std` 未证明/不能排除清单 |
| `unwrap()` 等返回异常 | panic 中止 | 同上；不 panic 代码用 `try_`/`Match` |
| 输出丢失/不完整 | `stdout` 缓冲、非 unconfined 退出路径、stderr/stdfd 关闭 | 用 `io::write`/`StdoutSession`；保证 flush；参考 `std` 的 IO 规则 |
| 线程/锁卡住 | 死锁或等待永不发生 | 普通 `Mutex` 可能死锁；使用 `Leveled` 锁与 `#[total] main` 获得证明；检查 join 层级/Condvar Promise |
| 结果与规约不符 | 契约写错、公理/未证明依赖、前端/环境假设 | 审计契约与 `verdict.axioms`；检查 FFI/unproved；对照 x86/Linux 假设 |

## AnTT 命令行与工具类

| 现象 | 处理 |
|---|---|
| `antt check FILE` 只检查该文件，子模块错误未报 | 完成时用 `antt check src` |
| 找不到 `antt-project.json`/库 | 文件需位于项目库的 `src` 下或有 `mounts` 配置；scratch 用 `Lib.antt` 作为根 |
| 警告：模式绑定变量像构造子 | 拼写/导入错误或确实想绑定变量；写构造子全名 `ℕ.zero` 或改名 |
| 缓存导致结果异常 | 检查缓存隔离（不要共享不受信任缓存）；必要时清理/换目录 |
| `antt` 命令参数不清楚 | `antt help`、`antt COMMAND --help` |

## 本教程文档/发布类

| 现象 | 修复 |
|---|---|
| GitHub Pages 部署报 `HttpError: Not Found` / `Failed to create deployment (status: 404)` | 仓库尚未启用 Pages 或 Source 未设为 GitHub Actions。打开 `https://github.com/<user>/<repo>/settings/pages`，**Build and deployment → Source → GitHub Actions**，保存后重跑 workflow |
| 页面 404 或资源丢失 | 确认 `book.toml` 的 `output.html.site-url` 与项目子路径一致（`/rattle-tutorial/`）；检查 `mdbook build` 产物 |
| `book.toml` 配置报 unknown field | mdBook 版本差异；本项目固定 mdBook 0.5.4，`site-url` 属于 `[output.html]` |
| `mdbook build` 报找不到 `custom.css` | `additional-css` 路径相对书籍根目录；本项目写 `src/custom.css` |
| 链接/目录失效 | 检查 `src/SUMMARY.md` 与相对路径；构建后用链接检查脚本验证 |

## 通用排查流程

1. 记录**完整错误输出**、命令、编译器/AnTT/mdBook 版本与规则配置；
2. 判断错误处于哪一层（前端/证明生成/AnTT/后端/运行时/文档 CI）；
3. 最小化复现：删去无关代码/依赖，保留目标与契约；
4. 检查最近修改是否改变前提、不变量、可见性或构建规则；
5. 用 `.dev -- --only`、`?`、`antt info`/`type`/`nf`/`report` 快速迭代；
6. 查本指南、对应 README 与方法文档；仍无法定位时，附最小复现与完整输出求助/记录 issue。
