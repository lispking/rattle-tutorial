# 词法、模块与条件编译

## 文件与 crate 根

| 文件/目录 | 规则 |
|---|---|
| `src/main.rt` / `src/lib.rt` | crate 根；普通 Rattle |
| `*.rs` | 默认处于 Rust 方言，不需要属性；不能写契约、ghost、`#![dialect(..)]` 或 `#[total]` 等标记 |
| `mod name;` | 依次查找 `name.rt`、`name.rs`、`name/mod.rs`；同时存在两种会报错 |
| `#[path = ".."]` | 仅 `.rs` 文件可用，路径必须在 crate 根所在目录内；目标内容按 `.rs` 读取，不能指向 `.rt` |
| 子模块 | 普通 Rattle 的子模块默认普通；方言模块子模块继承方言，除非写 `#![dialect(Rattle)]` |
| `.rs` 作为根 | 整个 crate 成为 **unconfined crate**；若依赖 `std`，`core` 与 `alloc` 都解析为 `std`，`#![no_std]` 也不改变 |
| 文件开头 | `.rs` 可带 BOM 或 `#!` 行（被忽略）；注释/字面量可含不可见字符（方向控制字符除外）；非文档注释可含孤立回车 |
| 模块文件 | `specs/`、`proofs/`、`lemmas/` 中文件夹 `NAME/` 需要旁边有 `NAME.antt` 并用 `pub mod` 列出文件；`proofs/Invariants.antt` 不需要 |

`#![dialect(Rust)]` 打开方言；`#![dialect(Rattle)]` 在方言子树中恢复普通 Rattle。

## 标识符、关键字与原始标识符

- AnTT 保留字（契约中作参数时要写 `«name»`）：`data record module package open elim axiom abbrev unfold unfolding unfoldable ruleset mutual infix infixl infixr Type coe fcoe tcoe com hcom`。
- 参数名不能是 `deriving`；函数名是保留字时，证明里写 `«open»` 等。
- `.rs` 中 `ghost`、`requires`、`ensures`、`gen` 是普通名字；`.rt` 不能把它们当普通名。
- `.rs` 中 `r#gen` 仍按 `gen` 处理（`stringify!`/宏规则中也如此），不是 `.rt` 的 `r#gen`。
- 限制：`r#` 只能用于关键字；不能用于 `ghost`/`requires`/`ensures`；不能用于标签或生命周期；契约不能引用带 `r#` 的名字。
- 名字不能与 `thread_local!` 的 key 同名（key 有自己的模块）。
- 原始字符串、注释等按 Rust 习惯；运算符两侧在 AnTT 中必须有空格，在 Rattle 中按 Rust 语法。

## 字面量

- 整数字面量可带类型后缀（`u8`、`usize` 等）；默认推断类型，受期望类型与唯一候选 impl 影响。
- 浮点字面量：无后缀时在需要 `MaybeNan<f64>` 的位置可作为 `MaybeNan`（如 `m * 2.0`），反向 `2.0 * m` 不自动；普通 `f64` 默认目标包含非 NaN 义务。
- 字符/字节字面量 `'a'`、`b'a'`；字符串、字节串、C 字符串（`c"a"` 在旧 edition 中按旧词法规则处理）。
- 常量/静态中的字面量若有 NaN：静态或标量常量在方言中允许；const 块或非标量常量中的某些算术产生 NaN 被拒绝（详见方言章节）。
- 模式中不能写裸数字字面量到 AnTT（用 `zero`/`suc`）；Rust 模式中的整数字面量/范围按语言规则。常量作模式有限制（`None`、函数指针、写出的 `PartialEq` 等）。

## 语句与项

- `let` 绑定、`let-else`（如支持请以编译器为准）、`if`/`if let`/`match`、`while`/`while let`/`loop`/`for`、`break`/`continue`/标签、`return`、`?`、`unsafe` 块、`const` 块。
- 项：`fn`、`struct`、`enum`、`union`（不支持）、`trait`、`impl`（包括命名 impl `impl Trait for T as Name`）、`type` 别名、`const`/`static`、`mod`、`use`、`extern` 块、`macro_rules!`、`asm fn`。
- `static mut`、`union`、`repr(packed)`、枚举的 `repr(C)`/128 位 `repr`、`asm!`、`core::arch`、`include_bytes!`、过程宏、构建脚本、包管理器、`GlobalAlloc`、`read_volatile`、`#[link]`、`extern "system"`、`extern` 块内静态变量均被拒绝。
- 没有 lint：任何文件中的 `allow`/`warn`/`deny`/`forbid` 等属性被直接忽略/擦除。
- `include_str!` 的路径来自宏（如 `concat!`、`$name`）被拒绝；包含文件在宏展开前读取。

