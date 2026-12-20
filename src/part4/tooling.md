# 工具链与工作流

Rattle 仓库除编译器外还提供格式化器、trace/剖析工具、`antt` 命令行与自举复查工具。本章汇总常用工具与日常开发流程。

## 格式化器

```sh
bazel run //tools/format/cli:rattle_format -- FILE..
```

- 使用编译器的解析器；语法树不保留注释、括号与函数体，格式化器通过重新词法分析 span 之间的文本恢复；
- **输出经过验证且证明**：`format` 返回的文本与输入具有相同顺序的 token 与注释（逗号除外）以及相同抽象语法，包含 AnTT 文本、宏规则与参数的全部字节（`specs/Formatting.antt`）；
- 布局规则本身无规格，修改布局无需新证明但保证安全；
- **带 derive 宏的项会原样保留**（derive 能看到语法树中没有的逗号/空格），以及带 `#[rattlefmt::skip]` 的项；这只有测试保证，没有证明；
- 仅测试保证：格式化不会拒绝（refusal）、两次格式化不变；仅在内存不足时 abort，栈不随输入增长。

已知限制：

- 只有解析器知道 AnTT 文本位置，规格把它当 Rattle 切词：AnTT 注释中的 `//` 或孤立 `"` 可能导致文件被拒绝，大量孤立引号可能二次时间；孤立引号后规格可能不再保护后续注释中的空格/逗号；
- 拒绝以 BOM 或 `#!` 开头的文件；
- 注释保留回车，含 `\r` 的文件会得到混合行尾；
- 不排序/合并 import，不修剪注释末尾，不布局 AnTT 文本/宏参数/函数体内项后空格；不以 `;` 结尾的成员/常量之间不加空行，任意宽度数字/字符数组会紧凑排；枚举变体逐个换行，长属性会拆行。

日常建议：

- 编辑后运行格式化器并 review diff；
- 对 `#[rattlefmt::skip]`/derive 项保留手写格式；
- 把格式化检查纳入 CI（对关键文件）；注意其证明覆盖的边界。

## Tracer

tracer 展示每个线程做了什么、等待了什么。它向可执行文件**副本**插入探针，无需重新构建源程序，也不改变原程序；**没有定理覆盖该副本**。

```sh
tracer instrument build/rattle traced /dev/shm/trace tools/tracer/probes/compiler.txt
chmod +x traced
./traced build ...                    # 每次运行覆盖 /dev/shm/trace
tracer report /dev/shm/trace
tracer json /dev/shm/trace > trace.json
```

- 命令目标 `//tools/tracer`；
- `report` 打印每张表 26 行，或路径后的数字决定行数；`json` 输出 Trace Event Format，可用于 `chrome://tracing` 等查看器，忽略小于 10 微秒（或参数指定）的区域；
- **报告列**：`wall`（阶段占运行时间份额，按时段在忙碌线程间分摊）、`threads`（同时忙碌线程数）、`alone`（仅自己运行的时间）、`busy`（线程累计忙碌）、`cpu`（Linux 实际运行时间；小于 `busy` 说明被抢占/系统调用/缺页）、`kernel`（系统调用时间）、`locks`（等待已被占用的 Mutex 时间）、`faults`（无需磁盘的缺页，多为首次触碰）；
- 报告还包括每线程时间线与**最长因果链**：从运行结束向前追溯，每次等待切换到结束等待的线程；继续等待锁或直接转下一任务的线程保留在同一链上；`from` 表示该部分首次加入链的时间；
- 区域（zone）的 `total` 包含子区域，`own` 不包含；堆表显示每阶段分配的块数与全程峰值 `live`（多线程下为粗略值，因为分配/计数以其线程最后区域为时间点）；
- 探针表每行 `KIND PATTERN [WORD] [as NAME]`：`PATTERN` 是 `nm` 打印的函数名（去掉副本的 `#` 与 hash），`*` 通配；`WORD` 是参数寄存器 0..5 之一或 `result`（函数有 zone 时）。同一函数的首个带 zone 的行决定其 zone；
- **探针种类**：`zone`（计时）、`phase`（区域+阶段）、`label`（用 `WORD` 处 `&str` 标记当前及随后开始的内部区域）、`count`/`sum`（计数/累加 `WORD`）、`allocate`/`free`（计入 `WORD` 字节）、`offer`/`join`（按地址关联区域，取最后 offer 的标签）、`task`（区域同时加入阶段，使线程池工作计入调用者）；
- 每个 trace 自动包含 `main`、线程、等待、锁与系统调用；`heap.txt` 增加分配，`compiler.txt` 增加编译器阶段/crate/query/池；
- 代码内标记可用已证明的 `trace` crate：

```rattle
let _zone = trace::zone("parse");
trace::label(path);
trace::count("tokens", count);
```

- **开销（参考）**：`zone`（两次读时钟）约 36 ns/16 B；`sum`/`count`/`allocate`/`free` 约 5 ns/8 B；`phase`/`task`（四次系统调用）约 750 ns/48 B；`trace::zone` 约 55 ns（未追踪 3 ns）/48 B+；
- **限制**：内联调用会漏探针（`instrument` 仅在完全无剩余时提示；可加 `#[inline(never)]` 或手工标记；分配器同理，`heap.txt` 对 baseline 构建完整，对编译器这种逐 crate O3 构建仅覆盖大部分）；错误 `WORD` 给出无意义结果，`label` 可能使副本崩溃；标记不请求 `cpu`/`faults`（计入周围阶段，未结束阶段可能显示 0）；看不到外部代码的线程/等待/系统调用；线程复用栈继续在同行，最多 4095 行/16 GiB；嵌套超过 2008 层不记录，文本截断 64 字节/单词 48 位；副本保有文件描述符，程序不得关闭/替换；核心时钟需一致（Linux 用于自身时满足），事件少时时间可能有 1% 误差；同时运行两份需不同路径的副本。

