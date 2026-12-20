# 实战三：Vec 实现

`tests/programs/vec` 用普通 Rattle 实现了一个可增长的 `Vec<T>`，没有借用标准库的 `Vec`。它展示了泛型、`unsafe` 原始指针、所有权模型、`Drop`/`Clone` 的终止性契约以及跨 crate 递归证明。`tests/programs/vec` 本身包含两个 crate：`vec/`（库）与 `app/`（使用它的程序）。

## 源码：一个可增长的数组

`tests/programs/vec/vec/src/lib.rt`（节选）：

```rust
//! A growable array. A contract sees it as the list of its elements.

use core::marker::Owns;
use core::ptr::{self, NonNull};
use std::alloc::{allocate, deallocate};

pub struct Vec<T> {
    buffer: NonNull<T>,
    capacity: usize,
    len: usize,
}

unsafe impl<T> Owns for Vec<T> {
    ghost Value = { List T };
    ghost decode = { specs.decode_list T-decode };
    ghost agrees = { true };
    ghost definition = { specs.definition Self-mir T-name };
}

unsafe impl<T: Send> Send for Vec<T> {}

impl<T> Vec<T> {
    #[total]
    pub fn new() -> Vec<T>
        ensures { result ≡ [] }
    {
        Vec { buffer: allocate(0), capacity: 0, len: 0 }
    }

    #[total]
    pub fn len(&self) -> usize
        ensures { result ≡ length self.now }
    {
        self.len
    }

    #[total]
    pub fn push(&mut self, value: T)
        ensures { self.new ≡ self.old ++ [ value ] }
    {
        if self.len == self.capacity {
            let capacity = 2 * self.len + 1;
            let buffer = allocate::<T>(capacity);
            unsafe { ptr::copy_nonoverlapping(self.buffer.as_ptr(), buffer.as_ptr(), self.len) };
            unsafe { deallocate(self.buffer, self.capacity) };
            self.buffer = buffer;
            self.capacity = capacity;
        }
        unsafe { ptr::write(self.buffer.as_ptr().add(self.len), value) };
        self.len += 1;
    }
}
```

再看读取与可变借用：

```rust
    #[total]
    pub fn pop(&mut self) -> Option<T>
        ensures if_empty { result ≡ None → (self.old ≡ []) × (self.new ≡ []) }
        ensures otherwise_last { (last : T) → result ≡ Some last → self.old ≡ self.new ++ [ last ] }
    {
        if self.len == 0 {
            return None;
        }
        self.len -= 1;
        Some(unsafe { ptr::read(self.buffer.as_ptr().add(self.len)) })
    }

    #[total]
    pub fn at(&self, index: usize) -> &T
        requires { index < length self.now }
        ensures { specs.IsAt self.now index result.now }
    {
        unsafe { &*self.buffer.as_ptr().add(index) }
    }

    #[total]
    pub fn at_mut(&mut self, index: usize) -> &mut T
        requires { index < length self.old }
        ensures is_element { specs.IsAt self.old index result.old }
        ensures writes_back { self.new ≡ specs.set self.old index result.new }
    {
        unsafe { &mut *self.buffer.as_ptr().add(index) }
    }
```

以及 `Clone` 与 `Drop`：

```rust
impl<T: Clone> Clone for Vec<T> {
    ghost is_clone = { specs.AreClones T-Clone.is_clone };

    fn clone(&self) -> Vec<T>
        total_if { specs.All self.now λ x. T-Clone.clone-total_if this-call (record { now = x }) }
        panics_only_if { specs.Any self.now λ x. T-Clone.clone-allows this-call (record { now = x }) panic }
    {
        let len = self.len;
        let buffer = allocate::<T>(len);

        let mut index = 0;
        while index != len {
            let element = T::clone(self.at(index));
            unsafe { ptr::write(buffer.as_ptr().add(index), element) };
            index += 1;
        }
        Vec { buffer, capacity: len, len }
    }
}

impl<T: Drop> Drop for Vec<T> {
    ghost dropped = { λ elements. specs.All elements T-Drop.dropped };

    fn drop(&mut self)
        total_if { specs.All self (T-Drop.drop-total_if this-call) }
        panics_only_if { specs.Any self (λ value. T-Drop.drop-allows this-call value panic) }
    {
        let Vec { buffer, capacity, len } = *self;

        let mut index = 0;
        while index != len {
            unsafe { ptr::drop_in_place(buffer.as_ptr().add(index)) };
            index += 1;
        }
        unsafe { deallocate(buffer, capacity) };
    }
}
```

## 契约解读

