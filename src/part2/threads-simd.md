# 线程、锁与 SIMD

## 线程与锁

Rattle 支持多线程、原子操作、`Mutex` 和 `JoinHandle`。默认的线程语义与 Rust 类似：

- 丢弃 `JoinHandle` 会**分离**（detach）线程，而不是等待它结束；
- `Relaxed` 原子操作实际表现为 acquire 或 release（这是 Rattle 模型的特性）；
- `lock()` 和 `join()` 不需要 `unwrap()`。

### 普通 `Mutex` 与 `Leveled`

普通的 `Mutex` 不需要任何证明，但也可能死锁：

```rust
// 只要求安全，不证明不会死锁
let guard = mutex.lock();
```

要证明无死锁，使用 `Mutex<T, Leveled>`，并给每把锁一个数字层级：

- 锁的层级通过 `Mutex::with_level` 的 ghost 参数给出；
- 证明代码按**从高层级到低层级**的顺序获取锁，并确保每个 guard 都被释放或手动解锁；
- 程序只有在其 `main` 是 `#[total]` 时才被证明无死锁。这样的 `main` 不能读写或做 IO，只能通过退出码输出结果。

层级在 partial 和 async 代码中同样有用：持有一把带层级的锁期间，每次调用都必须是 `total`，因此证明能发现重入同一把锁，或在锁内唤醒/丢弃 `Waker` 等问题。

相关示例：

- `tests/programs/counter`：原子、锁与 `#[total]` 终止性证明；
- `tests/programs/dekker`：Dekker 锁协议；
- `tests/programs/mutex`：普通无层级锁；
- `tests/programs/levels`、`tests/programs/nested`：锁层级与析构中的锁。

## SIMD

`Simd<T, N>` 是一个有 `N` 个 lane 的向量，`N` 是 2 的幂，最大 64。它的运算与标量浮点不同，**运算符不需要证明**：

- 整数 lane 会回绕；
- 移位量对位宽取模；
- 浮点 lane 可能变成任意位模式的 NaN；
- 整数 `/`、`%` 在除数为零时 panic。

契约把向量看作 lane 的列表，每个操作的契约说明它在单个 lane 上的行为。比较产生 `Mask`，其 `bools` 表示哪些 lane 被置位。

### 常用 API 与边界

- `simd_swizzle!` 调用 `swizzle` 或 `shuffle`；如果类型已知且索引是字面量，它是一个整体操作，否则逐 lane 处理。
- `reverse`、旋转、`interleave`、`deinterleave` 在 16 字节（或 lane 宽为 8/16 位的 32 字节）上使用整体操作。
- `swizzle_dyn` 接受向量索引，越界返回 0；`swizzle_dyn_within` 在每个 block 内做同样的处理。
- `strict_add`、`strict_sub` 在 lane 溢出时 panic；`unchecked_` 形式要求没有溢出，因此结果精确。
- `usize` 的 lane 没有类型转换和算术运算。
- 对 lane 数量泛型的代码需要 `LaneCount<N>: SupportedLaneCount`，对 lane 类型泛型的代码需要 `T: Lanes<N>` 以及每个运算符的边界。

相关示例：`tests/programs/quadratic`（浮点与非 NaN 证明）、`tests/library/simd`、`tests/prover/vectors`。

## 小结

普通 `Mutex` 保证安全；要证明无死锁，使用带层级的锁并把 `main` 写成 `#[total]`。`Simd<T, N>` 提供了无需证明的向量运算，其契约以单 lane 行为描述整个向量，使 SIMD 代码也能参与验证。

## 并发模型：三个层次的保证

在 Rattle 中写并发代码，先明确你想获得哪一层保证：

| 层次 | 所需条件 | 得到什么 | 失去什么 |
|---|---|---|---|
| 安全 | 无契约、普通 `Mutex` | 没有数据竞争和未定义行为 | 不保证无死锁 |
| 无死锁 | `Mutex<T, Leveled>` + `#[total] main` | 所有按层级获取的锁不会形成死锁 | `main` 不能做 IO |
| 功能正确 | 锁/线程的 ghost 状态与 `ensures` | 计数、队列、通道内容的正确性 | 证明工作量更大 |

线程的终止依赖公平执行：保证「没有线程被饿死」。`#[total]` 的 `main` 也不能读写或打印；它的结果只能通过退出码表示。

## 锁的层级与 `this-call.lock_limit`