## 其他工具

仓库 `tools/` 下还有（各自 README 有细节）：

| 工具 | 用途 |
|---|---|
| `frames` | O3 下借助 profile 恢复内联函数名，改善剖析/回溯 |
| `stack-depth` | 分析/控制调用栈深度 |
| `profile` | 剖析与优化相关 |
| `float-constants` | 浮点常量相关辅助 |
| `tracer` | 见上 |
| `format` | 见上 |
| `tracer/probes/*.txt` | 预置探针列表（`heap.txt`、`compiler.txt` 等） |

编译器与逻辑侧工具：

- `rattle --help`：编译器命令行选项总览；
- `rattle build --unproved [--incremental|--watch]`：快速迭代；
- `rattle expand`：宏/方言展开；
- `antt check --allow-holes FILE`、`antt check src`、`antt info FILE:LINE:COL`、`antt type FILE NAME`、`antt nf FILE NAME`、`antt report FILE`：AnTT 检查、信息、范式与报告（见 [AnTT 快速入门](../part1/antt-basics.md)）；
- `antt` 编辑器支持：仓库的 `antt/editors/` 提供 Tree-sitter 语法与 TextMate 语法（`antt.tmLanguage.json`）；AnTT crate `antt-ide` / `antt-lsp` 提供语言服务（具体状态以仓库为准）；
- `tools/` 下的分析辅助脚本，如 `antt_lines.py`、`antt_words.py`、`carry-nat/` 等供研讨/测试使用。

## 自举与复查

- `./bootstrap.sh`：自举构建编译器（hours 级）；
- `./bootstrap.sh build/rattle`：用已有编译器重建（约 45 分钟 / 12 核）；
- `bootstrap/recheck/README.md`：仅用 AnTT 复查后端证明，避免信任 `rattle` 检查自己的证明；
- `bootstrap/README.md`：自举各阶段与信任说明；
- `bazel build @antt_src//:antt`：构建 `antt` 命令；
- `tests/outside`：从独立 Bazel 模块使用 Rattle。

## 编辑器与 LSP

- 仓库中的 `antt/editors/` 提供 AnTT 的语法高亮/编辑器扩展配置；使用前复制到你的编辑器配置目录；
- AnTT 有 `antt-ide` 与 `antt-lsp` crate，可作为语言服务器使用（构建/安装方式见其 crate 配置）；
- Rattle 文件（`.rt`/`.rs`）没有专门的官方 IDE 插件说明，通常依靠 Rust 风格基础高亮；格式化器与命令行检查是主要开发辅助。

## 推荐日常工作流

### 阅读/示例

```sh
git clone https://github.com/anthropics/rattle.git
cd rattle/rattle
bazel run //tests/first_programs/word_frequency
bazel run //tests/programs/cat
bazel test //tests/runner/stack:stack_test
```

### 开发一个 crate

1. 先让程序编译运行：Rust 方言 + `bazel run //PACKAGE:NAME` 或 `--unproved`；
2. 加一个函数契约 + `specs/` 定义；
3. `bazel run //PACKAGE:NAME.dev -- --only FUNCTION` 看目标并写证明；
4. 需要循环时写 `proofs/Invariants.antt`；
5. 完整构建 `bazel build //PACKAGE:NAME` 确认；
6. 运行 `bazel run //tools/format/cli:rattle_format -- <files>` 格式化；
7. `bazel test //PACKAGE:NAME_test` 运行测试；
8. 提交前检查 `verdict.axioms` 与未证明模块。

### 调试性能/并发问题

1. 用 `fuel = 0` 或 baseline 构建保留函数边界；
2. `tracer instrument` 生成副本并设置探针表；
3. 运行 `traced` 后用 `report` / `json` 分析最长因果链、锁等待、系统调用和分配；
4. O3 下用 `tools/frames` 恢复内联名；
5. 记住 trace 副本不受定理覆盖，仅用于诊断。

### 复查验证结论

1. 记录编译器提交/版本、构建选项、公理列表（`NAME.verdict.axioms`）与 FFI/未证明依赖；
2. 需要高可信度时按 `bootstrap/recheck/README.md` 用 AnTT 单独复查后端；
3. 不要与不可信任务共享缓存；在沙箱运行未验证测试。

## 本教程仓库工具链

教程内容本身使用 mdBook 与 GitHub Actions：

```sh
mdbook serve --open      # 本地预览
mdbook build             # 生成 book/
```

CI 固定使用最新依赖：`actions/checkout@v7.0.1`、`peaceiris/actions-mdbook@v2.0.0`（mdBook 0.5.4）、`actions/upload-pages-artifact@v5.0.1`、`actions/deploy-pages@v5.0.1`。推送 `main` 即可发布到 <https://lispking.github.io/rattle-tutorial/>。

## 工作流检查清单

- [ ] 开发时用 `.dev`/`--unproved`，合并前用完整构建与测试；
- [ ] 格式化器运行后 review diff，注意 derive/`skip` 项未重排；
- [ ] trace 副本与原程序隔离，探针 `WORD` 与函数签名一致；
- [ ] 在 CI 中保留退出码、验证日志与公理列表；
- [ ] 高保障需求使用 AnTT 独立复查后端；
- [ ] 教程/文档改动运行 `mdbook build` 并检查相对链接。
