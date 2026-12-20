# 并发与锁证明：counter

`tests/programs/counter` 用两个线程、一个带层级的互斥锁和一个原子计数器，证明：两个线程各计数 50 次，最终结果为 200；锁按层级获取因此不会死锁；计数过程不会 panic。它综合展示了并发契约、ghost 状态与手写证明边界。

## 项目结构

```text
counter/
├── BUILD.bazel
├── src/
│   ├── main.rt
│   └── counters.rt
├── specs/
│   ├── Lib.antt
│   └── Counters.antt
└── proofs/
    ├── Invariants.antt
    ├── Main.antt
    ├── Counters.antt
    ├── Counting.antt
    ├── Sync.antt
    ├── Sums.antt
    ├── Guarantee.antt
    └── Lib.antt
```

- `src/main.rt`：`count`、`count_on_two_threads`、`on_new_thread`、`main`；
- `src/counters.rt`：`Share`、`AtomicCounter`、`Tally<Brand>`、`Part<Brand>`、`count_from_zero`；
- `specs/`：计数与份额（share）的数学模型；
- `proofs/`：自动证明与 `Main.antt` 中的手写脚本。

## 源码逐层读

### `count`：循环中同时使用锁和原子

```rust
fn count<Brand>(
    locked: &Mutex<Tally<Brand>, Leveled>,
    atomic: &AtomicCounter,
    shares: (Part<Brand>, Share),
) -> (Part<Brand>, Share)
    requires { specs.AreUnused atomic.now shares }
    ensures { result ≡ specs.counted 50 shares }
    total_if { specs.MayLock locked.now this-call.lock_limit }
    panics_only_if { ⊥ }
{
    let (mut of_locked, mut of_atomic) = shares;
    let mut done = 0;
    while done < 50 {
        let mut guard = locked.lock();
        of_locked = guard.add_one(of_locked);
        guard.unlock();

        of_atomic = atomic.add_one(of_atomic);
        done += 1;
    }
    (of_locked, of_atomic)
}
```

- `shares` 是一对份额：`Part<Brand>` 对应锁内的 `Tally<Brand>`，`Share` 对应 `AtomicCounter`；
- 每次循环先获取带层级的锁，调用 `guard.add_one` 更新计数并返回新份额，然后**显式 `unlock`**；
- 原子计数器也通过 `add_one` 返回新份额；
- `requires { specs.AreUnused atomic.now shares }`：初始份额未使用；
- `ensures { result ≡ specs.counted 50 shares }`：最终两个份额各自记录了 50 次累加；
- `total_if { specs.MayLock locked.now this-call.lock_limit }`：若当前调用允许获取这把锁（层级低于 `lock_limit`），则函数终止且不 panic；
- `panics_only_if { ⊥ }`：不 panic。

### `count_on_two_threads`：创建锁、原子与线程

```rust
fn count_on_two_threads<Brand>(tally: Tally<Brand>, left: Part<Brand>, right: Part<Brand>) -> u32
    requires { specs.AreNewShares (0, 1) left right }
    ensures { result ≡ 200 }
    total_if { 2 < this-call.lock_limit }
    panics_only_if { ⊥ }
{
    let locked = Mutex::with_level(tally);
    let (atomic, atomic_left, atomic_right) = AtomicCounter::new();

    let (first, second) = thread::join(
        || requires { specs.AreUnused atomic.now (left, atomic_left) }
           ensures { result ≡ specs.counted 50 (left, atomic_left) }
           total_if { specs.MayLock locked.now this-call.lock_limit }
        { count(&locked, &atomic, (left, atomic_left)) },
        || requires { specs.AreUnused atomic.now (right, atomic_right) }
           ensures { result ≡ specs.counted 50 (right, atomic_right) }
           total_if { specs.MayLock locked.now this-call.lock_limit }
        { count(&locked, &atomic, (right, atomic_right)) },
    );
    locked.into_inner().total(first.0, second.0) + atomic.total(first.1, second.1)
}
```

要点：

