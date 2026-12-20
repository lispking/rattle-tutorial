# 实战四：异步取消

`tests/programs/cancel` 展示如何验证手写 `Future`、`async fn`、跨 `await` 的借用、pinning 与取消契约（`canceled`）。它证明了：丢弃一个未完成的 future 不会留下半更新的状态——要么票据被取走，要么完全没取。

## 程序

```rust
//! Dropping a future cancels it, and its `canceled` clause says what holds then.

#![total]

use core::future::Future;
use core::task::{Context, Poll, Waker};

/// Is pending once, and then ready.
#[derive(Drop)]
struct Pause {
    is_over: bool,
}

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

/// Takes the next ticket. Canceling it takes none.
async fn take_ticket(next: &mut u8) -> u8
    requires { next.old < 255 }
    ensures { (result ≡ next.old) × (next.new ≡ next.old + 1) }
    canceled { next.new ≡ next.old }
{
    Pause { is_over: false }.await;

    *next += 1;
    *next - 1
}

/// Takes two tickets or none. The future points into itself, since `take_ticket` borrows `copy`.
async fn take_two(next: &mut u8) -> u8
    requires { next.old < 100 }
    ensures { (result ≡ 2 * next.old + 1) × (next.new ≡ next.old + 2) }
    canceled { next.new ≡ next.old }
{
    let mut copy = *next;
    let first = take_ticket(&mut copy).await;
    let second = take_ticket(&mut copy).await;

    *next = copy;
    first + second
}

/// Polls the future at most `polls` times, and then cancels it.
fn run_for<F: Future + Drop>(mut polls: u32, mut future: F) -> Option<F::Output>
    requires { F-Future.reaches future future Poll.Pending }
    ensures { (last : F) × F-Future.reaches future last (specs.as_poll result) × F-Drop.dropped last }
    total_if { specs.EveryCallEnds F-Future F-Drop this-call future }
    panics_only_if { specs.SomeCallPanics F-Future F-Drop this-call future }
{
    let mut context = Context::from_waker(Waker::noop());

    while polls > 0 {
        if let Poll::Ready(output) = F::poll(&pin mut future, &mut context) {
            return Some(output);
        }
        polls -= 1;
    }
    None
}

/// Whether the future finishes isn't in its contract, so this holds either way.
fn is_all_or_nothing(polls: u32) -> bool
    ensures { result ≡ true }
{
    let mut next = 10;
    match run_for(polls, take_two(&mut next)) {
        Some(sum) => sum == 21 && next == 12,
        None => next == 10,
    }
}

#[total]
fn main() -> u8
    ensures { result ≡ 0 }
{
    // The first is canceled between its two tickets, and the second finishes.
    if is_all_or_nothing(2) && is_all_or_nothing(3) { 0 } else { 1 }
}
```

## 契约逐层解读

### `Pause`：第一步 Pending，第二步 Ready

- 实现 `Future`，`Output = ()`；
- `poll` 通过 `&pin mut self` 访问状态（`is_over`），因此 `Pause` 被 pin 后状态不会移动；
- 第一次 poll：`is_over` 从 `false` 变为 `true`，返回 `Poll::Pending`；
- 第二次 poll：返回 `Poll::Ready(())`；
- `finish(pin self) {}` 声明清理方式（无操作）；`#[derive(Drop)]` 让 `Pause` 可被丢弃；
- 注意 `Waker` 是 `Waker::noop()`，`Pause` 不需要主动唤醒。

### `take_ticket`：有取消保证

```rust
async fn take_ticket(next: &mut u8) -> u8
    requires { next.old < 255 }
    ensures { (result ≡ next.old) × (next.new ≡ next.old + 1) }
    canceled { next.new ≡ next.old }
```

- **正常完成**：先 `await Pause`，然后 `*next += 1`，返回 `*next - 1`（即旧值），所以 `result ≡ next.old` 且 `next.new ≡ next.old + 1`；
- **取消**：如果 future 在 `Pause` 处被丢弃，修改 `*next` 的代码尚未执行，因此 `next.new ≡ next.old`；
- 由于 `next` 是 `&mut u8`，在 `await` 期间它被 future 借用；取消时借用结束，调用者拿回的 `next.new` 保持原值——`canceled` 子句描述了这一点；
- `requires { next.old < 255 }` 保证 `*next += 1` 不溢出；
- `#![total]` 是 crate 级默认：所有函数（包括 `async fn`）要求每次 poll 结束且不 panic；`async fn` 的 `total` 语义是每次 poll 结束，而不是 future 最终完成。

### `take_two`：两次连续取票

