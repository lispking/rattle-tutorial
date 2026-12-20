# Unsafe 与手写证明

在 Rattle 中，`unsafe` 不是「关闭验证」的开关。相反，它标记出借用检查器不足以证明的地方，并要求你在程序逻辑中证明其安全性。**`unsafe` 块和普通代码一起被验证**，因此没有外部代码的已验证程序没有未定义行为。

## 什么时候需要 `unsafe`

一些常见场景：

- 通过原始指针访问内存，例如实现自定义容器；
- 在 `Drop` 实现中配合 `#[may_dangle]` 处理悬垂引用；
- 需要向编译器承诺某些指针或内存布局满足不变式；
- 内联汇编 `asm fn`，其中机器码要对照契约验证。

例如 `Vec::at` 的实现里用 `as_ptr().add(index)` 和 `unsafe` 解引用，但它的契约要求调用者证明 `index < length self.now`，并且 `ensures` 说明返回值正确。

## 手写证明

使用原始指针的代码通常需要在**分离逻辑**中手写证明。这比自动生成的证明工作量更大。参考文档中的 `BY_HAND.md` 介绍了完整流程。对于部分安全代码，目前也可能需要手写证明，例如需要证明终止的 `join`。

手写证明的常用工具与库：

- `std::slot::Slot<T>`：一个没有标志位的存储槽，契约把它视为 `Option T`，让部分填充的缓冲区可以用安全代码表达；
- `stack` 示例（`tests/programs/by_hand/slots`）演示了 `Slot`、不变量和 `AreFullIn`、`contents` 等规格；
- `std::cell::Seen<T>`：不占空间的快照，可以保存一个值曾经的状态，供不变量或模型引用；
- `core` 的 `specs/Unsafe/Slot.antt` 等 AnTT 库提供底层规约与引理。

## 外部函数接口（FFI）

调用 C 或其他外部函数时，它的契约被视为**公理**。这意味着：

- 调用方可以假设该函数的契约成立；
- 但没有任何定理覆盖最终生成的可执行文件；
- 如果程序被外部代码调用（例如作为一个库），通常需要在规则中设置 `proved = False`。

有关 FFI 的规则，见编译器 `compiler/backend/abi/ffi/README.md`。

## 内联汇编

`asm fn` 含有机器码，并且要证明它满足自己的契约。`tests/programs/assembly` 和 `tests/programs/asm_identity` 是入门示例，相关逻辑位于 `logic/assembly/README.md`。

## 不可靠的构建缓存

Rattle 的威胁模型提醒：Bazel 或 AnTT 的缓存不要与不受信任的人或任务共享。一个检查结果不能防御恶意的构建文件或伪造的缓存。

下一部分进入验证与证明的细节：如何写完整的契约、不变量、证明和公理声明。