带层级的锁由 `Mutex::with_level` 的 ghost 参数给出数值：

```rust
let locked = Mutex::with_level(tally);
```

`tests/programs/counter` 的 `Invariants.antt` 给出：

```text
with_level-locked-ghosts = record { level = some 0 }
```

规则：

- 获取锁时，层级必须低于当前调用允许的 `this-call.lock_limit`；
- 持有带层级的锁期间，所有调用都必须是 `total`，不能阻塞或做 IO；
- 每个 guard 必须被显式释放（`unlock`）或由函数结束/离开作用域处理；`drop(guard)` 会释放互斥量但留下「债务」，当前函数将无法证明；
- `join` 等待线程也像获取一把锁；只有 `total` 调用启动的线程才有层级，否则只能由 partial 代码 join；
- 线程本地变量的析构可能获取层级为 0 的 `Mutex`，所以 `total` 的 `spawn`/`join` 需要锁上限大于 2；`spawn_detached` 不需要等待，因此无此要求。

`counter` 例子展示了锁与原子的组合：

```rust
while done < 50 {
    let mut guard = locked.lock();
    of_locked = guard.add_one(of_locked);
    guard.unlock();

    of_atomic = atomic.add_one(of_atomic);
    done += 1;
}
```

循环不变量（`proofs/Invariants.antt`）同时追踪：

- `done` 的数学值（`pos turns`）；
- 锁定计数与原子计数之和等于已完成的轮数；
- `turns ≤ 50`，用于证明 `done < 50` 循环会终止；
- 度量 `50 - positive_part now.done` 每次递减。

这既是锁层级证明，也是循环终止与功能正确性的证明。

## 原子操作、线程本地与通道

- **原子操作**：
  - 普通方法如 `load`、`store`、`swap`、`fetch_add`、`compare_exchange` 可以在手写证明中携带不变量（`AtomicInvariant`）；其他方法可能没有证明行；
  - `Relaxed` 在 Rattle 模型中表现为 acquire 或 release；
  - 需要操作顺序或线程已见值时，使用 `history_row` / `accessing` 等步骤；
  - 64 位原子要求 64 位目标；
  - `fetch_and`、`fetch_max` 等可能重试，因此是 partial 的，且结果未使用时性能较差；
  - 使用了不可能的组合（如 `store(x, AcqRel)`）会被拒绝；从变量或常量传入则不会拒绝，运行时只会表现为 release。
- **线程本地（`thread_local!`）**：
  - 普通 `#[thread_local]` 只能在自己 crate 中使用，初始值为零，因此只能装数字、布尔和裸指针；命名它需要 `unsafe`；
  - `thread_local!` 宏的值第一次使用时通过栈初始化，大对象建议放 `Box`；
  - 析构函数必须 `total`，否则目标 `drop_at_exit` 无法证明；
  - 主线程从不析构自己的 thread local，因此放在其中的 `BufWriter` 不会被刷新；
  - `access::thread_local!` 用于受限代码中安全访问。
- **Scoped threads**：
  - dialect 的 `scope` 线程可借用作用域本身；普通 Rattle 的 `Scope` 只有一个生命周期，不能借用作用域自身；
  - 包装 dialect 的 `Scope` 时应写 `'env: 'scope`，否则 `spawn` 可能得不到证明；
  - 作用域结束时未 join 的线程不会被等待；
  - 作用域内的并发切片处理可参考 `examples/chunks` 的 `join` 证明。
- **通道**：
  - 普通 Rattle 没有 `mpsc`；只有方言有 `sync::mpsc`，且它本质是互斥锁保护的队列，连 `try_send`/`try_recv` 也可能短暂等待；
  - 方言通道只证明安全，投递内容由测试或另行规格检查；
  - 自有通道的正确性可以在普通 Rattle 中用 ghost 代数状态证明，例如 `tests/programs/keyed`（含 `keyed/bank`、`keyed/channel`）与 `library/core` 的 `std::algebra`。

## `Mutex` 与 `Condvar` 的更多限制

