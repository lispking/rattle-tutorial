<p align="center">
  <img src="./assets/banner.svg" alt="Rattle 教程 Banner" width="100%">
</p>

<p align="center">
  <a href="https://lispking.github.io/rattle-tutorial/"><img alt="Online Book" src="https://img.shields.io/badge/📖_在线阅读-lispking.github.io-2563eb?style=for-the-badge"></a>
  <a href="https://github.com/lispking/rattle-tutorial/actions/workflows/deploy.yml"><img alt="Deploy" src="https://img.shields.io/github/actions/workflow/status/lispking/rattle-tutorial/deploy.yml?style=for-the-badge&label=GitHub%20Pages"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/lispking/rattle-tutorial?style=for-the-badge&color=16a34a"></a>
  <a href="https://github.com/anthropics/rattle"><img alt="Upstream Rattle" src="https://img.shields.io/badge/上游-@anthropics/rattle-0f766e?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="mdBook" src="https://img.shields.io/badge/Built%20with-mdBook%200.5.4-38bdf8?style=flat-square">
  <img alt="Language" src="https://img.shields.io/badge/文档语言-简体中文-ef4444?style=flat-square">
  <img alt="GitHub Pages" src="https://img.shields.io/badge/Deploy-GitHub%20Actions-24292e?style=flat-square&logo=githubactions&logoColor=white">
</p>

<p align="center">
  <a href="README.md"><img alt="中文 README" src="https://img.shields.io/badge/README-中文-blue?style=flat-square"></a>
  <a href="README.en.md"><img alt="English README" src="https://img.shields.io/badge/README-English-6b7280?style=flat-square"></a>
</p>

---

# Rattle 教程

