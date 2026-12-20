# Rattle 教程

面向实践者的 Rattle 语言与程序验证在线教程，使用 [mdBook](https://rust-lang.github.io/mdBook/) 编写与发布。

- 在线阅读：<https://lispking.github.io/rattle-tutorial/>
- 源码仓库：<https://github.com/lispking/rattle-tutorial>

## 为什么用 mdBook

- 与 Rattle / Rust 生态一致，单个二进制即可构建，无需 Node 工具链。
- 原生支持目录、章节编号、全文搜索、代码高亮和深色主题。
- 生成的 `book/` 是纯静态站点，资源使用相对路径，可直接部署在 GitHub Pages 的项目子路径下。
- 内容就是普通 Markdown（`src/*.md`），审阅、协作和 diff 都很直接。

## 本地预览

需要 mdBook 0.5 或更高版本：

```sh
cargo install mdbook --version 0.5.4 --locked
# 或者使用你系统中的包管理器安装 mdbook

mdbook serve --open
```

构建静态站点：

```sh
mdbook build
```

产物位于 `book/`。

## 发布到 GitHub Pages

仓库已配置 `.github/workflows/deploy.yml`：

1. 推送到 `main` 分支（或手动触发 `workflow_dispatch`）。
2. GitHub Actions 安装 mdBook 0.5.4 并执行 `mdbook build`。
3. 构建产物通过 `actions/deploy-pages` 发布到 GitHub Pages。

首次使用前，请在仓库 **Settings → Pages → Build and deployment** 将 **Source** 设为 **GitHub Actions**。

站点地址为：<https://lispking.github.io/rattle-tutorial/>。`book.toml` 中的 `site-url` 已设置为 `/rattle-tutorial/`，与项目子路径保持一致。

## 目录结构

```text
.
├── book.toml              # mdBook 配置
├── src/
│   ├── SUMMARY.md         # 目录
│   ├── custom.css         # 中文排版与样式微调
│   ├── preface.md         # 前言
│   ├── part1/             # 入门
│   ├── part2/             # 语言基础
│   ├── part3/             # 验证与证明
│   ├── part4/             # 实战
│   └── appendix/          # 附录
└── .github/workflows/     # GitHub Pages 自动发布
```

## 写作约定

- 教程以中文撰写，术语首次出现时保留英文原文。
- Rattle 代码块使用 `rust` 高亮（语法与 Rust 相近），AnTT 规格与证明使用 `text` 高亮。
- 示例与事实主要整理自 Rattle 仓库的 `docs/GUIDE.md`、`docs/REFERENCE.md`、`tests/first_programs/` 与 `tests/programs/README.md`。Rattle 源码示例版权归 Anthropic PBC 所有，遵循 Apache License 2.0。
- Rattle 目前是研究预览版（research preview），语言、契约语法与标准库都可能变化；请以你实际使用的编译器版本为准。

## 许可证

本教程仓库内容遵循 [MIT License](LICENSE)。