- `Mutex<T, Leveled>` 没有 `try_` 方法；`Mutex` 的 `Debug` 不显示内部值；
- `lock` 需要第二个类型参数已知（不能是泛型参数），并且 `Mutex::lock` 需要写成 `Mutex::<T>` 以确定类型；
- `lock` 和 `join` 不返回 `Result`（因为 panic 是 abort）；所以 `lock().unwrap()` 作用于返回的值本身（如果它是 `Option`/`Result`），而不是锁；
- `RwLock` 有与 `Mutex` 相同的层级，但 guard 没有 `unlock`；带层级时线程不能同时读两次；
- `Once`、`OnceLock`、`LazyLock`、`Barrier` 没有层级，因此只有 partial 代码能等待它们；
- `Condvar` 没有定时等待；`wait` 要求没有债务的 guard，`wait_while` 不需要；带层级的互斥量使用 `listen`；等待通常是 partial 的，除非有 `Promise` 保证被通知；
- `spawn` 在资源不足时会 abort（像 `Box::new`），`Builder` 返回 `Err`；`JoinHandle` 丢弃会分离线程，因此 `spawn` 要求 `T: Drop` 且丢弃是 total 的。

## SIMD 深入

`Simd<T, N>`：

- `N` 为 2 的幂且 `1 ≤ N ≤ 64`；
- 整数 lane 运算回绕，移位量对位宽取模，整数 `/`、`%` 遇零 panic；
- 浮点 lane 可产生任意位模式的 NaN；
- 比较产生 `Mask`，`mask.bools` 给出置位情况；
- 契约把向量看作 lane 列表，每个运算的契约给出单 lane 行为；Lane 级事实通过 `specs/Lemmas/Numbers/Simd.antt`、`Lanes.antt` 及其 ruleset 提升到整个向量。

几个具体 API 的语义：

| API | 行为 |
|---|---|
| `simd_swizzle!` / `swizzle` / `shuffle` | 类型已知且索引是字面量时为一个整体操作，否则逐 lane；越界索引 panic |
| `reverse`、旋转、`interleave`、`deinterleave` | 在 16 字节（或 lane 宽 8/16 位的 32 字节）上使用整体操作 |
| `swizzle_dyn` | 索引为向量，越界返回 0 |
| `swizzle_dyn_within` | 在每个 lane block 内执行，越界返回 0 |
| `strict_add` / `strict_sub` | lane 溢出时 panic |
| `unchecked_add` 等 | 要求无溢出，结果精确 |
| `usize` lane | 没有类型转换和算术 |
| `extract` | 越界索引 panic |

泛型 lane 代码：

```rust
fn add_lanes<T: Lanes<N>, const N: usize>(a: Simd<T, N>, b: Simd<T, N>) -> Simd<T, N>
where
    LaneCount<N>: SupportedLaneCount,
    T: Add<Output = T>,
{
    a + b
}
```

注意 `SupportedLaneCount` 并不会让证明知道 `1 ≤ N ≤ 64`，因此泛型 lane 代码如果调用可能依赖该范围的方法（如 `mask.any`），需要自己加 `requires` 或选择带契约的方法。

### SIMD 数学函数与精度

- 浮点 SIMD 提供 `exp`、`exp2`、`ln`、`log2`、`log10`、`sin`、`cos` 等逐 lane 方法；
- `exp_faithful` 等带 `faithful` 后缀的方法证明每个 lane 得到真实值附近的两个浮点之一（同一次调用中 lane 间一致）；
- `simd::Elementary` Trait 提供 `powf`、`cbrt`、`hypot`、`tan`、`atan2` 等；
- 标量浮点 `f64` 有 `_nearest`（正确舍入）与 `_almost_nearest`（高精度但非完全正确舍入）方法，证明见 `core/README.md` 与 `specs/Numbers/Elementary.antt`；
- 这些方法的精度、慢路径与性能特性各异；关键数值代码应以具体方法的契约为准，而不是假设「近似于标准库」。

## 并发与 SIMD 的检查清单

- [ ] 要证明无死锁吗？使用 `Leveled` 锁与 `#[total] main`。
- [ ] 锁的获取顺序是否符合从高到低的层级？
- [ ] 每个 guard 是否被显式释放或解锁？
- [ ] `spawn` 的线程是否满足 `Send`、`Drop` 边界？
- [ ] 线程本地变量与析构函数是否满足所需契约？
- [ ] 原子操作的不变量是否写入手写证明（若需要）？
- [ ] SIMD 的 lane 数量是否满足约束？是否需要 `SupportedLaneCount` 之外的证明前提？
- [ ] 浮点 lane 的 NaN 行为是否被契约允许？
- [ ] 随机索引或 swizzle 是否会越界？
