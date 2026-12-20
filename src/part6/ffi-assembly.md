# FFI、ABI 与内联汇编

## 外部函数总览

Rattle 在以下情况与外部代码交互：

1. `extern "C"` 导入 C 函数、导出 C 回调；
2. `extern "Rust"` 调用 Rust 库（通过 rustc 链接）；
3. `extern "Rattle"` 声明由另一个 crate 实现的函数与类型（如全局分配器）；
4. `asm fn` 以内联机器码实现一个 Rattle 函数并证明其契约。

**基本边界**：外部函数契约在已验证程序中被当作**公理**；只有 Bazel/verdict 检查会打印公理列表。含 FFI 的最终可执行文件没有整体定理；外部代码调用 Rattle 库需要 `proved = False`。外部代码不受 Rattle 的借用/所有权/类型规则保护。

## C FFI

### 导入与导出

```rust
unsafe extern "C" {
    fn strlen(text: *const c_char) -> usize;

    #[link_name = "htons"]
    safe fn swap_bytes(value: u16) -> u16;
}

extern "C" fn compare(a: &i32, b: &i32) -> c_int { .. }

unsafe extern "C" {
    fn qsort(all: &mut [i32], size: usize, by: extern "C" fn(&i32, &i32) -> c_int);
}

#[unsafe(no_mangle)]
pub extern "C" fn area(size: Size) -> f64 { .. }
```

- `extern "C"` 块中的函数默认 **unsafe**，标 `safe` 才可安全调用；调用点需 `unsafe` 块（safe 函数除外）。
- 允许的参数/返回类型集合（由测试而非规范保证）：
  - 数字、`bool`、`char`；
  - 裸指针、引用、`NonNull`、`extern "C" fn`，以及其中后三者的 `Option`；
  - `#[repr(C)]` 且无 `align` 的结构体、整数 `repr` 枚举，字段可为上述类型、数组或切片；别 crate 私有字段不检查；
  - 作为字段时允许 `#[repr(transparent)]` 包裹其中一种；字段是别 crate 私有时必须是 `MaybeUninit`。
- `bool` 从外部进入会被掩码处理；枚举不会。外部若在枚举高位留垃圾，导入/回调结果无效且导入公理为假 → 两值交换用 `bool` 或双方 `repr(u32)`。
- 切片参数按 C 的「地址 + 长度」传递；对方也必须用两个参数，不能用结构体（调用约定可能不同）。空切片可为 null，但结构体字段中的切片不可为 null。变参函数需为每组提升后的参数类型分别声明，并用 `link_name`。
- `extern "C" fn` 签名同导入；不能泛化（生命周期除外）；其函数名是指针值，与 C 中同一函数地址不保证相等，不能靠地址识别；它实现不了 `Fn` Trait；按值传参的类型若含泛型参数只能藏在指针后；传闭包给 C 可传 `&mut dyn FnMut` 的地址。

### 回调、导出与进程约束

- `#[unsafe(no_mangle)]` 按原名导出，`#[unsafe(export_name = "..")]` 改名；导出名与 libc 同名（如 `close`）会无警告替换。
- 外部代码不得 unwind/`longjmp` 穿过 Rattle 栈帧（如 `pthread_exit`、取消）；Rattle panic 直接结束进程。
- 导入不可返回两次（`setjmp`/`vfork` 等）；`fork` 后仅调用线程在子进程存活，不能在有其他线程持锁/在分配器中时回到 Rattle 代码；子进程继承忽略的 `SIGPIPE` 与被 `Signals::new` 阻塞的信号（exec 后也保留），需在子进程恢复。
- 外部代码在调用者栈上运行，栈有 guard；可用 `--foreign-stack` / Bazel `foreign_stack` 预留（默认 100 KiB，下限 4,112 字节）；libc 的 `pthread_create`/`exit`/信号处理也在其中；空间不足会踩 guard。`main` 的栈来自 `ulimit -s`；线程栈由 libc 映射，`ulimit -s` 过大会让 spawn 失败。外部代码不得在 `main` 前提高该限制；C 构造函数中调用 Rattle `main` 会 panic。
- 程序获得的是 libc 传入的 argv/env 副本，看不到之后的外部修改。

## Rust FFI

```rust
#[rust_path = "std::string"]
extern "Rust" {
    type String: Drop + Send + Sync;

    #[rust_name = "String::new"]
    fn new_text() -> String;

    #[rust_name = "String::push_str"]
    fn push(to: &mut String, more: &str);
}
```

