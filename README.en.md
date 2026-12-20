<p align="center">
  <img src="./assets/banner.svg" alt="Rattle Tutorial Banner" width="100%">
</p>

<p align="center">
  <a href="https://lispking.github.io/rattle-tutorial/"><img alt="Online Book" src="https://img.shields.io/badge/📖_Read_Online-lispking.github.io-2563eb?style=for-the-badge"></a>
  <a href="https://github.com/lispking/rattle-tutorial/actions/workflows/deploy.yml"><img alt="Deploy" src="https://img.shields.io/github/actions/workflow/status/lispking/rattle-tutorial/deploy.yml?style=for-the-badge&label=GitHub%20Pages"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/lispking/rattle-tutorial?style=for-the-badge&color=16a34a"></a>
  <a href="https://github.com/anthropics/rattle"><img alt="Upstream Rattle" src="https://img.shields.io/badge/Upstream-@anthropics/rattle-0f766e?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="mdBook" src="https://img.shields.io/badge/Built%20with-mdBook%200.5.4-38bdf8?style=flat-square">
  <img alt="Language" src="https://img.shields.io/badge/Docs-简体中文%20%2B%20English-8b5cf6?style=flat-square">
  <img alt="GitHub Pages" src="https://img.shields.io/badge/Deploy-GitHub%20Actions-24292e?style=flat-square&logo=githubactions&logoColor=white">
</p>

<p align="center">
  <a href="README.md"><img alt="中文 README" src="https://img.shields.io/badge/README-中文-6b7280?style=flat-square"></a>
  <a href="README.en.md"><img alt="English README" src="https://img.shields.io/badge/README-English-blue?style=flat-square"></a>
</p>

---

# Rattle Tutorial

