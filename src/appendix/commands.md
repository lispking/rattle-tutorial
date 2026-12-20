# 命令速查

以下命令以 Rattle 仓库的 `rattle/` 目录为当前目录，除非另有说明。

## 构建编译器

```sh
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh                      # 完整自举
./bootstrap.sh build/rattle         # 用已有编译器增量重建（约 45 分钟 / 12 核）
```

## 运行与测试

```sh
echo hello | bazel run //tests/programs/cat        # 证明并运行程序
bazel test //tests/runner/stack:stack_test         # 运行一个 crate 的 #[test]
bazel run //tests/first_programs/word_frequency    # 运行入门示例
bazel run //tests/first_programs/bank
```

全量测试（建议在沙箱运行，约 90 分钟 + 45 分钟 / 12 核）：

```sh
bazel test --define checked=off //...              # 测试 + 逻辑、标准库、示例证明
bazel test //compiler:proved //compiler:verdicts   # 编译器自身证明
```

## 迭代与未完成证明

```sh
bazel run //PACKAGE:NAME.dev                       # 增量检查变化部分，允许空洞
bazel run //PACKAGE:NAME.dev -- --only PREFIX      # 只检查特定函数
bazel run //PACKAGE:NAME.tests.dev                 # 测试的增量检查
```

在 Bazel 规则中：

```python
rattle_binary(
    name = "program",
    deps = ["@rattle//library/std"],
    proved = False,          # 跳过证明（不做任何保证）
    # o3 = True,             # 优化构建
    # whole_program = True,  # 与 o3 一起，把整个程序作为整体优化
)
```

## 跳过证明的快速构建

```sh
bazel build --output_groups=code //library/{core,os,access,heap,global,alloc,std}
build/rattle build --unproved --crate-name bank --output build/bank \
    --library-crates core,os,access,heap,global,alloc,std \
    $(for c in core os access heap global alloc std; do echo $c=bazel-bin/library/$c/$c.rti; done) \
    bank=tests/first_programs/bank/src/main.rt,core,std
build/bank
```

`rattle build --unproved` 还支持 `--incremental`（交互式重复构建）与 `--watch`（文件变化自动重建）。

## 常用编译器选项

| 选项 | 作用 |
|---|---|
| `--max-type-depth N` | 设置类型嵌套深度上限（默认 128），Bazel 中为 `--//bazel:max_type_depth` |
| `--incremental` | 保持运行，按回车重建变化的可达部分 |
| `--watch` | 文件变化时重建 |
| `--fuel N` | 调低/关闭内联与优化预算；`--fuel 0` 便于调试 |
| `-O3` | 优化构建 |
| `--edition YEAR` | 指定 `.rs` 文件的 Rust edition（2015/2018/2021/2024） |

## 复查与文档工具

```sh
bazel build @antt_src//:antt       # 构建 antt 命令
bazel run @antt_src//:antt         # 用 AnTT 复查后端证明（见 bootstrap/recheck/README.md）
```

本教程仓库（`rattle-tutorial/`）：

```sh
mdbook serve --open                # 本地预览
mdbook build                       # 构建到 book/
```