| 函数 | 契约要点 |
|---|---|
| `Vec::new` | 返回的元素列表是 `[]`；`#[total]` 表示不 panic、终止、不做 IO。分配器契约保证 `allocate(0)` 安全 |
| `len` | 返回值等于当前元素列表长度 |
| `push` | `self.new ≡ self.old ++ [value]`；内部可能有扩容和复制，但调用者只看到列表关系 |
| `pop` | 两个命名子句：空时保持空；非空时从末尾拿走元素，`self.old ≡ self.new ++ [last]` |
| `at` | 需要 `index < length self.now`；保证返回引用是列表第 `index` 个元素 |
| `at_mut` | 需要下标在旧列表范围内；返回引用指向 `old` 的第 `index` 个元素，而借用结束后 `self.new` 等于 `old` 把该位置替换为 `result.new` |
| `Clone` | `is_clone` 说明克隆关系的逐元素条件；终止/panic 条件分别要求每个元素的 `clone` 对应性质；返回列表与旧列表满足克隆关系 |
| `Drop` | `dropped` 说明逐个元素的丢弃结果；终止/panic 条件要求每个元素的 drop 对应性质 |

`unsafe impl<T> Owns for Vec<T>` 是核心：它告诉编译器契约看到的 `Value` 是 `List T`，`decode` 从 MIR 的模型（`NonNull` 地址、容量、长度）解码元素列表，`definition` 描述它拥有哪些内存（`buffer` 的容量块与已初始化元素）。`agrees` 表明递归结构可以穿过 `decode`；`unsafe impl<T: Send> Send for Vec<T>` 让它在元素 `Send` 时可跨线程。

## 实现中的关键点

### 容量增长

```rust
if self.len == self.capacity {
    let capacity = 2 * self.len + 1;
    ...
}
```

- 新容量 `2 * len + 1` 避免初始容量为 0 时无法增长；实际策略在标准库 `Vec` 中不同（满时加倍或 0→4），但这里是自实现，契约只关心元素列表；
- `2 * len + 1`、`self.len += 1`、下标访问都产生证明义务：
  - 需要证明乘法/加法不溢出；
  - 需要证明新分配的大小适当；
  - 需要证明写入位置 `self.len < capacity`；
- 这些证明由 `proofs/` 中的引理与不变量完成。

### 原始指针与所有权

`ptr::copy_nonoverlapping`、`ptr::deallocate`、`ptr::write`、`ptr::read`、`ptr::drop_in_place` 都是 `unsafe`，其安全性依赖：

- `buffer` 指向按 `capacity` 分配、对齐正确的 `T` 存储；
- 前 `len` 个元素已初始化，其余未初始化；
- `copy_nonoverlapping` 的源/目标不重叠且数量正确；
- `at` 只在 `index < len` 时解引用；
- `at_mut` 返回的借用与 Vec 的其余部分不重叠；
- `Drop` 对前 `len` 个元素恰好 drop 一次，然后释放整块存储。

`Owns` 的 `definition` 与手写/生成证明把这些事实形式化；`Vec` 的方法依赖这些不变量来证明每一步。

### `Clone` 与 `Drop` 的泛型条件

泛型 `Vec<T>` 的 `Clone` / `Drop` 终止和 panic 行为取决于 `T` 的对应方法：

- `Clone::clone` 的 `total_if` 要求对列表中**所有**元素 `T-Clone.clone-total_if` 成立；`panics_only_if` 要求存在任一元素可能 panic（`specs.Any`）时才能 panic；
- `Drop` 同理，逐个调用 `ptr::drop_in_place`；
- 泛型 `is_clone` / `dropped` ghost 成员把逐元素性质提升为容器性质，供调用者推理。

这解释了为什么容器实现需要大量泛型边界与 ghost 成员：编译器对 `T` 一无所知，只能通过边界和 ghost 定义获得性质。

## `app`：相互递归的 `Node` 与 `Vec`

`tests/programs/vec/app/src/main.rt` 定义一个树节点，其中包含 `Vec<Node>`：