**Rattle Tutorial** is a hands-on online book about the Rattle language and program verification. It is written with [mdBook](https://rust-lang.github.io/mdBook/) and automatically deployed to GitHub Pages via GitHub Actions.

> **Read online:** <https://lispking.github.io/rattle-tutorial/>

Rattle is a Rust-like, dependently-typed language. It keeps Rust-style ownership, borrowing, traits, pattern matching and `async`, while adding `requires` / `ensures` contracts and AnTT proofs that carry memory safety and functional correctness all the way down to the executable. This tutorial starts from the Rust dialect, then walks through contracts, proofs, the standard library, engineering workflow and larger worked examples so you can read and write trusted Rattle programs.

> [!NOTE]
> Rattle is a **research preview**: it is not maintained, does not accept contributions, is not security audited, and must not be used in production or to verify untrusted or malicious code. This tutorial is based on the upstream repository's docs and sources; the language and proof syntax may evolve. When in doubt, trust your compiler output.

## ✨ Features

- **A systematic learning path** — from "What is Rattle", setup, and the Rust dialect to proof deep dives, engineering practice, worked examples and quick-reference appendices (about 40 chapters).
- **Grounded in upstream sources** — every contract, proof and example is derived from [anthropics/rattle](https://github.com/anthropics/rattle) with source paths noted.
- **Verification first** — proof obligations, generated goals, `known` facts, tactics, loop invariants, IO contracts, concurrency/lock proofs, IEEE floating-point verification, async cancellation and `unsafe` hand proofs.
- **Practical engineering guidance** — crate layout, Bazel rules and attributes, `core` / `std` contract boundaries, macros, testing and CI, debugging/error triage, formatter/tracer/recheck tools.
- **Real case studies** — full walkthroughs of `word_frequency`, `bank`, `Vec`, `cancel`, `cat`, `counter`, `quadratic`, `by_hand/slots`, and more.
- **Pleasant online reading** — mdBook search, numbered chapters, syntax highlighting, light/dark themes, responsive layout and typography tuned for Chinese readers.
- **Bilingual repository docs** — this English README and `README.md` in Chinese, with one-click switching above.
- **Automated deployment** — pushes to `main` build and publish the book to GitHub Pages.

## 🚀 Read Online

Open **<https://lispking.github.io/rattle-tutorial/>** and follow this route:

1. **Getting started** — What is Rattle → Setup → Rust dialect → First contract and proof → AnTT basics → Contract notation.
2. **Language fundamentals** — Ownership, linear types, proof obligations, data types, generics and traits, closures/async/pinning, threads/SIMD, `unsafe`.
3. **Verification and proofs** — Contract clauses, invariants and models, proof writing, loops/termination, `cat` / `counter` / `quadratic` deep dives, proof strategies, trusted base.
4. **Engineering practice** — Crates and Bazel rules, `core` / `std`, macros, testing, debugging, tooling and workflow.
5. **Case studies** — Word frequency, bank, `Vec`, async cancellation, Slots hand proof, example map, exercises with answers.
6. **Appendices** — Rattle / AnTT / proof cheat sheets, error guide, command cheatsheet, limitations, glossary and further reading.

## 🔗 Upstream Rattle Repository

All paths like `rattle/...` in this tutorial refer to the `rattle/` subdirectory of the upstream repository:

```text
https://github.com/anthropics/rattle
```

Clone and prepare the source:

```sh
git clone https://github.com/anthropics/rattle.git
cd rattle/rattle
```

Layout of the upstream repository:

| Folder | Contents |
|---|---|
| `rattle/` | The Rattle language: compiler, program logic, standard library, examples and docs |
| `antt/` | AnTT, the proof assistant (dependent type theory and proof checker) |
| `x86-model/` | Formal model of x86 processors and Linux processes in Lean and AnTT |

For complete source-build instructions (requirements, Bazelisk, `bootstrap.sh`, resource needs, unproved fast builds), see the online chapter [Setup](https://lispking.github.io/rattle-tutorial/part1/setup.html).

## 📚 Repository Structure

```text
.
├── book.toml                  # mdBook configuration
├── README.md                  # Chinese README
├── README.en.md               # English README (this file)
├── assets/
│   └── banner.svg             # Header banner
├── src/
│   ├── SUMMARY.md             # Book table of contents
│   ├── custom.css             # Typography tweaks
│   ├── preface.md             # Preface
│   ├── part1/                 # Getting started + AnTT basics
│   ├── part2/                 # Language fundamentals
│   ├── part3/                 # Verification and proofs (cat/counter/quadratic)
│   ├── part4/                 # Engineering practice (Bazel, stdlib, macros, testing, debugging, tooling)
│   ├── part5/                 # Case studies and exercises
│   └── appendix/              # Cheat sheets and references
├── .github/workflows/
│   └── deploy.yml             # GitHub Pages deployment
├── .gitignore                 # Detailed categorized ignore rules
└── LICENSE                    # MIT License
```

### What You Will Learn

| Part | Highlights |
|---|---|
| **Getting Started** | Rattle's goals and architecture, build setup, Rust dialect, first contract and proof, AnTT basics, contract notation |
| **Language Fundamentals** | Ownership, linear / `Drop` / `Copy`, proof obligations, data types, generics and traits, Pin/`async`, threads/locks/SIMD, `unsafe` |
| **Verification and Proofs** | All contract clauses, invariants and models, goals and tactics, loop invariants, IO/concurrency/float proofs, trusted computing base |
| **Engineering Practice** | Crates and Bazel rules, `core` / `std` boundaries, macros, tests and CI, debugging, formatter/tracer tools |
| **Case Studies** | Word frequency, bank, `Vec`, async cancellation, hand proofs and Slots, example map, exercises |
| **Appendices** | Three cheat sheets, error guide, commands, limitations and FAQ, glossary, further reading |

## 🛠 Local Development

Requires [mdBook](https://rust-lang.github.io/mdBook/) **0.5+** (pinned to 0.5.4 here):

```sh
# Option 1: install mdBook via Cargo
cargo install mdbook --version 0.5.4 --locked

# Option 2: use your system package manager (brew / apt / pacman)

# Live preview (http://localhost:3000)
mdbook serve --open

# Build static site into ./book
mdbook build
```

> Reading the tutorial does not require building the Rattle compiler. Building upstream examples requires an x86-64 Linux machine with the documented dependencies.

### Editing the Book

- Navigation lives in `src/SUMMARY.md`;
- Chapters are plain Markdown under `src/**/*.md` (primarily Chinese, with English technical terms preserved);
- Rattle code fences use `rust` highlighting; AnTT specs and proofs use `text`;
- Run `mdbook build` after edits and verify relative links.

## 🌐 Publishing to GitHub Pages

The workflow in `.github/workflows/deploy.yml`:

1. Triggers on pushes to `main` or manual `workflow_dispatch`;
2. Installs mdBook 0.5.4 and runs `mdbook build`;
3. Uploads `book/` with `actions/upload-pages-artifact` and deploys via `actions/deploy-pages`.

**First-time setup:** in **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.

Pinned to current latest versions:

| Dependency | Version |
|---|---|
| `actions/checkout` | `v7.0.1` |
| `peaceiris/actions-mdbook` | `v2.0.0` |
| mdBook | `0.5.4` |
| `actions/upload-pages-artifact` | `v5.0.1` |
| `actions/deploy-pages` | `v5.0.1` |

`output.html.site-url` in `book.toml` is set to `/rattle-tutorial/`, matching the GitHub Pages project subpath.

## 🧭 Why mdBook

- **Lightweight and Rust-native** — a single binary builds and previews the book; no Node toolchain required.
- **Complete book features** — numbered chapters, sidebar navigation, full-text search, syntax highlighting, light/dark themes and collapsible sections.
- **GitHub Pages friendly** — pure static output with relative assets that works under a project subpath.
- **Plain Markdown workflow** — easy to review via diffs, translate and validate automatically.

## 🤝 Contributing and Feedback

- Found an error, broken link or mismatch with upstream sources? Open an [Issue](https://github.com/lispking/rattle-tutorial/issues).
- For changes: fork the repo, create a `docs/<topic>` branch, keep commits focused, and explain the rationale clearly.
- When quoting upstream examples, follow the upstream licenses and notices.
- Upstream Rattle itself does not accept external contributions; this repository only maintains tutorial content.

## ⚠️ Disclaimer

- This tutorial is community learning material, **not** official Rattle documentation. The authoritative references are `rattle/docs/`, `antt/docs/` and the source in the upstream repository.
- Rattle is a research preview. Its trusted base includes the trusted front end, the AnTT implementation, the formal x86/Linux model and environmental assumptions. See the online chapter [Trusted Base](https://lispking.github.io/rattle-tutorial/part3/trust.html).
- Nothing here is production advice.

## 📄 License

The contents of this tutorial repository are released under the [MIT License](LICENSE).

Rattle examples and quotations curated in the tutorial are copyright Anthropic PBC and licensed under Apache License 2.0; see the upstream repository's `LICENSE` and `NOTICE` files.

---

<p align="center">
  <sub>Built with mdBook · Deployed by GitHub Actions · Made with ❤️ for the Rattle community</sub>
</p>
