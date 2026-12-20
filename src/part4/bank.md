# 实战二：银行账户

`tests/first_programs/bank` 展示了更接近真实应用的 Rust 方言程序：它有自定义错误类型、`Display` 实现、`Result` 与 `?` 传播，以及与 `Rust` 生态相似的错误处理方式。

## 程序目标

银行维护一组账户，每个账户有编号、所有者和余额（以分为单位）。程序支持：

- 开户：返回新账户编号；
- 按编号可变借用账户；
- 转账：检查目标存在、检查余额充足，然后扣款并入账；
- 打印各账户余额与总金额。

## 关键代码

错误类型使用枚举携带数据，并实现 `Display`：

```rust
#[derive(Debug)]
enum BankError {
    NoSuchAccount(u32),
    InsufficientFunds { needed: u64, available: u64 },
}

impl fmt::Display for BankError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            BankError::NoSuchAccount(id) => write!(f, "no account with id {id}"),
            BankError::InsufficientFunds { needed, available } => {
                write!(f, "needed {} but had {}", dollars(*needed), dollars(*available))
            }
        }
    }
}

impl std::error::Error for BankError {}
```

转账函数先检查目标账户存在，再进行扣款。这个顺序很重要：它避免在后续借用 `self` 时与已经借出的可变引用冲突：

```rust
fn transfer(&mut self, from: u32, to: u32, cents: u64) -> Result<(), BankError> {
    // Make sure the destination exists before taking any money out.
    self.account_mut(to)?;
    let source = self.account_mut(from)?;
    if source.cents < cents {
        return Err(BankError::InsufficientFunds { needed: cents, available: source.cents });
    }
    source.cents -= cents;
    self.account_mut(to)?.cents += cents;
    Ok(())
}
```

完整代码位于 `tests/first_programs/bank/src/main.rt`。

## 运行与输出

```sh
bazel run //tests/first_programs/bank
```

期望输出：

```text
transfer failed: needed 900.00 but had 55.25
transfer failed: no account with id 7
moved 0.05 from #2 to #1
#1 Ines        95.30
#2 Tomas       55.20
total: 150.50
```

程序先成功转账 25.25，然后依次尝试三笔转账：

1. 从 Tomas 转 900.00 给 Ines：余额不足，失败；
2. 从 Ines 转 1.00 给不存在的账户 #7：目标不存在，失败；
3. 从 Tomas 转 0.05 给 Ines：成功。

因此余额变为 Ines 95.30、Tomas 55.20，总金额保持 150.50 不变。

## 验证视角

和词频统计一样，这个程序在方言中被证明内存安全：`Result`、`?`、可变借用、`iter_mut().find(..)` 等都不会造成未定义行为。错误处理逻辑（例如先检查目标再扣款）由程序员保证正确性，验证器并未证明这些业务性质。

如果要把「转账不改变总金额」变成被证明的契约，可以设想一个普通 Rattle 的库函数，例如：

```rust
pub fn transfer(bank: &mut Bank, from: u32, to: u32, cents: u64) -> Result<(), BankError>
    requires { specs.total_cents bank.old ≤ ℕ_MAX }
    ensures { ... }
```

证明时，你需要：

- 在 `specs/` 中定义银行的数学模型（例如账户编号到余额的有限映射，或账户列表）；
- 用 `ghost` 字段或模型说明 `Bank` 在契约中的表示，以及「余额非负」「总金额」等不变量；
- 证明 `transfer` 的每个分支：成功时总金额不变且目标/来源账户更新正确；失败时银行状态不变；
- 处理线性类型：若把 `Bank` 转到普通 Rattle，需要决定哪些类型 `Drop`、哪些需要显式转移所有权；
- 把 IO（打印、`Result` 转换）与纯逻辑分离，给逻辑函数写 `#[total]` 和 `ensures`，`main` 保持 `#[unconfined]`。

这个练习涵盖了几项核心技能：定义 `specs`、写不变量与模型、证明条件分支、在验证与 IO 之间划清边界。仓库的 `tests/programs/vec`（向量增长与终止性）和 `tests/programs/counter`（线程与锁）可以作为下一步的参考。

## 小结

银行示例说明：Rust 方言足以承载真实风格的业务代码并自动获得内存安全证明。当你想进一步证明业务性质时，需要把纯逻辑提取到普通 Rattle 中，建立数学规格与不变量，再让证明器检查。
