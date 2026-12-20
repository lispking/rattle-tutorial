# 工程实践

这一部分把语言与证明知识落到实际开发流程中：

- 如何组织 crate、编写 Bazel 规则、理解构建产物与验证声明（[Crate 与 Bazel 规则](bazel.md)）；
- `core` 与 `std` 两个标准库到底提供了什么、证明到什么程度（[core 标准库](stdlib-core.md)、[std 标准库](stdlib-std.md)）；
- 宏在契约与证明中能写什么、不能写什么（[宏与编译期](macros.md)）；
- 测试如何被证明、如何运行、如何测试 IO 函数（[测试与 CI](testing.md)）；
- 构建失败时如何读错误、定位目标、调优证明（[调试与错误排查](debugging.md)）；
- 格式化、剖析、trace、复查等工具与日常工作流（[工具链与工作流](tooling.md)）。

这一部分的内容会频繁交叉引用 `rattle/docs/REFERENCE.md`、`library/core/README.md`、`library/std/README.md` 与 `compiler/proving/statements/README.md`。读的时候不必一次记住所有规则，把每章当作需要时的操作手册即可。
