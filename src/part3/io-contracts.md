# IO 契约精读：cat

`tests/programs/cat` 是一个把标准输入复制到标准输出的程序。它证明了：程序只做读输入与写输出；如果输入结束，输出恰好是全部输入；如果失败，最近一次调用以错误结束；并且程序不会 panic。这个例子是学习 IO 契约的最佳入口。

<figure class="diagram">
  <img src="../images/io-log.svg" alt="动画图解：io.old 是调用前日志，每次系统调用被追加形成 io.new；always io 在每次调用后成立；requires/ensures io 与 File claim 描述各自的要求和保证">
  <figcaption>图（动画）：系统调用日志。函数从 <code>io.old</code> 开始，每次调用依次追加到日志，<code>always io</code> 在每次追加后保持；返回时调用者看到 <code>io.new</code>。</figcaption>
</figure>

## 源码与契约

```rust
//! Copies its input to its output. The input may never end.

#![never_panics]

use std::io::{self, Errno};

const INPUT: u32 = 0;
const OUTPUT: u32 = 1;

/// A write may take only some of the bytes.
fn write_all(mut bytes: &[u8]) -> Result<(), Errno>
    requires io { specs.Behind io.old bytes.now × (length bytes.now ≤ 4096) }
    always io { specs.Own specs.Copying io.log }
    ensures io { elim result [ Ok _ ↦ specs.Behind io.new [] | Err _ ↦ specs.HasFailed io.new ] }
{
    while bytes.len() > 0 {
        let written = io::write(OUTPUT, bytes)?;
        bytes = bytes.split_at(written).1;
    }
    Ok(())
}

fn copy() -> Result<(), Errno>
    requires io { specs.Behind io.old [] }
    always io { specs.Own specs.Copying io.log }
    ensures io { elim result [ Ok _ ↦ specs.IsDone io.new | Err _ ↦ specs.HasFailed io.new ] }
{
    let mut buffer = [0; 4096];
    loop {
        let count = io::read(INPUT, &mut buffer)?;
        if count == 0 {
            return Ok(());
        }
        write_all(buffer.split_at(count).0)?;
    }
}

#[never_panics]
fn main() -> u8
    always io { specs.Own specs.Copying io.log }
    ensures { specs.Exits result (specs.all_calls io.log) }
{
    match copy() {
        Ok(()) => 0,
        Err(_) => 1,
    }
}
```

## 三类 IO 子句

| 子句 | 检查点 | 在 cat 中 |
|---|---|---|
| `requires io { .. }` | 调用开始时对调用者的照会历史/当前日志的要求 | `write_all` 要求输入输出关系是 `Behind`，且待写缓冲区不超过 4096 字节 |
| `always io { .. }` | 函数执行的**每一次**系统调用之后都必须成立 | 每步都满足 `Own Copying`：只做自己的调用，且始终是输入前缀复制 |
| `ensures io { .. }` | 函数返回或失败时成立 | `write_all` 成功则无剩余字节；`copy` 成功则读到输入结束且全部写出；`main` 用退出码给结论 |

普通函数契约（`requires` / `ensures`）描述参数与返回值；`io` 子句描述**系统调用轨迹**。`io.old` / `io.new` 是调用前后的日志，`io.log` 是整个程序到目前为止的日志，用于 `always io`。

## 规格：把系统调用变成列表数据

`specs/Lib.antt` 定义（节选）：

