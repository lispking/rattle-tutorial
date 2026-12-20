# 闭包、异步与 Pin

## 闭包

闭包本身可以拥有契约。契约写在返回类型之后、函数体之前：

```rust
let next = |n: u8| -> u8
    requires { n < 9 }
    ensures { result ≡ n + 1 }
{ n + 1 };
```

调用一个 `F: Fn(u8)` 时，调用者需要证明闭包自己的 `requires`，除非边界里带有 `Unconditional`。闭包也可以有自己的标记，例如让它可以 panic：`|it| panics_only_if { ⊤ } { check(it) }`。

闭包捕获规则与 Rust 相似，但在借用细节上有一些差异。例如，在 `&self` 方法里写 `|n| &self.text[..n]` 会捕获整个 `*self`，可能导致生命周期或 `Send` 问题；先用 `let text = self.text;` 可以避免。

## Pinning 是语言的一部分

与 Rust 把 `Pin` 放在标准库中不同，Rattle 的 pinning 是语言内置的：

- 一个 future 通过 `&pin mut` 引用轮询；
- 被 pin 的值的字段，如果标记了 `pin`，也会处于 pinned 状态；
- `Pin<&mut T>` 是 `&pin mut T` 的别名，`Pin<Box<T>>` 是 `PinBox<T>` 的别名；
- `Box::pin` 在堆上固定值，`pin!` 把值移动到临时位置并返回 `&pin mut`；
- `&pin const T` 是共享的 pinned 引用，可以强制转换为 `&T`；在契约中，它指向的值通过 `x.reference.now` 访问。

一个 pin 参数会「就地」接收实参，所以实参本身可能已经被 pin。带 pin 参数的 `async fn` 会返回线性 future，只能按名称调用；如果作为值使用，实参按值传入，其 `impl Trait` 返回值需要 `use<>`。

## `async` 与 `async` 块

`async` 块可以拥有与 `async fn` 相同的契约子句。例如，`tests/programs/blocks` 展示了一个带子句的 `async` 块。规则要点：

- 线性值不能跨越 `await` 存活，因为 future 可能在那里被丢弃。
- 重复轮询一个已经就绪的 `async fn` future 会 panic。
- `#[total]` 用在 `async fn` 上时表示「每次 poll 都会结束」，而不是「future 最终完成」。
- 一个 future 是 `Send` 或 `Sync` 取决于它的参数，以及它跨 `await` 持有的所有值；但该检查不追踪生命周期。
- `async` 块像闭包一样捕获变量；它不能捕获线性值，并且其生命周期只比其函数类型参数活得久。
- 没有生成器（generator）。

`async` 闭包限制更多：它返回一个 `async` 块，目前不能借出捕获变量；没有 `AsyncFn`；也不能带契约子句。一个修改捕获变量的 `async` 闭包是 `FnOnce`；`move` 时若只读带析构函数的捕获变量且只按 `FnOnce` 传递，也有相应限制。

取消也有契约：`async fn` 可以使用 `canceled { .. }` 说明 future 在就绪前被丢弃时保持不变式。仓库中的 `tests/programs/cancel` 演示了 `async`、跨 `await` 的借用、pinning 与取消。

## 相关文件

- 带子句的 `async` 块：`tests/programs/blocks`
- 取消与异步借用：`tests/programs/cancel`
- 并发 future 与 `Send`：`tests/language/futures`

下一章介绍线程、锁与 SIMD。