- `Mutex::with_level(tally)` 的锁层级来自 `Invariants.antt`：`with_level-locked-ghosts = record { level = some 0 }`；
- 两个闭包各自带契约，分别把份额交给 `count` 并取回 `counted 50` 的结果；
- `join` 被视为等待线程/获取锁：需要 `2 < this-call.lock_limit`，因为线程本地变量的析构可能获取层级 0 的锁，而 join 要等待这些析构；
- 最后 `locked.into_inner()` 取出 `Tally` 并与两个 `Part` 合并；`atomic.total` 同理；两者相加得到 `50 + 50 + 50 + 50 = 200`？不对——每个计数器各自从两个份额合计 100，两个计数器合计 200；
- `requires { specs.AreNewShares (0, 1) left right }` 说明两个初始份额的名字分别是 0 和 1，这是 `Brand` 幽灵参数提供的数学信息。

### `on_new_thread`：手写证明的边界

```rust
/// Its proof is by hand, since only `spawn`'s rows say that the thread has a level.
fn on_new_thread<T, F>(work: F) -> T
where
    F: FnOnce() -> T + Send + 'static,
    T: Drop + Send + 'static,
    requires { F-FnOnce.pre work tt }
    ensures { F-FnOnce.post work tt result }
    total_if {
        2 < this-call.lock_limit
        × F-FnOnce.call_once-total_if (specs.child_call this-call) work tt
        × ((value : T) → T-Drop.drop-total_if (specs.child_call this-call) value)
    }
    panics_only_if { ... }
{
    thread::spawn(work).join()
}
```

为什么必须手写：

- `thread::spawn` 的契约包含带星号的条款，描述新线程启动后的行为、线程层级与销毁；自动证明不处理这一层；
- 只有 `spawn` 的「行」（rows）说明新线程具有层级，`join` 需要该层级；因此 `proofs/Main.antt` 提供了 `on_new_thread-by_hand : goals.on_new_thread` 的分离逻辑脚本；
- `Main.antt` 使用 `std_contracts.thread-spawn-contract`、`thread-impl-JoinHandle-T-join-contract`、`with_drop`、`invoking` 等引理，处理线程启动、结果传回与销毁；
- `main` 对 `on_new_thread` 的调用则由自动证明完成：检查 `total_if` 条件，包括闭包终止与 `Box<u32>` 的析构终止。

### `main`

```rust
#[total]
fn main() -> u8
    ensures { result ≡ 200 }
{
    // This thread starts one of its own, and its box is freed by another.
    let total = on_new_thread(||
        ensures { result ≡ 200 }
        total_if { 2 < this-call.lock_limit }
    {
        Box::new(counters::count_from_zero())
    });
    *total as u8
}
```

`proofs/Main.antt` 中的 `main` 证明记录：

| 字段 | 含义 |
|---|---|
| `on_new_thread-total-ends` | 证明终止条件：`lock_limit` 足够大、闭包与析构终止 |
| `on_new_thread-total-allowed` | 允许的 panic 条件（这里由 `grind`） |
| `cast-result` | `*total as u8` 的结果仍等于 200（`u32` 到 `u8` 不溢出） |
| `returns` | 最终 `result ≡ 200` |

<figure class="diagram">
  <img src="../images/lock-levels.svg" alt="锁层级图解：堆为层级 0，带层级 Mutex 等待层级为 level+1，join 需等待线程局部析构，counter 要求 2 小于 lock_limit；层级递减使等待图无环">
  <figcaption>图 3-3：锁层级与 <code>this-call.lock_limit</code>。左边是等待层级的台阶，右边对比普通 Mutex 的可能死锁与带层级 total 证明的无环等待。</figcaption>
</figure>

读图时把「层级」理解成**等待顺序的数学刻度**：total 调用只允许等待低于 `this-call.lock_limit` 的资源；每次等待在层级上严格下降，因此不可能出现 A 等 B、B 等 A 的环。`counter` 的 `join` 之所以需要 `2 < lock_limit`，是因为 join 还要等待子线程及线程本地析构（它们可能再获取层级 0 的锁）。

## `Brand` 与幽灵模型

难点不在并发原语，而在如何让契约区分「两个线程各自的贡献」：

- `Mutex<Tally<Brand>, Leveled>` 的契约只知道内容类型，`Tally` 的字段计数是 `u32`，无法直接表达「两个份额」；
- `counters.rt` 引入幽灵类型参数 `Brand`：
  - `Tally<Brand>` 保存 `count` 与 `PhantomData<*mut Brand>`；`Owns` 的 `Value` 为 `Unit`，`definition` 用 `Brand` 的名字描述它拥有什么；
  - `Part<Brand>` 是某线程对 `Tally` 的份额；
  - `Share` 是原子计数器的份额；
  - `AtomicCounter` 的 `Owns::Value` 是 `Names`（两个份额的名字）；
