# 宏与编译期

Rattle 的宏处于逐步完善阶段，`docs/MACROS.md` 明确标注 **provisional（暂定）**。本章整理当前规则：宏能写哪些契约、哪些不能，以及如何在编译期检查与调试宏。

## 宏可以携带契约

宏的规则可以写出函数子句、ghost 成员、ghost 字段以及 `#[total]` 等标记。例如：

```rust
macro_rules! counters {
    ($($name:ident: $integer:ty, $limit:literal;)*) => {$(
        pub fn $name(count: $integer) -> $integer
            requires { count < $limit }
            ensures { result ≡ count + 1 }
        {
            count + 1
        }
    )*};
}

counters! { next_small: u8, 255; next_large: u16, 65535; }
```

宏生成的契约中，`$limit` 被展开成对应的 AnTT 值，因此证明器能看到真实的界限。

### `$name` 在 AnTT 文本中的规则

AnTT 按书写方式解析宏中的文本，每个 `$name` 是围绕该项的 `let` 绑定的变量：

- 它必须是一个完整名字，两侧有空格；
- 不能出现在 case 的模式中；
- 同名的绑定会遮蔽它；
- 允许的实参类型：

| 实参 | 对应的 AnTT 值 |
|---|---|
| `255`、`0xff` | 对应自然数 `ℕ`（不能有符号或后缀） |
| `true`、`false` | 对应 `Bool` |
| `specs::Order::Less` | crate 的 `specs/` 中的公开项（按模块自身名称） |

- 带隐式参数的项或与构造子同名的项，需要先定义自己的别名；
- 文本不能包含重复（repetition）；
- 注释中的括号必须配对，注释里的 `$name` 也算一次使用。

## 宏不能做什么

以下限制在写宏时要注意：

1. **不能替另一个 crate 写契约**，也不能为一个由宏定义的项写契约；契约必须出现在该 crate 的源码中，或由同一个 crate 的宏在它生成的模块之外写出。
2. **不能把契约写进 `.rs` 文件**。
3. **不能把契约写进一个作为参数传入的项**（函数、impl 等）；derive 可以（除非类型本身也是宏写的）。
4. **不能从调用者接收契约、ghost 代码或 `#[total]` / `#[never_panics]`**；宏参数不能带子句。
5. **不能动态组合标记或透传标记**；规则必须显式写出 `#[name]`。唯一例外是开头带参数的 `#[partial]`。
6. **不能让调用者选择子句种类**。
7. **不能给调用者的 impl 添加 ghost 成员**。
8. **不能在函数体中写契约**（如闭包或 `prove!` 内）。
9. **不能让调用者命名带子句函数的参数**：proved 构建会以 "beside a clause, each parameter must be a name or `_`" 拒绝。宏自己命名的参数在其子句中用普通名字，证明里则显示为 `args.count!`；字段名、类型名与泛型参数名在 AnTT 文本中保持同一含义。

## 方言、设置与宏的交互

- 宏写出的代码使用**调用处模块的设置**：方言里调用一个宏，宏中的算术不产生目标；普通 Rattle 中调用则产生证明义务；依赖方言的宏可以写 `mod m { #![dialect(Rust)] .. }` 内部模块。
- 宏不记录 edition，它写出的内容遵循调用者 edition。若宏的 `$p:pat` 后跟 `|`，会被视为早于 or-pattern 的写法，每个模式在 `|` 处停止。
- `cfg` 不能删除元组元素；在宏解析的片段（如 `$e:expr`）中，它只能用于 item、field、variant 或 generic parameter。
- 宏规则不能同时写契约和 `cfg`；多个 `cfg_attr` 会移动行中后续属性的列位置。
- 在 `.rs` 文件中，`macro_rules!` 写出的内容遵循调用处规则；在 `.rt` 中，`#[cfg(test)]` 只能放在非宏调用项上。

## 查看宏展开

```sh
rattle expand ROOT --crate-name NAME --output FILE
```