- `rust_path` 指定 crate/模块；`rust_name` 指定其下项路径。
- `type` 是不透明类型，Rattle 持有 `Box`；只有列出 `Drop`/`Send`/`Sync` 才有这些性质；仅声明它的 crate 的导入能取/还它。
- 参数允许：标量或不透明类型、它们的 `&`/`&mut`、标量切片、`&str`、标量裸指针、由裸指针/标量构成的 `extern "C" fn` 指针；按值传结构体用双方 `extern "C"`。
- 返回允许上述除 `&mut`/不透明类型引用外，另加 `()`/`!`。
- Rust 侧 panic 穿出函数会 abort；Rust 退出码不运行，调用返回前需 flush Rust 标准输出。
- `rattle shims` 为每个导入生成 Rust 函数声明，让 rustc 检查名字、类型、标记与生命周期。

## `extern "Rattle"`（声明由其他 crate 定义）

`extern "Rattle"` 块声明后续 crate 要定义的函数和类型（如 `library/global` 的分配器）。语法暂定、块必须 `unsafe`，函数默认 unsafe（可标 safe）。调用 crate 把契约当假设，只有 verdict 时才验证定义。

- 函数上的 `#[unsafe(defines(path))]`：该函数没有名字，具有声明的签名/边界，证明满足声明契约的每个子句；闭包继承声明契约的标记与 ghost 参数；证明称其 body 为 `low-extern-f`。定义 crate 的 `total`/`never_panics` 只对同一性质或声明 `total_if`/`panics_only_if` 覆盖有效。
- 类型别名上的 `#[unsafe(defines(path))]`：说明类型拥有什么；由声明 crate 的 `specs` 给出 `owned_as` 等含义并证明 `Send`。类型在每个 crate 中是空结构体，不能构造；它 `Send` 但非 `Sync`；已验证 crate 不能为它实现 `Copy`/`Drop`/`Model`/`Owns`；若代码命名它则程序必须定义。
- 类型在 drop 顺序中有位置（高于不使用它的线程本地变量）；其模块函数需要它存活。
- 实现体不能调用使用它的 crate，否则程序无 verdict。

## 构建、链接与验证

- Bazel：有 `extern` 块或调用 C 函数的 crate 及上层二进制在 `cc_deps`/`rust_deps` 中列出库（空列表即可链接 libc/std）；即使仅 `cc_deps` 也用 Rust 工具链与 std 链接（增加数 MB 可信代码）；外部代码链接成 **image**，可静态/动态、PIE/非 PIE：

```sh
rattle imports --crate-name app --output imports.o OBJECTS..
cc imports.o helpers.c -o image
rattle link --unproved --crate-name app --output app --image image OBJECTS..
```

- 对象可经 `#![no_main]` 的 Rust 根与 `rattle shims` 链接；strip 应 strip image（合并后的文件 strip 会破坏）；合并文件保留 image build id。
- 库（无 `main` 的 crate）导出：`rattle_exports`/`rattle_join`；运行/加载 joined 文件而非 image；一个 image 只含一个库（导出其所有 crate 的函数）；库使用 `std` 时要标 `#[global_allocator]`；共享对象需 `-z nodelete` 并保持加载；库最先于同 image 构造器启动，早于它的调用会 panic；库无参数/环境、`SIGPIPE` 保持；共享库各自堆，不能跨库释放；程序结束由 libc `exit`，其他线程可能仍在运行。
- FFI verdict：规则 `axioms = ["app::strlen", "app::ffi::*", "zlib"]`（路径是 crate/函数/模块 `::*`）；有 `cc_deps`/`rust_deps` 的依赖即使无导入也要列路径（构造器会运行）。手工：`rattle verdict --image image --axiom PATH..`，core 定理需 `--sliced`；拒绝未列导入/依赖私有导入；输出每个公理名字、类型与依赖定义，并写 `NAME.axioms`；FFI verdict 不做原子操作降级（外部可能启动线程）。
- 已验证但无 verdict 的情况：`rattle build -O3` 可工作但 `extern "Rattle"` 带 `impl Trait` 参数时无 unproved O3 对象；库/导出/回调在 verdict 中有额外限制（见下）。

### FFI 中的证明规则