- `Share` 与 `Part` 的 `Owns` 把它们映射为 `Contribution`（含 `name` 与 `count`）；
- `Brand = ()` 时，`count_from_zero` 的证明为 `()` 选定含义，使两个份额名字为 0 与 1，从而满足 `AreNewShares (0, 1)`。

`Owns` 的 `ghost` 成员让契约把物理字段解读为数学对象，这是处理封装并发对象的典型模式。

## 循环不变量

`proofs/Invariants.antt`：

```text
abbrev pub count {𝓁} : (generics : _) → count-given {𝓁, _} generics
count _ = record {
  loop-done = λ now. record {
    turns : ℕ;
    is_done : now.done ≡ pos turns;
    shares : (now.of_locked, now.of_atomic) ≡ counted turns now.args.shares;
    is_within : turns ≤ 50;
  };
  loop-done-measure = λ now. 50 - positive_part now.done;
}

abbrev pub count_on_two_threads {𝓁} : (generics : _) → count_on_two_threads-given {𝓁} generics
count_on_two_threads _ = record { with_level-locked-ghosts = record { level = some 0 } }
```

- `turns` 是已完成轮数的数学表示；`is_done` 说 `now.done` 等于 `pos turns`；
- `shares` 说当前份额等于初始份额经过 `turns` 次累加（`specs.counted`）；
- `is_within : turns ≤ 50` 与循环条件 `done < 50` 配合，保证不会超出；
- `loop-done-measure = 50 - positive_part now.done` 每轮严格递减，证明终止；
- `with_level-locked-ghosts` 给出锁的层级为 `some 0`；这让 `total_if` 的 `MayLock locked.now this-call.lock_limit` 在合适的调用者（`lock_limit > 0`）处成立。

## 证明文件地图

| 文件 | 作用 |
|---|---|
| `Invariants.antt` | 循环不变量、终止度量、锁层级 ghost |
| `Main.antt` | `main` 的证明与 `on_new_thread` 的手写脚本 |
| `Counters.antt` | `AtomicCounter`、`Share`、`Part` 的方法与 `Owns` 引理 |
| `Counting.antt` | `add_one` 与 `specs.counted` 的关系 |
| `Sync.antt` | 锁/原子共享与同步引理 |
| `Sums.antt` | 求和与最终 200 的算术 |
| `Guarantee.antt` | 最终 verdict 声明的自检 |
| `Lib.antt` | 汇总子模块的证明入口 |

（文件职责随版本可能调整；以 `main.rt` 的契约和构建目标为准。）

## 关键经验

1. **并发正确性依赖 ghost 状态**：`Share`、`Part`、`Brand` 在运行时可能只是零大小结构或 `PhantomData`；证明的核心是这些幽灵值的数学关系。
2. **层级同时服务安全与终止性**：`total_if { specs.MayLock locked.now this-call.lock_limit }` 把「允许获取这把锁」写进契约；调用者要证明自己的 `lock_limit` 足够大。
3. **`join` 像获取锁**：线程退出与线程本地析构相关，因此 join 有层级要求；注意 `2 < this-call.lock_limit` 的来源。
4. **`spawn` 的 starred 条款**：线程启动、结果传递与销毁可能需要手写证明；`on_new_thread` 就是例子。
5. **`JoinHandle` 丢弃会 detach**：未等待的线程返回值会被析构；因此 `spawn` 要求 `T: Drop`，且其丢弃需满足终止性才能用于 `total` 代码。
6. **原子操作本身不提供高层语义**：`AtomicU32` 只保证安全；要证明「不丢计数」，必须通过包装类型、`Owns`、幽灵份额与（必要时）手写不变量/行。

## 延伸阅读

- `tests/programs/mutex`：无层级互斥锁的简单示例；
- `tests/programs/dekker`：Dekker 算法的原子与锁证明；
- `tests/programs/levels`：锁层级与复杂契约；
- `tests/programs/by_hand/atomic`：原子不变量的手写证明；
- `tests/programs/keyed`：通道与所有者语义的并发证明；
- `library/std/README.md#threads-and-locks`：线程、锁、Condvar 与线程本地的详细规则。