```rust
async fn take_two(next: &mut u8) -> u8
    requires { next.old < 100 }
    ensures { (result ≡ 2 * next.old + 1) × (next.new ≡ next.old + 2) }
    canceled { next.new ≡ next.old }
{
    let mut copy = *next;
    let first = take_ticket(&mut copy).await;
    let second = take_ticket(&mut copy).await;

    *next = copy;
    first + second
}
```

- 函数体先把 `*next` 复制到局部 `copy`，两次 `take_ticket` 都借用 `copy`，最后才写回 `*next`；
- `take_ticket` 在 `copy` 上从 `10` 递增到 `11` 再 `12`；返回值分别是 `10` 与 `11`，和为 `21 = 2*10 + 1`；
- **为什么取消保证「要么取两张，要么不取」**：写回 `*next` 发生在两次 `await` 之后；如果在任一 `await`（`Pause`）处丢弃 future，`*next` 没有被写回，保持原值。中间对 `copy` 的修改只在 future 内部，随 future 丢弃；
- 但注意：future 借用自身字段 `copy` 并交给 `take_ticket(&mut copy)`，形成自引用，所以必须被 pin 才能 poll；
- `canceled` 说取消后 `next.new ≡ next.old`；正常完成则返回 `2 * next.old + 1` 且 `next.new ≡ next.old + 2`；
- `requires { next.old < 100 }` 保证两次 `take_ticket` 的 `next.old < 255` 前提都满足（`copy` 最多到 102）。

### `run_for`：手动轮询与取消

```rust
fn run_for<F: Future + Drop>(mut polls: u32, mut future: F) -> Option<F::Output>
    requires { F-Future.reaches future future Poll.Pending }
    ensures { (last : F) × F-Future.reaches future last (specs.as_poll result) × F-Drop.dropped last }
    total_if { specs.EveryCallEnds F-Future F-Drop this-call future }
    panics_only_if { specs.SomeCallPanics F-Future F-Drop this-call future }
{
    let mut context = Context::from_waker(Waker::noop());

    while polls > 0 {
        if let Poll::Ready(output) = F::poll(&pin mut future, &mut context) {
            return Some(output);
        }
        polls -= 1;
    }
    None
}
```

- 接受任意 `F: Future + Drop` 与最多 `polls` 次轮询；
- 不变量（`proofs/Invariants.antt`）：
  ```text
  loop-polls = λ now. generics.F-Future.reaches now.args.future now.future Poll.Pending;
  loop-polls-measure = λ now. now.polls;
  ```
  `reaches` 关系说明当前 future 是初始 future 通过 poll 到达的 pending 状态；度量是剩余 `polls`，每轮减一，证明终止；
- `requires { F-Future.reaches future future Poll.Pending }`：初始 future 处于 pending 起点（需要 `Future` 关系中有相应定义；具体见 `cancel/specs/Lib.antt`）；
- `ensures`：存在最终值 `last`，它由初始 future 经过 poll 到达 `as_poll result` 的状态，并且 `last` 被丢弃（`F-Drop.dropped last`）——`result` 为 `Some(output)` 表示就绪，`None` 表示轮询次数用完时仍 pending，此时 future 被 drop（取消）；
- `total_if { EveryCallEnds ... }`：若每次在 pending 状态的 poll 与最后 drop 都终止，则 `run_for` 终止；`panics_only_if { SomeCallPanics ... }` 类似地组合 panic 条件；
- `Context`/`Waker` 使用 `Waker::noop()`；`Waker` 没有契约，`noop` 不会真的调度；这里只关心同步轮询到 Ready 或取消。

`cancel/specs/Lib.antt` 定义：

- `as_poll : Option T → Poll T`，`None` 为 `Pending`，`Some output` 为 `Ready output`；
- `EveryCallEnds`：对 pending 状态的 poll 终止，并且对最终 `last` 的 drop 终止；
- `SomeCallPanics`：存在一次 pending poll 可能 panic，或最终 drop 可能 panic。

<figure class="diagram">
  <img src="../images/async-poll-cancel.svg" alt="take_two 的轮询与取消状态机：poll 1/2 Pending，poll 3 Ready 返回 21 且 next 为 12；在 poll 2 后丢弃触发 canceled，next 保持 10">
  <figcaption>图 5-1（动画）：结合 <code>run_for</code> 的轮询次数看这张图——<code>polls = 2</code> 在 Pending 处丢弃（红色取消路径），<code>polls = 3</code> 走到 Ready（绿色完成路径）。</figcaption>
</figure>

读图时对照 `is_all_or_nothing` 的两个分支：`Some(sum)` 对应绿色路径的 `sum = 21, next = 12`；`None` 对应红色取消路径的 `next = 10`。两条路径合起来正是 `ensures { result ≡ true }` 要证明的「全有或全无」。