- 外部函数可有契约；crate 定理把契约当假设；只有 `unsafe` 块可有子句/`#[total]`/`#[never_panics]`，crate 标记不适用。没有 `requires` 的 safe 外部函数假设任意参数都安全，已验证代码不能调 unsafe 函数；外部函数假设不退出（除非 `#[unconfined]`）；`io` 子句不描述外部代码的 syscall。
- 外部类型的 drop 契约：声明 `type` 时不写 `Drop`，写 `unsafe impl Drop` 且 `drop` 无函数体；可说明结束/panic 但无 `requires`/`ensures`，`specs/Impls.antt` 不能给它成员；无 `Model`/`Owns`；证明只知道列出的 `Send`/`Sync`，不能再加 `unsafe impl`；不可单独 `Sync`。
- 通过 C 函数指针调用目前没有生成证明；proved crate 不能把带 `requires` 的 `extern "C" fn` 指针；`extern "C"` 指针回调用作值使用也有拒绝项。
- Verdict 拒绝：`extern "C" fn` 定义/使用、其指针、`asm fn`；宏生成的外部导入；被 sliced crate 调用的导入；涉及 IO/锁契约的导入；头里含函数指针/`dyn`/带 ghost 参数类型的导入；头触及 `NonNull`/raw ptr/`PhantomData` 以外不变量/`Model`/`Owns`/`dyn` 字段/函数指针/关联类型/空枚举/他 crate 私有字段/`UnsafeCell`；触及 tuple/非 core 无 repr 类型/无 repr core 枚举（即使通过引用）；`Option` 的引用/`NonNull` 例外；core 多数结构体允许仅检查参数（如 `Option<IntoIter<bool>>` 可通过尽管布局外部未知）。
- 它还会拒绝文本检查类问题：转义名、模式中的常量名、仅看似参数的名字、参数名/`result` 出现在模式、`≡`/`≢` 右侧是含 cell/atomic 的路径或 `Some` 包裹（可能漏检某些情况）。
- 外部导出回调 `extern "C" fn` 按普通函数验证，但没人检查外部调用方是否满足 `requires`、类型不变量、浮点默认舍入模式、`Send`/线程归属；引用/裸指针跨线程风险自担。

## 手写公理

公理必须对**每次调用、每次运行、任意线程**成立。外部静态状态上的契约容易为假；把状态放进调用者拥有的结构。没有证明检查导入契约，需像逻辑一样阅读它：

- `p.new` 是借用结束时值；返回借用自 `p` 会推迟 `p.new`。错误例子：
  ```rattle
  safe fn memset(p: &mut u8, c: u32, n: usize) -> &mut u8
      requires { (n ≡ 1) × (c < 256) }
      ensures { p.new ≡ c }; // 假：调用者还能通过 result 写入
  ```
  正确写法：
  ```rattle
  ensures { (result.old ≡ c) × (p.new ≡ result.new) };
  ```
- 接受 raw pointer 且无 starred 子句的导入表示不碰指针；填充缓冲区的函数需要 `&mut` 或 `requires*` 字节权限，否则调用者会误以为 `MaybeUninit` 未被初始化。
- 更多拒绝/允许细节：外部函数不能声明在已验证 crate 函数体内（隐藏假设）；proved 库可创建无子句的 `extern "C" fn` 指针，但带 `requires` 的指针无证明；外部函数 `io` 子句不传递到逻辑；`#[track_caller]` 对外部函数无效。

## 从外部代码调用 Rattle

- 任意线程可调用 Rattle 导出；外部启动的线程在首次调用时获得线程本地变量，线程结束时析构（若进程先退出——如线程调用 exit 或 main 返回——可能不析构）。
- 非 Rattle 栈上的调用会借用默认大小栈（C 协程栈不可嵌套在 Rattle 栈内，会被当作局部数组）；每次调用必须返回同线程，不能 unwind/`longjmp` 穿过，也不能来自信号处理函数。
- 协程若在函数返回后仍持有调用栈并在线程结束析构期间恢复，可能把析构中的线程本地变量暴露给调用；外部启动的线程在析构后的调用行为、Rattle spawn 的线程析构已发生 → 不得使用/持有带析构的线程本地变量（包括默认堆）；线程内存不释放。
- 外部启动线程的析构不等待其间调用的协程？具体限制见上游 FFI README，只在 unproved 构建可出现部分情况。

## 内联汇编：`asm fn`

```rust
#[total]
asm fn add_scaled(to: &mut [u32], from: &[u32], scale: u32)
    requires { length to.old ≡ length from.now }
    ensures { specs.IsScaledSum to.old from.now scale to.new }
    for "x86-64-v3" { specs.in_avx2 }
{
    // 参考实现（Rattle）
}
```

- `asm fn` 是带机器码的普通函数：机器码被证明与参考实现满足同一契约且答案唯一（在前提下）。证明覆盖机器码（当构建处理器能运行它）；未证明构建运行参考实现。
- 写法：
  1. 在 `for "..."` 后的花括号写参考实现；机器码写在 `machine_code [ ... ]` 中并用 `ghost { from RattleAssembly.Mnemonics use ... };` 导入助记符，证明称 `assembly.f-body`；或在 `specs/` 以 `Body` 记法生成代码（`Notation` 接受大小/数字）；目标在前；`Claims` 是 crate 还需证明的其他事实或 `Unit`。
  2. 证明参考实现。
  3. 证明 `Implements`（`f-asm-by_hand`）：给出答案，证契约允许该答案且唯一，并运行代码；参数含 `this-call`、参数、`AreValid`、`requires`。