```text
abbrev pub is_copying : Exchange → Bool
is_copying call = is_transfer "read" 0 call || is_transfer "write" 1 call

-- It has written all that it has read but `waiting`, and has done nothing else.
abbrev pub Lags : List Exchange → (waiting : List ℕ) → Type 0
Lags calls waiting =
    (all is_copying calls ≡ true) × (bytes_out 1 calls ++ waiting ≡ bytes_in 0 calls)

-- The output is a prefix of the input, and at most one buffer behind.
abbrev pub Copying : List Exchange → Type 0
Copying calls = (waiting : List ℕ) × Lags calls waiting × (length waiting ≤ 4096)

abbrev pub has_succeeded : Exchange → Bool
has_succeeded call = elim call.result [ pos _ ↦ true | negsuc _ ↦ false ]

-- No call has failed either. After a failure, a read can give 0 before the input's end.
abbrev pub Behind : List Exchange → (waiting : List ℕ) → Type 0
Behind calls waiting = Lags calls waiting × (all has_succeeded calls ≡ true)

abbrev pub EndsWith : List Exchange → (Exchange → Type 0) → Type 0
EndsWith calls Holds =
    (earlier : List Exchange) × (last : Exchange) × (earlier ++ [ last ] ≡ calls) × Holds last

abbrev pub HasFailed : List Exchange → Type 0
HasFailed calls =
    EndsWith calls λ last. (is_copying last ≡ true) × (error : ℕ) × (last.result ≡ negsuc error)

-- The input has ended, and the output is all of it.
abbrev pub IsDone : List Exchange → Type 0
IsDone calls =
    EndsWith calls (λ last. (is_transfer "read" 0 last ≡ true) × (last.result ≡ pos 0))
    × Behind calls []

abbrev pub Exits : (status : ℕ) → List Exchange → Type 0
Exits status calls = ((status ≡ 0) × IsDone calls) ⊎ ((status ≡ 1) × HasFailed calls)
```

逐项解释：

- **`Exchange`**：一次系统调用的记录，包含请求名、参数、发送的数据、接收的数据与结果；
- **`is_copying`**：只允许对 fd 0 的 `read` 和对 fd 1 的 `write`；
- **`bytes_in 0 calls` / `bytes_out 1 calls`**：分别汇总所有读入与写出的字节列表；
- **`Lags calls waiting`**：所有写出的字节加剩余 `waiting` 等于所有读入的字节——即输出是输入的前缀，且没有凭空产生或丢失字节；
- **`Copying calls`**：存在 `waiting`，最多 4096 字节；因此任意时刻最多有一个缓冲区尚未写出；
- **`Behind calls waiting`**：在 `Lags` 基础上所有调用都成功（没有错误）；
- **`EndsWith calls Holds`**：把调用列表拆成 `earlier ++ [last]`，并要求最后一次调用满足 `Holds`；
- **`HasFailed calls`**：最后一次调用是复制调用且失败；
- **`IsDone calls`**：最后一次调用是对 fd 0 的成功读且返回 0，并且 `Behind calls []`（无剩余）；
- **`Exits status calls`**：退出码 0 对应 `IsDone`，1 对应 `HasFailed`。

注意这些定义完全在 AnTT 中可计算，因此 `grind_qf` / `omega` / `simp` 可以在证明中展开它们。

## 为什么需要 `write_all` 的循环

`io::write` 可能只写出一部分。如果直接调用一次就返回，程序可能丢数据。`write_all` 的契约与实现共同处理：

```rust
while bytes.len() > 0 {
    let written = io::write(OUTPUT, bytes)?;
    bytes = bytes.split_at(written).1;
}
```

- 调用前的 `requires io` 要求 `length bytes.now ≤ 4096`，这是缓冲区大小；
- `io::write` 的契约保证写出的字节是输入的后缀关系（具体由库规格给出），于是 `Lags` 保持；
- 每次迭代把 `bytes` 缩短为 `drop written bytes`（即 `split_at(written).1`）；
- 退出条件 `bytes.len() == 0` 结合 `Behind io.new bytes.now` 可推出 `Behind io.new []`。

错误路径：`?` 在 `Err` 时直接返回，`was_written` 引理说明：如果 `result` 是 `Err` 而调用前的状态是 `Behind`，那么最后一次调用必然失败，得到 `HasFailed io.new`。

## 证明文件

### `proofs/Invariants.antt`

```text
abbrev pub write_all {𝓁} : write_all-given {𝓁, _}
write_all = record { loop-bytes = λ now. Behind now.io.now now.bytes.now × (length now.bytes.now ≤ 4096) }

abbrev pub copy {𝓁} : copy-given {𝓁, _}
copy = record { loop-count = λ now. Behind now.io.now [] × (length now.buffer ≡ 4096) }
```

- `write_all` 的 `loop-bytes` 不变量直接来自“进入循环时的 `requires io`”；它同时维护前缀关系与缓冲区上限；
- `copy` 的 `loop-count` 不变量维护“没有剩余未写字节”，并要求 `buffer` 长度是 4096，供 `io::read` 的契约使用。