### `is_all_or_nothing`：用轮询次数构造取消场景

```rust
fn is_all_or_nothing(polls: u32) -> bool
    ensures { result ≡ true }
{
    let mut next = 10;
    match run_for(polls, take_two(&mut next)) {
        Some(sum) => sum == 21 && next == 12,
        None => next == 10,
    }
}
```

- `take_two(&mut next)` 被创建为 future，并交给 `run_for`；
- **`polls = 2`**：
  - 第 1 次 poll：`take_two` 进入第一个 `Pause`，`Pause` 首次被 poll 返回 `Pending`，`take_two` 也返回 `Pending`；
  - 第 2 次 poll：`Pause` 再次被 poll 返回 `Ready(())`，第一个 `take_ticket` 完成并把 `copy` 从 10 增到 11；随后 `take_two` 进入第二个 `take_ticket`，其中新的 `Pause` 首次 poll 返回 `Pending`，`take_two` 返回 `Pending`；
  - `polls` 减为 0，`run_for` 返回 `None` 并丢弃 future（取消）。此时 `*next` 尚未写回，仍为 10；`None` 分支检查 `next == 10` 为真；
- **`polls = 3`**：
  - 第 3 次 poll：第二个 `Pause` 返回 `Ready`，第二个 `take_ticket` 完成（`copy` 增到 12，返回 11）；`take_two` 把 `copy` 写回 `*next` 并返回 `first + second = 10 + 11 = 21`；`run_for` 返回 `Some(21)`，`next == 12`；
  - `Some(sum)` 分支检查 `sum == 21 && next == 12` 为真；
- 两种情形下 `is_all_or_nothing` 都返回 `true`：要么两张票据都被取走（`next = 12`，结果 21），要么一张也没取（`next = 10`）。`main` 用 `polls = 2` 与 `polls = 3` 分别覆盖取消与完成路径，返回 0。

### `main`

```rust
#[total]
fn main() -> u8
    ensures { result ≡ 0 }
{
    if is_all_or_nothing(2) && is_all_or_nothing(3) { 0 } else { 1 }
}
```

`main` 是 total 且不做 IO；两个 `polls` 值覆盖取消与完成情形；最终返回 0。

## 规格与证明文件

- `specs/Lib.antt`：`as_poll`、`EveryCallEnds`、`SomeCallPanics` 等定义；
- `proofs/Invariants.antt`：`run_for` 的 `loop-polls` 与 `loop-polls-measure`；
- `proofs/` 的其他文件：`Tickets`、`Callers`、`Guarantee`、`Lib` 等，分别处理 `take_ticket`/`take_two` 的契约、`run_for` 的调用者与最终声明。

## 关键经验

1. **取消契约是异步验证的核心**：`canceled` 描述 future 提前被 drop 时的后置条件；对于修改 `&mut` 的 async 函数，它能证明「要么完成全部修改，要么保持原值」。
2. **自引用 future 需要 pin**：`take_two` 内部借用 `copy` 并 `await`；`run_for` 用 `F::poll(&pin mut future, ...)` 轮询，保证地址固定。
3. **`async fn` 的 `total` 语义**：表示每次 poll 结束，不表示最终完成；整体完成性质通过迭代器/轮询次数与 `ensures`/取消保证表达。
4. **手写 `Future` 要写清理**：`finish(pin self)` 或默认实现；`Drop` 与 poll 的终止/panic 条件应一起进入 `total_if`/`panics_only_if`。
5. **`run_for` 的通用性**：通过 `F-Future.reaches` 关系与 ghost 成员，函数对任意 `F: Future + Drop` 证明；调用者需要提供 `EveryCallEnds` 等组合事实。
6. **`Waker` 无契约**：`Waker::noop()` 适合同步轮询测试；真实 executor 需要处理 waking、panic 与无人唤醒的 future（`Pause` 就是永远不唤醒直到再次 poll 的例子）。
7. **`#![total]` 与 `context`**：`Context`/`Waker` 的构造与调用必须满足全 crate 的 total 要求；`Waker` 方法可能 panic，因此不能在 total 代码中随意调用。

## 延伸阅读

- `tests/programs/blocks`：带契约的 `async` 块；
- `tests/programs/cancel/src/main.rt` 与 `proofs/`；
- `tests/language/futures`：future 的 `Send`、取消与并发测试；
- `library/core/README.md` 中 `Waker`、`Future` 与线程规则；
- `tests/programs/cancel` 中 `Callers.antt`、`Guarantee.antt` 对最终声明的锁定。
