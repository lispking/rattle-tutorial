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

<figure class="diagram">
  <img src="../images/pin-self-ref.svg" alt="动画对比：可移动的 future 内部自引用会因位置变化而悬空；&pin mut 固定地址后自引用保持有效">
  <figcaption>图（动画）：为什么 future 需要 Pin。左侧 future 移动时指向自身字段 <code>copy</code> 的借用会失效（箭头变红）；右侧被 <code>&amp;pin mut</code> 固定后地址不变，自引用始终有效。</figcaption>
</figure>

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

## 更完整的 Pin 规则

理解 Pin 的关键是区分「值本身可以移动」与「值被 pin 后不能移动」：

1. **`Unpin`**：类型不要求固定地址，即使被 pin 也可以移动。大多数普通类型都是 `Unpin`。
2. **pin 字段**：`pin` 字段一旦其容器被 pin，该字段也被 pin。
3. **`&pin mut T`**：
   - 由 `Pin::new` 从 `&mut Unpin` 得到，或由 `Box::pin`、`pin!` 得到；
   - 可以作为 `&mut T` 使用（如果 `T: Unpin`）；
   - 可以被重借用为 `&mut` 用于调用 `Pin` 的方法；
   - 不能移动其值。
4. **`Box::pin` / `pin!`**：
   - `Box::pin(x)` 在堆上固定 `x` 并返回 `PinBox<T>`；
   - `pin!(x)` 把 `x` 移到临时位置并返回 `&pin mut T`；
   - `set` 在固定位置就地丢弃旧值并写入新值，返回旧值。
5. **`&pin const T`**：共享的 pinned 引用，可以强制转换为 `&T`；获取它会让其位置固定。
6. **Pinning 与数组/切片**：对数组的 pinned 可变引用可强制转换为 `&pin mut [T]`；其中元素同样被 pin，通过下标访问。
7. **`Pin` 只是别名**：`Pin<Box<T>>` 是 `PinBox<T>`，`Pin<&mut T>` 是 `&pin mut T`。它们可以指向 `dyn` 并向上转型。`Pin::new` 只能用于 `Unpin` 的值。

`Unpin` 的自动推导有若干例外：

- 如果字段的 `Unpin` impl（或内部类型的 impl）的头部标了 `'static`、重复参数、关联两个生命周期，或者包含函数指针、`dyn`、关联类型，则结构体的 `Unpin` 推导可能不成立；
- 一个有 `pin` 字段且实现 `Owns` 的已验证类型不能同时是 `Unpin`；
- 一个返回 `impl Trait` 的类型只有在明确声明时才是 `Unpin`。

## `Future` 与 `poll` 的契约

在 Rattle 中 future 通过 `&pin mut self` 轮询：

```rust
impl Future for Pause {
    type Output = ();

    fn poll(&pin mut self, _context: &mut Context<'_>) -> Poll<()> {
        if self.is_over {
            return Poll::Ready(());
        }
        self.is_over = true;
        Poll::Pending
    }

    fn finish(pin self) {}
}
```

- `poll` 的契约通常由 Trait 给出；手写 `Future` 时可以选择 `finish`（对应清理）或使用默认空实现；
- 一个 `async fn` 的 future 会被编译器生成；对已经返回 `Ready` 的 future 再次 poll 会 panic；
- `Waker` 的契约有限：`Waker::wake_by_ref` 可能 panic（因为没有约定其 task 的方法），所以不能在要求 `never_panics` 的代码中随意使用；`Pause` 示例是永远 pending 而不唤醒的 future；
- 没有 `poll_fn`、`future::pending` 等函数的契约，因此它们的 panic/终止状态在证明中未知。

<figure class="diagram">
  <img src="../images/async-poll-cancel.svg" alt="动画状态机：take_two 在 poll 1/2 返回 Pending，poll 3 返回 Ready(21) 且 next 为 12；若 poll 2 后丢弃则走取消路径，next 保持 10">
  <figcaption>图 2-4（动画）：以 <code>take_two</code> 为例的轮询与取消状态机。绿色光点是「完成路径」，红色光点是「在 Pending 处丢弃」的取消路径。</figcaption>
</figure>

读图要点：

- **`Pending` 是取消发生的位置**：future 在等待期间可能被丢弃，因此 `canceled { .. }` 必须说明此时哪些状态保持不变；
- **`Ready` 之后不能再 poll**：编译器生成的 future 对已就绪 future 再次 poll 会 panic；
- **pin 保证地址固定**：轮询通过 `&pin mut`，这样跨 `await` 保存的自引用（如 `take_two` 对局部 `copy` 的借用）在移动 future 时不会悬空。

