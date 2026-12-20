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

## 代码结构与逐段分析

### 错误类型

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

- 枚举携带字段，`Display` 递归调用 `dollars` 格式化；
- `BankError` 在方言中可丢弃；在普通 Rattle 中需要 `#[derive(Drop)]` 或自定义处理；
- 实现 `std::error::Error` 使 `main` 可用 `Result<(), Box<dyn std::error::Error>>` 传播错误。

### 数据结构

```rust
struct Account {
    id: u32,
    owner: String,
    cents: u64,
}

#[derive(Default)]
struct Bank {
    accounts: Vec<Account>,
}

fn dollars(cents: u64) -> String {
    format!("{}.{:02}", cents / 100, cents % 100)
}
```

- `Bank` 用 `Vec<Account>` 保存账户序列；`#[derive(Default)]` 给出初始化；
- `dollars` 把分转换为两位小数的字符串；`cents / 100`、`cents % 100` 不会溢出或除零；
- 普通 Rattle 中 `u64` 的格式化、`String` 的创建、`Vec` 的默认等需要相应的 `Default`/`Display` 契约。

### 开户与查找

```rust
impl Bank {
    fn open(&mut self, owner: &str, cents: u64) -> u32 {
        let id = self.accounts.len() as u32 + 1;
        self.accounts.push(Account { id, owner: owner.to_string(), cents });
        id
    }

    fn account_mut(&mut self, id: u32) -> Result<&mut Account, BankError> {
        self.accounts
            .iter_mut()
            .find(|a| a.id == id)
            .ok_or(BankError::NoSuchAccount(id))
    }
```

注意点：

- `self.accounts.len() as u32 + 1`：方言中 `as` 截断（若账户数超过 `u32::MAX` 会丢失高位），`+ 1` 溢出会安全中止；普通 Rattle 需要证明长度适合 `u32` 且加一不溢出；
- `id` 递增假设没有账户被删除；若要支持删除，需要考虑编号复用/唯一性；
- `account_mut` 借用整个 `accounts` 的可变引用，返回其中一个元素的借用；`ok_or` 构造错误。

### 转账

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

流程与不变量：

1. 先检查目标账户存在（否则直接返回 `NoSuchAccount`，状态不变）；
2. 再获取来源账户；若不存在返回 `NoSuchAccount`（状态不变）；
3. 余额不足返回 `InsufficientFunds`（状态不变）；
4. 扣款 `source.cents -= cents`（此时 `source` 的借用结束，因为后续需要再次可变借用 `self`）；
5. 再次查找目标并加款 `self.account_mut(to)?.cents += cents`；
6. 返回 `Ok(())`。

注意：

- 如果 `from == to`，先扣后加，最终余额不变（中间值减少 `cents`，无下溢因为已检查余额）；若 `cents` 为 0 也无变化；
- `source.cents -= cents` 与 `to.cents += cents` 在方言中会检查溢出（`+=` 溢出中止）；在普通 Rattle 中产生证明义务。需要证明 `to` 的余额加 `cents` 不溢出 `u64`；实际业务可要求总额有上限或使用更大整数/饱和策略；
- 两次 `account_mut(to)` 之间没有其他修改（除了扣款），因此目标存在性保持；证明中要利用这一点。

### `main` 与输出

```rust
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut bank = Bank::default();
    let ines = bank.open("Ines", 12_050);
    let tomas = bank.open("Tomas", 3_000);

    bank.transfer(ines, tomas, 2_525)?;

    for (from, to, cents) in [(tomas, ines, 90_000), (ines, 7, 100), (tomas, ines, 5)] {
        match bank.transfer(from, to, cents) {
            Ok(()) => println!("moved {} from #{from} to #{to}", dollars(cents)),
            Err(e) => println!("transfer failed: {e}"),
        }
    }

    for account in &bank.accounts {
        println!("#{} {:<8} {:>8}", account.id, account.owner, dollars(account.cents));
    }
    let total: u64 = bank.accounts.iter().map(|a| a.cents).sum();
    println!("total: {}", dollars(total));
    Ok(())
}
```

- 第一笔转账用 `?`：若失败（这里不会），`main` 返回错误并打印；
- 后续循环中的三笔转账分别演示余额不足、账户不存在、成功；
- 最后打印所有账户与总额；`sum()` 在方言中检查溢出。

## 运行与预期输出

```sh
bazel run //tests/first_programs/bank
```

```text
transfer failed: needed 900.00 but had 55.25
transfer failed: no account with id 7
moved 0.05 from #2 to #1
#1 Ines        95.30
#2 Tomas       55.20
total: 150.50
```