**Rattle 教程**是一本面向实践者的 Rattle 语言与程序验证在线教程，使用 [mdBook](https://rust-lang.github.io/mdBook/) 编写，并通过 GitHub Actions 自动发布到 GitHub Pages。

> **在线阅读：** <https://lispking.github.io/rattle-tutorial/>

Rattle 是一门类 Rust 的依赖类型语言：保留 Rust 风格的所有权、借用、Trait、模式匹配与 `async`，同时用 `requires` / `ensures` 契约和 AnTT 证明，把内存安全与功能正确性一路验证到可执行文件。本教程从 Rust 方言入门，逐步深入到契约、证明、标准库、工程实践与大型示例，帮助你读懂并写出可信的 Rattle 程序。

> [!NOTE]
> Rattle 目前是 **research preview**：不提供维护、不接受外部贡献，且尚未经过安全审计，不应用于生产部署或验证不受信任、恶意代码。本教程依据上游仓库的文档与源码整理，语言与契约语法可能随版本演进；遇到差异时以实际编译器输出为准。

## ✨ 特性

- **系统完整的阅读路线**：从「认识 Rattle」「搭建环境」「Rust 方言」到「证明精读」「工程实践」「实战」「附录速查」，覆盖约 40 个章节。
- **忠实于上游源码**：所有契约、证明与示例均整理自 [anthropics/rattle](https://github.com/anthropics/rattle) 仓库，并标注对应源文件路径。
- **不只讲语法，更讲验证**：逐章解释证明义务、证明目标、`known` 事实、tactic、循环不变量、IO 契约、并发与锁证明、IEEE 浮点验证、异步取消与 `unsafe` 手写证明。
- **可实践的工程指南**：crate 布局、Bazel 规则与属性、`core` / `std` 标准库边界、宏与契约、测试与 CI、调试与错误排查、格式化/trace/复查工具。
- **真实案例精读**：`word_frequency`、`bank`、`Vec`、`cancel`、`cat`、`counter`、`quadratic`、`by_hand/slots` 等完整项目剖析。
- **舒适的在线阅读体验**：mdBook 原生全文搜索、章节编号、代码高亮、深浅主题、响应式布局与中文排版优化。
- **双语仓库说明**：提供中文与英文 README，可在顶部一键切换。
- **自动化发布**：推送到 `main` 即通过 GitHub Actions 构建并部署到 GitHub Pages。

## 🚀 在线阅读

访问 **<https://lispking.github.io/rattle-tutorial/>**，按以下顺序阅读即可：

1. **入门**：认识 Rattle → 搭建环境 → Rust 方言 → 第一个契约与证明 → AnTT 快速入门 → 契约记号基础。
2. **语言基础**：所有权、线性类型、运算证明义务、数据类型、泛型与 Trait、闭包/异步/Pin、线程/SIMD、unsafe。
3. **验证与证明**：契约详解、不变量与模型、证明写作、循环与终止性、`cat` / `counter` / `quadratic` 精读、证明策略、可信基础。
4. **工程实践**：crate 与 Bazel 规则、`core` / `std` 标准库、宏、测试、调试、工具链与工作流。
5. **实战精读**：词频统计、银行账户、`Vec`、异步取消、Slots 手写证明、大型示例地图、练习与参考答案。
6. **附录**：Rattle / AnTT / 证明速查、错误信息指南、命令速查、语言限制、术语表、延伸阅读。

## 🔗 上游 Rattle 源码

本教程中的所有 `rattle/...` 路径都指向上游仓库的 `rattle/` 子目录：

```text
https://github.com/anthropics/rattle
```

获取源码并准备构建环境：

```sh
git clone https://github.com/anthropics/rattle.git
cd rattle/rattle
```

上游仓库包含：

| 目录 | 内容 |
|---|---|
| `rattle/` | Rattle 语言：编译器、程序逻辑、标准库、示例与文档 |
| `antt/` | AnTT 证明助手：依赖类型论与证明检查器 |
| `x86-model/` | x86 处理器与 Linux 进程的形式化模型 |

完整的源码安装步骤（系统要求、Bazelisk、`bootstrap.sh`、资源需求、跳过证明的快速构建等）请阅读[教程的「搭建环境」章节](https://lispking.github.io/rattle-tutorial/part1/setup.html)。

## 📚 教程结构

```text
.
├── book.toml                  # mdBook 配置
├── README.md                  # 中文说明（当前文件）
├── README.en.md               # English README
├── assets/
│   └── banner.svg             # 顶部 Banner
├── src/
│   ├── SUMMARY.md             # 全书目录
│   ├── custom.css             # 中文排版样式微调
│   ├── preface.md             # 前言
│   ├── part1/                 # 入门 + AnTT 基础
│   ├── part2/                 # 语言基础
│   ├── part3/                 # 验证与证明（含 cat/counter/quadratic 精读）
│   ├── part4/                 # 工程实践（Bazel、标准库、宏、测试、调试、工具链）
│   ├── part5/                 # 实战精读与练习
│   └── appendix/              # 速查与参考
├── .github/workflows/
│   └── deploy.yml             # GitHub Pages 自动发布
├── .gitignore                 # 详细的分类忽略规则
└── LICENSE                    # MIT License
```

### 内容定位

| 部分 | 你会学到 |
|---|---|
| **入门** | Rattle 的目标与架构、构建方式、Rust 方言、第一个契约与证明、AnTT 语法基础、契约记号 |
| **语言基础** | 所有权、线性 / `Drop` / `Copy`、证明义务、数据结构、泛型与 Trait、Pin/`async`、线程/锁/SIMD、`unsafe` |
| **验证与证明** | 契约全部子句、不变量与模型、证明目标与 tactic、循环不变量、IO / 并发 / 浮点证明精读、可信计算基 |
| **工程实践** | crate 与 Bazel 规则、`core` / `std` 的契约边界、宏、测试与 CI、调试排查、格式化与剖析工具 |
| **实战** | 词频统计、银行账户、`Vec`、异步取消、手写证明与 Slots、示例地图、练习题 |
| **附录** | 三套速查表、错误信息指南、命令速查、限制与 FAQ、术语表、延伸阅读 |

## 🛠 本地开发与预览

需要 [mdBook](https://rust-lang.github.io/mdBook/) **0.5+**（仓库配置固定为 0.5.4）：

```sh
# 方式一：安装 mdBook
cargo install mdbook --version 0.5.4 --locked

# 方式二：使用系统包管理器（如 brew / apt / pacman）

# 启动本地实时预览（默认 http://localhost:3000）
mdbook serve --open

# 构建静态站点到 ./book
mdbook build
```

> 阅读教程本身不需要构建 Rattle 编译器；只有动手运行上游示例时才需要 x86-64 Linux 环境与相应依赖。

### 修改文档

- 章节与导航在 `src/SUMMARY.md` 中维护；
- 正文为普通 Markdown（`src/**/*.md`），中文内容为主，术语首次出现保留英文原文；
- Rattle 代码块使用 `rust` 高亮，AnTT 规格与证明使用 `text` 高亮；
- 修改后可运行 `mdbook build` 确认构建成功，并检查相对链接。

## 🌐 发布到 GitHub Pages

仓库已配置 `.github/workflows/deploy.yml`：

1. 推送到 `main` 分支（或手动触发 `workflow_dispatch`）；
2. GitHub Actions 安装 mdBook 0.5.4 并执行 `mdbook build`；
3. 通过 `actions/upload-pages-artifact` 与 `actions/deploy-pages` 发布 `book/`。

**首次配置：** 在仓库 **Settings → Pages → Build and deployment** 将 **Source** 设为 **GitHub Actions**。

相关依赖固定为当前最新版本：

| 依赖 | 版本 |
|---|---|
| `actions/checkout` | `v7.0.1` |
| `peaceiris/actions-mdbook` | `v2.0.0` |
| mdBook | `0.5.4` |
| `actions/upload-pages-artifact` | `v5.0.1` |
| `actions/deploy-pages` | `v5.0.1` |

`book.toml` 的 `output.html.site-url` 已设置为 `/rattle-tutorial/`，与 GitHub Pages 项目子路径一致。

## 🧭 为什么选择 mdBook

- **轻量且与 Rust 生态一致**：单个二进制即可构建和预览，无 Node 工具链依赖。
- **完整的书籍能力**：章节编号、侧边栏导航、全文搜索、代码高亮、深浅色主题、可折叠目录。
- **GitHub Pages 友好**：构建产物为纯静态站点，资源使用相对路径，直接支持项目子路径部署。
- **纯 Markdown 协作**：内容易于审阅、diff、翻译与自动化检查。

## 🤝 贡献与反馈

- 发现内容错误、失效链接或与上游源码不一致之处：欢迎提交 [Issue](https://github.com/lispking/rattle-tutorial/issues)。
- 提交修改：Fork 仓库，创建 `docs/<topic>` 分支，保持单一主题的提交，并附上清晰的修改说明。
- 引用上游示例时，请遵守上游仓库的许可证与声明。
- 上游 Rattle 本身不接受外部贡献；本仓库仅维护教程内容。

## ⚠️ 免责声明

- 本教程是社区学习资料，**不是** Rattle 官方文档；权威定义请以上游仓库的 `rattle/docs/`、`antt/docs/` 及源码为准。
- Rattle 仍处于研究预览阶段，已验证程序的可信基包含可信前端、AnTT 实现、x86/Linux 形式化模型与环境假设；详见教程的[公理与可信基础](https://lispking.github.io/rattle-tutorial/part3/trust.html)。
- 本教程不构成任何生产环境使用建议。

## 📄 许可证

本教程仓库内容以 [MIT License](LICENSE) 发布。

本教程中整理的 Rattle 示例与引文版权归 Anthropic PBC 所有，遵循 Apache License 2.0；详见上游仓库的 `LICENSE`、`NOTICE` 等文件。

---

<p align="center">
  <sub>用 mdBook 构建 · 由 GitHub Actions 发布 · Made with ❤️ for the Rattle community</sub>
</p>