### `proofs/Lib.antt`

每个 `needs` 字段都对应一个具体证明义务：

| 目标字段 | 含义 | 证明思路 |
|---|---|---|
| `loop-bytes-init` | 进入循环时不变量成立 | 来自 `known.requires.io` |
| `write-written-requires` | `io::write` 的前置条件 | `plain = tt`，IO 部分由 `omega` 与不变量 |
| `write-written-always` | 调用后 `always io` 保持 | `own_steps` + `Events.antt` 中的 `write_copies` |
| `returns-in-err-written` | `?` 的错误分支返回 `HasFailed` | `was_written` 给出成功/失败两种情况；成功与 `Err` 分支矛盾，失败分支给 `has_failed` |
| `split_at-bytes-requires` | `split_at(written)` 满足切片前提 | `grind` |
| `loop-bytes-preserved` | 写出后不变量仍成立 | 把 `split_at` 的结果改写为 `drop count waiting`，并验证 `length` 上界 |
| `returns` | 循环退出得到 `Behind io.new []` | 用 `empty_if_no_length` 与不变量 |

`copy` 的证明结构类似：

- `loop-count-init`、`read-count-requires`、`read-count-always`、`returns-in-err-count`、`returns-then-count-eq0`、`write_all-requires`、`returns-in-err-write_all`、`loop-count-preserved`；
- 其中 `read-count-always` 使用 `read_copies`，`write_all-requires` 把 `take count buffer` 与 `split_at` 结果对应起来；
- 读到 0 时使用 `was_read` 证明“之前所有读都成功”且最后一次是成功读 0。

`main` 的证明把 `copy()` 的 `Ok` / `Err` 分支分别映射到 `Exits` 的两个 `⊎` 分支，并用 `only_own` 把 `Own Copying` 传给 `copy` 的结果。

### `proofs/Guarantee.antt`

这个文件确认最终 verdict 的声明确实是期望的 claim：

```text
its_claim : main-guarantee ≡ λ _. record {
  always = AlwaysOfCalls specs.Copying;
  ensures = EndsOfCalls specs.Copying λ status calls. Both (Unit) (specs.Exits status calls);
  may_panic = false;
  total = none;
  detaches = true;
  limit = none;
}
its_claim = refl
```

- `AlwaysOfCalls` 对应 `main` 的 `always io`；
- `EndsOfCalls` 对应 `main` 的 `ensures io`；
- `may_panic = false` 对应 `#![never_panics]`；
- `total = none` 对应程序可能不终止（输入可能永不结束）；
- `detaches = true` 对应不会留下需要 join 的 detached 线程（这里没有线程）。

末尾的 `empty_read` 与 `cannot_stop_there` 还证明：一个返回 0 的 read 若之前没有成功读调用，不能让 `IsDone` 成立，防止规格被空日志意外满足。

## 关键经验

1. **IO 契约由日志驱动**：通过 `io.old` / `io.new` / `io.log` 把系统调用历史变成数据，再用普通 AnTT 列表函数描述性质。
2. **短写必须循环**：`io::write` 不保证写完；契约里写清剩余字节与缓冲区上限。
3. **`?` 的两条路径都要证明**：成功保持/推进不变量，失败说明最后一次调用失败。
4. **循环不变量包含参数约束**：`buffer` 长度、`bytes` 长度上限、未写字节尾随关系。
5. **`Own` 与 `Kept`**：`Own` 说程序只进行自己的调用；打开文件并交给别的函数时使用 `Kept` 等机制。
6. **`never_panics` 会引入额外证明义务**：`split_at` 等调用必须证明其前置条件，保证不会 panic。
7. **`Guarantee.antt` 锁定声明**：大型验证项目可写自检证明，防止契约/标记被意外削弱。

## 延伸阅读

- `tests/programs/cat/vectored`：分散/聚集 IO（`readv` / `writev`），缓冲区数量取决于输入；
- `tests/programs/inputs/echo`、`inputs/variable`：关于程序参数和环境的契约；
- `tests/programs/cp`、`replace`：文件操作、原子重命名与持久化；
- `library/core/README.md#reading-a-contract` 的 IO 记号表；
- `library/std/README.md#io-files-and-the-process`：标准输入输出、错误处理与文件日志的详细规则。