- `ROOT` 是 crate 根文件或相应入口，选项与 `interface` 步骤相同；
- 输出中每个展开都带有 `$name` 的值，紧跟在包含它的文本之后；
- 这是调试「宏生成的契约为什么失败」的第一工具：先看展开后实际的契约、标记与类型，再对照证明目标。

## Derive 与辅助属性

- 派生宏可以用 `#[macro_derive(attributes(error))]` 声明它读取的辅助属性名；这些属性写在派生后的类型、变体或字段上，在其他地方没有意义；
- 辅助属性的参数必须能解析为表达式；
- 派生宏能看到类型变体与字段的文档（形如 `#[doc = ".."]`）；类型自身的文档只在 derive 下方以注释形式出现，或位于宏规则之外的源文本中；
- 如果类型有 ghost 字段或文档文本是宏调用，派生宏看不到相应注释；当类型关键字由参数传入或头部含花括号时，规则的注释也可能缺失；
- 内置派生（`Drop`、`Debug`、`PartialEq`、`Ord`、`Hash`、`Clone`、`Default` 等）生成契约与证明；手写 derive 需遵循对应的生成规则与 Trait 法则。

## 带文件的模块

宏可以在 `.rs` 文件中写出 `mod name;`：

- 模块名与 `#[path]` 必须来自调用参数，且路径限制在 crate 根所在目录内；
- 它下面的子模块也会生成；
- 规则中只能写普通的 `mod name;`，用于在包含该规则的文件所在模块中调用；
- 不能放在函数内或宏生成的模块内；
- 如果 `mod $name;` 或带 `#[path]` 的模块引入了一个遮蔽另一个宏的宏，同级调用必须同时适配二者（存在歧义规则）。

## 编译期限额与选项

Rattle 编译器有多个「可能永远不结束」的限额，错误信息会指出可调选项：

| 选项 | 作用 |
|---|---|
| `--max-macro-depth` | 宏展开深度上限（Bazel 中 `--//bazel:max_macro_depth`） |
| `--max-macro-steps` | 宏展开步数上限（约 20 万元素的 `vec![...]` 可能触发，可改用 `Vec::from([..])`） |
| `--max-type-depth` | 类型嵌套深度上限，默认 128 |
| `--max-implied-bounds` | implied bounds 推导上限（唯一已知可能改变 crate 含义的选项：`for<'a>` 边界可能以另一形式陈述，AnTT 通常会以 compiler bug 拒绝跨 crate 调用） |

`rattle --help` 列出全部选项。不同 crate 可以用不同限额，但应保持兼容。

## 编译期常量与宏

- 编译期求值的常量是**执行**而非证明（见[运算与证明义务](../part2/operations.md)）；
- 宏生成的常量/静态变量如果调用其他 crate 的 `const fn` 或依赖其类型布局，需要规则设置 `const_eval = True`；
- 在普通 Rattle 中，常量/静态变量保留运算符与下标证明义务，除静态或标量常量允许生成 NaN；
- 生成大量项时注意编译时间与 AnTT 步数；必要时把大宏拆分为模块或顶层定义，减少单个声明的宏展开规模与证明步骤。

## 宏的测试与调试清单

- [ ] 展开一次，确认生成的契约、ghost 成员与标记符合预期；
- [ ] 参数中的 `$literal`、路径项是否需要 `specs::` 路径或先定义别名？
- [ ] 是否在 `.rs` 文件中误写了契约？
- [ ] 调用处是否不想产生证明义务却用了普通 Rattle 设置？
- [ ] 宏是否依赖调用者命名函数参数？
- [ ] `cfg` 是否用于宏允许的位置？
- [ ] 大规模生成是否触发宏深度/步数上限？
- [ ] 是否为生成项提供了相应的 `specs/` 定义与 `proofs/`（特殊文件 `ForTests` 等）？

## 延伸阅读

- `docs/MACROS.md`：官方宏文档（本章主要来源）；
- `tests/programs/macros`：宏生成的契约与证明；
- `tests/dialect/macros`、`tests/language/macros`：方言与宏交互；
- `bazel/limits.bzl` 与 `rattle --help`：编译期限额。