```rust
#[derive(Drop)]
#[total]
struct Node {
    value: u8,
    children: Vec<Node>,
}

impl Model for Node {
    ghost Value = { specs.Node };
    ghost Node = { λ value children. specs.node value children };
    ghost any = { specs.node 0 [] };
}

impl Clone for Node {
    ghost is_clone = { λ original clone. clone ≡ original };

    #[total]
    fn clone(&self) -> Node {
        Node { value: self.value, children: self.children.clone() }
    }
}

impl Node {
    #[total]
    fn new(value: u8) -> Node
        ensures { result ≡ specs.node value [] }
    {
        Node { value, children: Vec::new() }
    }

    #[total]
    fn sum(&self) -> u8
        requires { specs.sum self.now < 256 }
        ensures { result ≡ specs.sum self.now }
    {
        let mut total = self.value;
        let mut index = 0;
        while index < self.children.len() {
            total += self.children.at(index).sum();
            index += 1;
        }
        total
    }
}

#[total]
fn main() -> u8
    ensures { result ≡ 33 }
{
    let mut tree = Node::new(1);
    tree.children.push(Node::new(2));
    tree.children.push(Node::new(3));

    let subtree = tree.clone();
    tree.children.at_mut(0).children.push(subtree);

    let mut copy = tree.clone();
    copy.children.at_mut(0).children.at_mut(0).value = 10;
    tree.sum() + copy.sum()
}
```

这一对 crate 展示了几个高难度点：

- **相互递归的终止性**：`Node::clone` 调用 `Vec<Node>::clone`，后者又调用 `T::clone`；虽然 `Vec` 先被编译与证明，但证明必须对 `T = Node` 终止。相关引理与 ghost 条件在 `app/proofs/`；
- **`Model` 与 `any`**：`Node` 的模型是递归树，`any` 提供默认示例值；`sum` 的契约用 `specs.sum` 描述树和；
- **借用与修改**：`children.at(index)`、`at_mut(0).children.push(...)` 依赖 `at`/`at_mut` 的契约，在修改子树时保持树模型的正确性；
- **`main` 的结果**：初始树的值 1，加两个子节点 2、3；`subtree = tree.clone()`；把 `subtree` 推到第一个子树下；复制整棵树并修改副本中某节点的值为 10；最终 `tree.sum() + copy.sum() = 33`（可用具体结构计算验证）。

## 证明文件地图

`vec/vec/proofs/`：

| 文件 | 内容 |
|---|---|
| `Lib.antt` | 证明入口，汇总各子模块 |
| `Methods.antt` | `new`、`len`、`push`、`pop`、`at`、`at_mut` 等方法证明 |
| `Lists.antt` | 列表操作与 `split_at`/`++`/`set`/元素访问引理 |
| `Laws.antt` | `Owns` 定义与不变量（所有权、共享借用、`Send` 等） |
| `Calls.antt` | 方法间调用与前置条件传递 |
| `Sending.antt` | `Send` 目标及线程安全性质 |
| `Agrees.antt` | `agrees` 目标（递归穿过 `Box`/模型） |
| `Traits.antt` | `Clone`/`Drop` 等 Trait 目标的证明 |
| `specs/Lib.antt`、`specs/Buffer.antt`、`specs/Elements.antt` | 元素列表、缓冲区、容量等数学模型 |

`vec/app/proofs/`：

| 文件 | 内容 |
|---|---|
| `Lib.antt` | 入口 |
| `Nodes.antt` | `Node` 模型与构造 |
| `Invariants.antt`、`Invariants/Trees.antt` | 循环不变量与树相关不变量 |
| `Guarantee.antt` | 最终 `main` 结论自检 |
| `Main.antt` | `main` 证明 |

## 关键经验

1. **封装 `unsafe`**：`Vec` 的内部全部是原始指针操作，但外部只看到安全方法；契约与 `Owns` 是这道边界的证明接口。
2. **`Model` 隐藏实现**：调用者不需要知道容量/分配策略，只从 `List T` 推理。
3. **逐元素性质通过 ghost 成员与泛型边界传播**：`is_clone`、`dropped`、`total_if`/`panics_only_if` 是处理泛型容器的标准模式。
4. **`at_mut` 契约要写 `old`/`new` 与写回关系**，否则调用者无法证明修改后的向量状态。
5. **循环不变量与终止性**：`push`、`clone`、`drop` 中的循环都有边界/计数证明；`sum` 的循环依赖子节点长度与总和上界（`requires sum < 256`）。
6. **跨 crate 递归证明**：`app` 与 `vec` 的例子表明泛型容器的证明必须能处理递归实例化，相关目标（如 `agrees`、`total_if` 组合）需要显式证明。
7. **`#[total]` 与分配器**：在 `Global` 分配器满足 `fallible_allocations` 等约定时，分配/释放可证明终止；容器方法的 total 性依赖这些库契约。

## 延伸阅读

- `tests/programs/vec` 的完整源码与证明；
- `library/alloc`：标准库的 `Vec`/`Box` 实现与规格；
- `tests/programs/by_hand/slots` 与 `tests/programs/vec` 的 `Owns` 定义对比；
- `library/core/README.md` 中 `Owns`、`Allows`、`agrees` 与 `Send`/`Sync` 目标的说明。