## 属性速查

| 属性 | 位置 | 作用 / 限制 |
|---|---|---|
| `#![dialect(Rust|Rattle)]` | 模块 | 切换方言（`.rs` 中不能写） |
| `#![total]` / `#![never_panics]` | crate 根 | 设置默认；`#![total(derives)]` 只覆盖标准派生、常量与静态中的闭包 |
| `#[total]` / `#[never_panics]` / `#[unconfined]` | fn、闭包、类型派生 | 语义见契约参考；`#[partial]` 撤销 crate `#![total]` |
| `#[derive(..)]` / `#[derive_where(..)]` | 类型 | 派生标准 Trait；后者不要求参数都满足 Drop 等边界 |
| `#[repr(..)]` | 类型 | 支持 `C`、`transparent`、整型判别式等子集；不支持 packed/C enum/128 位 |
| `#[inline]` / `#[inline(never)]` | fn | 影响优化与调试/追踪探针 |
| `#[may_dangle]` | 类型参数/impl | 放宽析构期间对该参数的借用假设（见借用章节） |
| `#[track_caller]` | fn | 对 `unsafe`/`async`/`asm`/`extern` 与库外 trait 方法无效；宏转发名字时定位可能偏移 |
| `#[unsafe(no_mangle)]` / `#[unsafe(export_name = "..")]` | fn | 导出 C 符号；可替换 libc 符号无警告 |
| `#[rust_path = ".."]` / `#[rust_name = ".."]` | `extern "Rust"` 块/项 | Rust FFI 路径与名字 |
| `#[unsafe(defines(path))]` | `extern "Rattle"` 项/别名 | 提供外部声明函数的实现/类型所有权语义 |
| `#[global_allocator]` | static | 指定全局分配器；程序有且在库中需显式标记 |
| `#[thread_local]` | 本 crate 模块内 static | 初始为零，仅数字/bool/裸指针，命名需 unsafe；线程本地析构规则见标准库 |
| `#[targets("x86_64-linux")]` | crate 根 | 声明支持目标；依赖也必须支持；缺失时目标按 32 位 `usize` 检查 |
| `#[link_name = ".."]` | extern 函数 | C 导入符号重命名 |
| `#[pin]` / `pin` 字段 | 结构体字段/参数 | 固定字段或按位置接收参数；`pin` 字段与 `Unpin`/`Owns` 交互 |
| `#[unsafe(no_mangle)]` 等 | 见 FFI | 导出回调 |
| `#[ignore]` / `#[should_panic(expected="..")]` / `#[test]` | 测试 | 见测试章节 |
| `#[rattlefmt::skip]` | 项 | 格式化器跳过该部分（测试而非证明保证） |
| `#[unsafe(..)]` | 某些属性 | 表示该属性涉及 unsafe 语义（如导出/全局项） |
| `#[allow(..)]` 等 | — | 无 lint，直接擦除 |
| `#[cfg(..)]` | `.rs`/宏调用处 | 假分支在任何 pass 前删除；`cfg(test)` 两种构建都验证 |
| `#[cfg_attr(..)]` | 同上 | 可条件加入属性；多属性会移动同行后续属性列位置；宏规则不能同时写契约和 cfg |

- 方言中原生 `#[derive]` 对 `Drop` 隐式；`PartialEq`/`Ord`/`Hash` 默认是宽松法则版本（见方言章节）。
- `.rs` 文件里的标记不生效/不允许；其 crate 的标记和 trait 的契约仍适用于它。
- `#[unsafe(export_name = "..")]` 等属性会导出符号；证明结论仅覆盖 MIR，不额外验证外部调用方。

## `cfg`、`cfg_attr` 与 `cfg!`