- `begin`/`run` 计算到下一个 label 的剩余义务；内存访问给 `within area index`、条件跳转给两侧、label 给 `From`（循环为自调用更小度量引理）、`ret` 给保存寄存器/结果/`&mut` 正确性。区域编号：引用按顺序、栈帧、栈上参数；访问需覆盖完整元素。`Proofs/Lanes/Bits/Masks/Filling/Floats` 提供工具；`begin` 给 `IsEntry`，`passes` 提供每个 word/float 事实。
- NaN：代码可计算 NaN；返回 NaN 时契约需固定其 bits，参考实现不能从算术得到；NaN bits 可进整数/分支任意宽度；证明依赖 x86 模型的 NaN 选择（AMD 是假设 N28/N30）；`Proofs/Floats` 关联 IEEE 754 结果。
- 结构体：借用作为地址不复制；字段可为标量、数组、`Simd`、嵌套结构体（不允许 `Mask`）；至少一个字段；多字段需 `#[repr(C)]` 且布局按书写；不能泛型、padding、ghost 字段、`impl Owns`、他 crate 私有字段；证明检查布局；证明看到嵌套字段对，`Simd` 为列表；引用是一个以最窄数类型计的区域；契约必须固定 `&mut` 每 bit，若 `Model` 把 NaN 合一则需在 `requires` 排除或只借用变动字段。
- AVX-512：目标含 `x86-64-v4+...` 时需使用 `zmm`/`k` 或 `WideNotation`；代码在 crate 与程序都声明该 `processor` 时运行，verdict 只在这些处理器（如 VBMI）成立；文件不检查/记录，否则可能 `SIGILL` 如 panic；两边都未声明则运行参考实现且 verdict 说明（`Claims` 必须 `Unit`）；仅一边或程序含 FFI 则无 verdict。
- 调用约定：整数参数 `rdi,rsi,rdx,rcx,r8,r9` 后上栈；切片是地址+长度；浮点在向量寄存器（最多 8 个）；结果在 `rax` 或向量 0；高位任意；需恢复 `rbx,rbp,rsp,r12..r15`；栈帧是 `rsp` 下 1,024 字节；使用 ymm/zmm 后建议 `vzeroupper`（无硬要求但 SSE 性能）。
- 限制：函数 free/total/非泛型（可声明逻辑层级）；参数/返回 ≤64 位标量与借用标量/数组/切片/`Simd`/部分结构体；参考实现只能触碰参数（代码不能做更多）；verdict 拒绝可达 syscall/线程/原子/可写静态/间接调用的参考实现；crate 证明拒绝循环调用；信号处理器会覆盖栈帧，有信号处理器的程序无 verdict；不能 `limited_to` 效果，需在 `specs/Allows.antt` 列 `no_more`（调用者可带 limit）；代码不内联；几千条指令可用，30,000 条 AnTT 可能栈溢出；程序最多约 2,000 个 asm 函数，3,000 条 verdict 超步数；不能调用其他函数、不能越界读切片；无 `push`/`pop`/整数除法；浮点仅 `add/sub/mul/div/fmadd231` 等，无估计指令；无 AES/SHA/ADX；未知标志会给出 `⊥` 目标（仅 `cmp` 设置有符号条件，`js` 不设符号；`shr`/`imul`/`tzcnt` 等后无标志）；常量宽度截断规则；部分指令形式缺失（8/16/32 位如 `cmp al (imm 10)`、`mov al (at rdi 0)`、`lea eax ...`）；AVX-512 仅 512 位；无 constant-time 定义。
- 阅读顺序：`State`/`Machine`/`Calls`/`Body` → `routines`；`Scalar`/`Floats`/`Vector`/`Wide`；`Bytes`/`Forms`/`Encoding`；`Mnemonics`/`Notation`/`WideNotation` 只是名字。

## 上游依据

- `rattle/compiler/backend/abi/ffi/README.md`（完整 FFI 文档）。
- `rattle/docs/REFERENCE.md`（FFI/foreign code 摘要、trusted base）。
- `rattle/logic/assembly/README.md`（`asm fn` 完整文档）。
- `rattle/docs/THREAT_MODEL_DETAILS.md#with-foreign-code`（公理与证明边界）。