## `async` 块、闭包与取消

### `async` 块

- 可以有与 `async fn` 相同的子句（`tests/programs/blocks`）；
- 捕获规则类似闭包；
- 不能捕获线性值；
- 生命周期只比函数自身类型参数更长；
- 不能跨 `await` 持有线性值。

### `async` 闭包

`async` 闭包返回一个 `async` 块并接受参数。限制：

- 目前不能借出捕获变量；
- 修改捕获变量时为 `FnOnce`；
- `move` 时修改 `Copy` 捕获变量或只读取带析构函数的捕获值有额外限制，除非按 `FnOnce` 传递；
- 不带闭包子句；
- 没有 `AsyncFn` Trait；
- 无法是 `async` 的 `FnMut`/`Fn` 的完整组合。

### 取消契约

`async fn` 可以带：

```rust
async fn take_ticket(next: &mut u8) -> u8
    requires { next.old < 255 }
    ensures { (result ≡ next.old) × (next.new ≡ next.old + 1) }
    canceled { next.new ≡ next.old }
```

`canceled` 表示 future 在返回 `Ready` 之前被丢弃时的保证。`tests/programs/cancel` 演示了：

- 一个 `Pause` future 先返回 `Pending`，再次 poll 时返回 `Ready`；
- `take_ticket` 在第一次 `await` 被中断时，调用者的 `next` 保持不变；
- `take_two` 连续调用两次 `take_ticket`，虽然 future 借用自己内部的 `copy`，但整体取消保证正确；
- `run_for` 手动 poll future 至多 `polls` 次，然后丢弃它。

要证明一个函数在取消路径上安全，需要同时考虑：

- future 丢弃时所有 `&mut` 借用恢复原值，即 `canceled` 子句；
- 被 future 捕获的变量类型与 `Drop` / 线性规则；
- 丢弃 future 可能调用的析构函数是否终止、是否 panic。

## `Send` / `Sync` 与异步代码

对于 future，`Send`/`Sync` 的推导规则近似：

- 一个 future 是 `Send`，如果它的参数是 `Send`，且跨 `await` 持有的所有值都是 `Send`；
- 一个 future 是 `Sync`，若相应值都是 `Sync`；
- 变量只要曾经被借用，就会算作一直存活到作用域结束（非精确生命周期），因此即使 `await` 前已不再使用，也可能影响 `Send`；
- 返回 `impl Trait` 时按真实类型判断，修改函数体可能改变调用方的 `Send` 推导。

如果你需要发送一个 future，却因 `&T` 跨 `await` 持有而失败：

- 确保该 `T: Sync`（共享引用 `&T` 需要 `T: Sync` 才能跨线程）；
- 或改用 `&mut T` 并在 `await` 前完成使用，如 `write((&mut connection).name()).await`；
- 如果只是读取，可考虑显式复制所需值，缩短借用范围。

## 手写 `Future` 的实践建议

1. 尽量用 `async fn` 和 `async` 块生成 future，减少手工状态机；
2. 若手写 `poll`：
   - 用 `is_over` 等状态字段表示进度；
   - 在契约中说明 `poll` 何时返回 `Pending`/`Ready`；
   - 保证状态更新与内存写入对所有线程可见（若需要 `Send`）；
   - 处理 `Waker` 的克隆与唤醒（注意 `Waker` 没有契约，可能需要 `ManuallyDrop` 或其他契约手段）；
3. 注意自引用：future 借用自身字段时，必须用 `&pin mut` 访问该字段；字段应标记 `pin` 或整个值被 pin；
4. 线性值不能存放在 future 中跨 `await`，需要提前消耗或改为 `Drop`；
5. 使用 `#[total]` 标记 `async fn` 时，其含义是「每次 `poll` 结束」，而不是「future 最终完成」；若要证明整体完成，需要在 executor 层写相应契约。

## 检查清单

- [ ] 闭包捕获是否意外捕获整个 `self`？
- [ ] `pin` 字段是否标记，访问是否通过 `&pin mut`？
- [ ] future 是否可能被重复 poll？
- [ ] 取消路径（丢弃未完成的 future）是否保持不变量？是否需要 `canceled` 子句？
- [ ] 是否有线性值跨 `await`？
- [ ] 跨线程发送时，所有跨 `await` 的值是否 `Send`/`Sync`？
- [ ] 手写 `Future` 是否处理了 `Waker` 与 `Pending`？
- [ ] `#[total]` 用在 `async fn` 上的语义是否被正确理解？