- `.rs` 文件和它调用的宏可用 `cfg`/`cfg_attr`/`cfg!`；普通 Rattle `.rt` 只支持 `cfg(test)`。
- 假 `cfg` 分支在检查/证明前擦除，因此其中的错误不会被报告；`test` 例外：构建会证明测试与非测试两种路径。
- 目标固定：除 `test`、`debug_assertions`、`crate_features` 外其他条件由目标决定，`target_feature` 不成立。
- 规则 `crate_features` 设置 features；`debug_assertions = False` 关闭调试断言（关闭的 `debug_assert!` 仍作为未取分支被检查）。
- `env!` / `option_env!` 只读规则的 `crate_env`，不读编译器环境；`.rs` 与 `.rt` 相同。
- 约束：`cfg` 不能删掉元组的元素；在宏解析片段（如 `$e:expr`）中只能用于 item、field、variant、generic parameter；宏规则不能既写契约又写 `cfg`。
- 没有 `cfg` 条件能添加/删除契约（除 test）；契约可以引用被条件选择的项或宏传入的参数。
- 条件编译选择只在对应构建中验证；改 `crate_features`/`debug_assertions` 后结论只覆盖该选择。

## Edition 与方言设置

`.rs` 文件默认按 edition 2024 处理；可用 `--edition` 或规则的 `crate_edition` 指定 2015/2018/2021（`.rt` 方言模块保持 2024 规则）。旧 edition 的主要可见差异：

- 块尾表达式/`if let` 临时值的析构时机改变；锁 guard 可能更早释放（必须显式指定旧 edition）。
- `paths` 规则不随 edition 变化；闭包只捕获使用字段，其余字段析构时机不同；数组/Box 切片的 `into_iter()`、`$e:expr` 匹配 `_`/`const {..}`、`panic!` 格式串、仅 panic 的闭包类型、`$p:pat` 中 `|`、`c"a"` 词法、2024 prelude（`TryInto`/`IntoFuture`）等细节见上游方言 README。
- 方言设置由模块记录（edition 填默认、方言覆盖）；主要开关：`implicit_drop`、`implicit_unconditional`、`implicit_alias_bounds`、`implicit_twins`、`checked_operations`、`lossy_casts`、`constants_as_methods`、`unsized_syntax`、`loose_comparisons`、`private_in_interfaces`、`resetting_patterns`、`unconfined_by_default`。详细表见[方言、Bazel 与工具参考](dialect-bazel-tooling.md)。
- **2026 edition 全开这些设置**；方言在此基础上打开表列项；普通 Rattle 关闭它们。

## 模块、导入与名称规则

- `mod name;` 与 `mod name { .. }`；模块内子项默认私有，`pub` 可见；`pub use` 重导出；原始模块名/路径按 Rattle 语法。
- `.rt` 中契约可见名字：
  - `specs.name` 只来自 `specs/Lib.antt` 导出；其他规格文件用 `Rattle.CRATE.specs.File` 完整路径并 `ghost { from ... use ... }` 导入。
  - `types` 是编译器生成的类型/常量 AnTT 定义（如 `types.LIMIT`）。
  - `Rattle.CRATE.crate.needs` / `given` 为生成的证明目标与 ghost 参数。
  - prelude 提供常用名字；额外定义需导入。
  - 完整路径不能直接写进条款（如 `std.List.map`）；用 `ghost { from ... use ... }`。
- 一个 `ghost` 块不能导入以库名命名的模块（`text`/`native`/`std` 等），需 `as` 重命名；导入库内路径则允许。
- 命名模块必须有独立文件（只有 `mod _` 可带缩进体）；`pub mod File` 不会让条款能写 `specs.File.x`，需 `pub from File use *` 或 `pub use ... as`。
- `abbrev` 可在证明中展开；`unfoldable` 需从定义文件导入并写 `unfolding NAME`；其他定义对外关闭，应提供 `pub` lemma 或用 `unfold` 规则（按 AnTT 参考）。
- 可见性：普通 Rattle 拒绝公开接口引用私有类型；方言放宽到调用处才报错（见 lookup 章节）。
- 名称查找优先级与歧义规则极多（库额外方法优先、blanket impl、Trait 同名、deref 强制转换等）；完整清单见上游 `tests/dialect/README.md#gotchas-in-lookup`，需要确定方法时写 `Trait::name(&value)`。

## 上游依据

- `rattle/docs/REFERENCE.md`（A crate / Imports / Other rules）。
- `rattle/tests/dialect/README.md`（`.rs` files、Conditions、Older editions、Settings、Limits）。
- `rattle/docs/MACROS.md`（宏与 cfg、模块规则）。
- `rattle/compiler/proving/statements/README.md`（Imports、prelude）。
