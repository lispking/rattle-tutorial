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