验证手工计算：

- 初始：Ines 120.50，Tomas 30.00；转 25.25 后：Ines 95.25，Tomas 55.25；
- 从 Tomas 转 900.00：余额不足（55.25），失败；
- 从 Ines 转 1.00 给 #7：目标不存在，失败（且来源未扣款）；
- 从 Tomas 转 0.05 给 Ines：成功 → Ines 95.30，Tomas 55.20；
- 总额 95.30 + 55.20 = 150.50，保持不变。

## 验证给了什么、没给什么

**给了**：`Vec` 借用、`iter_mut().find`、`Result`/`?`、枚举匹配、字符串格式化、整数检查操作等的内存安全；可能的 panic（溢出、下标）是安全中止。

**没给**：

- 业务规约：转账是否保持总金额、金额不足时状态是否不变、账户编号唯一性；
- 无 panic：`len() as u32 + 1`、`cents +=` 等溢出会中止；
- 错误类型/消息的语义；
- 账户顺序/查找行为等。

## 如何把业务性质变成可证明契约

### 定义数学模型

在 `specs/Lib.antt` 中：

- `record Account`（`id : ℕ`、`owner : String`/`List Char`、`cents : ℕ`）；
- `Bank` 可以建模为 `List Account`，或按 id 查找的函数 `lookup : List Account → ℕ → Option Account`；
- 定义 `total_cents : List Account → ℕ`（余额和）；
- 定义 `well_formed`：id 互异、余额非负（在数学模型中 `ℕ` 自动非负，但物理 `u64` 转为 `ℕ` 需要说明）、总额不溢出目标类型；
- `Model` 把 `Bank` 映射到账户列表，`ghost` 字段保存 `well_formed` 等不变量。

### 写契约

- `open`：返回新 id，且新账户加入列表；`id` 递增不溢出、唯一；
- `account_mut`：返回的引用指向 id 匹配的账户；失败时状态不变；
- `transfer`：
  - `requires`：两个 id 都存在（若建模为 `Result`，则不必 require，而是在错分支说明状态不变）、来源余额足够、目标余额加金额不溢出；
  - `ensures`：
    - `Ok` 分支：总金额不变，来源余额减少 `cents`，目标余额增加 `cents`（若 `from == to` 则不改变该账户，或按顺序计算）；
    - 各 `Err` 分支：银行状态等于 `old`，错误携带的参数与失败原因一致；
- `dollars`：`total` 函数，契约可说明 `format!` 的输出（需要 `std` 格式化的契约与整数输出规则）。

### 证明要点

- 按 `transfer` 的分支展开：`account_mut(to)?` 的错误分支状态不变；`account_mut(from)?` 同理；`if source.cents < cents` 分支状态不变；
- 借用顺序：`source` 借用期间不能再次访问 `self`，因此在扣款后释放借用，再查询目标；契约中 `source.new` 与 `bank.new` 的关系需要对应；
- 总额守恒：扣款后总额减 `cents`，入账后总额加 `cents`，需处理 `from == to`（同一账户两次操作）；
- 溢出：`to.cents + cents` 与 `from.cents` 的上界需要前提（例如 `requires { cents ≤ source.cents }` 与目标余额上界，或 `total_cents + cents` 不溢出）；
- 失败路径要证明没有任何账户字段变化：`account_mut` 失败不会修改 `accounts`，`if` 直接 return 也不会；
- 线性/`Drop`：普通 Rattle 中 `Account`/`Bank` 需要 `Drop` 或显式转移；`String` 与 `Vec` 已 `Drop`，派生 `Drop` 可用；
- `main` 保持 unconfined（打印与 `Result` 返回），把纯逻辑放在普通 Rattle 的库函数中验证。

## 练习建议

1. 为 `Bank` 增加 `close`/`deposit` 并说明编号唯一性如何变化；
2. 证明 `transfer` 的 `from == to` 情形（用 `if from == to` 简化或写规格覆盖两种分支）；
3. 将 `total` 计算改为累加循环并写不变量（参考 `sum_all` 练习）；
4. 用 `#[test]` 覆盖错误类型与总计；思考在 `#![total]` 下断言应如何标记。

## 小结

银行示例说明：Rust 方言足以承载真实风格的业务代码并自动获得内存安全证明。当你想进一步证明业务性质时，需要把纯逻辑提取到普通 Rattle 中，建立数学规格与不变量，再让证明器检查。它也是从「只会编译通过的方言程序」过渡到「带功能契约的已验证程序」的好练手场。
