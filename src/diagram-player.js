/* 教学图解分步播放器：把 SVG 变成可点击、自动推进的“步骤讲解” */
(function () {
  "use strict";

  const STEPS = {
    "verification-pipeline.svg": [
      { text: "① 写契约：函数在 src/ 中用 requires / ensures 描述约定；契约里的数学定义来自 specs/。", focus: [[30, 112, 172, 142], [30, 286, 172, 44]], time: 0 },
      { text: "② 前端把源码与契约翻译成 MIR，并把契约变成证明义务；前端本身被信任。", focus: [[242, 112, 168, 142]], time: 0 },
      { text: "③ 编译器整理出证明目标 record：needs.max-needs 的每个字段就是一个待证事实。", focus: [[450, 112, 190, 142]], time: 0 },
      { text: "④ 你在 proofs/ 中填证明项：用 record、known、elim、tactic 等证明每个字段。", focus: [[680, 112, 164, 142]], time: 0 },
      { text: "⑤ AnTT 检查证明项类型：通过才产出 verdict 与可执行文件；失败返回非零退出码。", focus: [[884, 112, 166, 142]], time: 0 },
      { text: "⑥ 失败时按 missing goal 反馈：用 ? 看目标，修改契约、不变量或证明，再重新构建。", focus: [[450, 112, 190, 142], [884, 112, 166, 142], [590, 334, 280, 36]], time: 0 }
    ],
    "borrow-rules.svg": [
      { text: "① 创建所有者：a 拥有唯一的值 V；所有权决定谁负责移动、借用与最终消耗。", focus: [[430, 86, 220, 72]], time: 0 },
      { text: "② 共享借用 &T：可以同时借给多个只读引用；借用期间不能修改或移动 V。", focus: [[30, 220, 320, 236]], time: 0 },
      { text: "③ 独占借用 &mut T：同一时刻只能有一个可写引用；期间禁止其他借用或移动，契约用 old/new 描述变化。", focus: [[380, 220, 320, 236]], time: 0 },
      { text: "④ 移动 move：赋值、传参或放入容器会转移所有权；a 随即失效。Copy 类型则复制。", focus: [[730, 220, 320, 236]], time: 0 }
    ],
    "ownership-move.svg": [
      { text: "① 初始：a 是唯一所有者，值 V 位于 a 中；b 尚未拥有任何值。", focus: [[150, 112, 240, 120], [150, 286, 150, 34]], time: 0.3 },
      { text: "② 执行 b = a：值 V 从 a 移动到 b（非 Copy 类型不是复制）。", focus: [[396, 150, 288, 50], [350, 286, 190, 34]], time: 2.1 },
      { text: "③ 移动后：只有 b 拥有 V；a 被标记为失效，再使用 a 是编译错误。", focus: [[690, 112, 240, 120], [590, 286, 240, 34], [150, 112, 240, 120]], time: 3.3 },
      { text: "④ 例外：Copy 类型赋值时复制值，a 与 b 各自有效、互不影响。", focus: [[36, 330, 1008, 34]], time: 0.3 }
    ],
    "old-new-seen.svg": [
      { text: "① 调用前：&mut 参数记录 x.old；& 参数用 x.now；需要历史值时用 Seen::of(&x) 保存快照。", focus: [[70, 120, 240, 92], [70, 312, 240, 72]], time: 0 },
      { text: "② 函数体修改 *x：每一步都要对照 x.old 说明最终 x.new 的关系，不能丢失旧值信息。", focus: [[400, 120, 280, 92]], time: 0 },
      { text: "③ 借用结束：调用者收到 x.new 的保证；返回引用时还要写清 result.old / result.new。", focus: [[770, 120, 250, 92], [400, 312, 280, 72]], time: 0 }
    ],
    "linear-consumption.svg": [
      { text: "① 线性类型（默认）：值必须恰好被消耗一次，可用模式匹配拆开、传入函数或返回；直接离开作用域报错。", focus: [[30, 92, 334, 284]], time: 0.5 },
      { text: "② Drop 类型：允许自动丢弃，离开作用域时调用 drop；但不能随意复制，泛型丢弃 T 需要 T: Drop。", focus: [[374, 92, 334, 284]], time: 2.2 },
      { text: "③ Copy 类型：赋值和传参都会复制，原值保持不变；Copy 类型没有析构函数。", focus: [[718, 92, 334, 284]], time: 4.3 }
    ],
    "crate-layout.svg": [
      { text: "① 工程布局：src/ 放代码与契约；specs/ 放 AnTT 数学定义；契约通过 specs.name 引用。", focus: [[56, 142, 450, 168]], time: 0 },
      { text: "② 编译器读取 src、specs 与 BUILD 规则，为每个契约生成证明目标 needs.*-needs。", focus: [[626, 100, 170, 86]], time: 0 },
      { text: "③ proofs/ 用 AnTT 填写目标记录；proofs/Lib.antt 还可配置默认 tactic。", focus: [[56, 268, 430, 112]], time: 0 },
      { text: "④ AnTT 检查证明，通过后产出 verdict；BUILD.bazel 决定依赖、选项与公理。", focus: [[840, 100, 210, 86], [56, 314, 450, 70]], time: 0 }
    ],
    "contract-clauses.svg": [
      { text: "① 调用者在调用前必须证明 requires：它把调用后的环境约束交给函数使用。", focus: [[36, 150, 220, 130], [388, 178, 90, 130]], time: 0 },
      { text: "② 函数体在契约约束下运行：运算、下标、调用、循环都会产生证明目标。", focus: [[390, 212, 310, 150]], time: 0 },
      { text: "③ 返回时调用者获得 ensures：result、x.new 等事实可用于后续证明。", focus: [[390, 298, 310, 94], [820, 150, 220, 130]], time: 0 },
      { text: "④ 附加子句补充说明：total_if / panics_only_if 管终止与 panic，canceled 管异步取消，io 管系统调用日志。", focus: [[36, 322, 500, 78]], time: 0 }
    ],
    "effects-matrix.svg": [
      { text: "① #[total]：不 panic、公平执行下终止、不做 IO；加在 async fn 上表示每次 poll 结束。", focus: [[40, 152, 1000, 56]], time: 0.4 },
      { text: "② #[never_panics]：只保证不 panic，不承诺终止或不做 IO。", focus: [[40, 216, 1000, 56]], time: 1.5 },
      { text: "③ #[unconfined]：允许退出与任意 IO（如 println!）；带此标记的 main 不能许诺功能后置条件。", focus: [[40, 280, 1000, 56]], time: 2.8 },
      { text: "④ #[partial]：撤销 crate 级 #![total] 默认要求；是否安全、是否终止仍需另外证明。", focus: [[40, 344, 1000, 56]], time: 4.3 }
    ],
    "model-invariants.svg": [
      { text: "① 类型内部：字段保存运行时数据，ghost 不变量只存在于证明中，构造与修改时都必须保持。", focus: [[36, 100, 320, 282]], time: 0 },
      { text: "② impl Model：把物理字段映射为数学值（如 n → ℕ），契约看不到字段细节，只能看到这个值。", focus: [[430, 158, 220, 130]], time: 0 },
      { text: "③ 契约 / specs：requires / ensures 只使用 Model 值与 specs 定义来表述功能性质。", focus: [[728, 100, 312, 136]], time: 0 },
      { text: "④ 方法与构造函数：写入字段后必须重新证明不变量成立，并说明新模式值满足 ensures。", focus: [[728, 270, 312, 112]], time: 0 }
    ],
    "slot-state.svg": [
      { text: "① 初始状态：len = 2，前 len 个槽（slot 0、1）是满的；packed 不变量保证这个范围。", focus: [[210, 136, 470, 150]], time: 0.4 },
      { text: "② push：值 v₃ 从上方进入 slot 2，len 从 2 变为 3；不变量范围随之扩大。", focus: [[520, 110, 340, 180], [890, 170, 140, 70]], time: 4.0 },
      { text: "③ pop：从 len-1 处的满槽 take() 取出值，len 减一，packed 范围收缩；空槽不能被读取。", focus: [[210, 136, 470, 150], [890, 170, 140, 70]], time: 5.9 }
    ],
    "async-poll-cancel.svg": [
      { text: "① 创建 future：局部 next = 10；future 通过 &pin mut 固定地址，跨 await 保存自引用。", focus: [[28, 100, 150, 96]], time: 0 },
      { text: "② poll #1：第一次 Pause 返回 Pending；此时若丢弃 future，走 canceled 路径。", focus: [[222, 100, 172, 96]], time: 0 },
      { text: "③ poll #2：Pause 就绪，第一次 take_ticket 完成；进入第二个 Pause 时再次 Pending。", focus: [[438, 100, 204, 96]], time: 0 },
      { text: "④ poll #3：第二个 Pause 就绪，写回 next = 12 并返回 Some(21)——两张票都取走。", focus: [[686, 100, 352, 96]], time: 0 },
      { text: "⑤ 在 Pending 处丢弃：Drop future 触发 canceled，*next 未写回，保持 10（全有或全无）。", focus: [[300, 280, 520, 108], [28, 348, 250, 42]], time: 0 }
    ],
    "loop-invariant-cycle.svg": [
      { text: "① 初始化 init：进入循环前必须建立不变量 I（当前计数 + 剩余量 = 总量）。", focus: [[350, 92, 300, 68]], time: 0 },
      { text: "② 条件检查：每轮开始都以 I 为前提检查条件；条件为真进入循环体，为假退出。", focus: [[700, 236, 320, 108]], time: 0 },
      { text: "③ 执行循环体：修改状态并产生证明目标（算术、下标、调用等）。", focus: [[350, 456, 300, 72]], time: 0 },
      { text: "④ 保持 preserved：证明循环体结束后 I 对下一轮状态仍成立，这是证明的主体。", focus: [[40, 236, 270, 108]], time: 0 },
      { text: "⑤ 退出 returns：利用 I ∧ ¬条件 推出 ensures；同时用 measure 严格递减证明终止。", focus: [[760, 416, 280, 126], [350, 566, 300, 66]], time: 0 }
    ],
    "trust-base.svg": [
      { text: "① 输入：你写 Rattle 源码、契约与 proofs/；验证的命题与证明都从这些文件开始。", focus: [[180, 88, 620, 52]], time: 0 },
      { text: "② 前端：解析、宏展开、类型检查与到 MIR 的翻译，本身被证明内存安全，但翻译正确性属于信任。", focus: [[180, 158, 620, 52]], time: 0 },
      { text: "③ 证明链：程序逻辑把契约提升为 MIR 命题，证明生成与后端证明把语义传递到目标机器模型。", focus: [[180, 228, 620, 52]], time: 0 },
      { text: "④ AnTT 检查器与自举链：Rust 生产实现和初始编译器未验证，是可信计算基的一部分。", focus: [[180, 298, 620, 52]], time: 0 },
      { text: "⑤ 形式化模型：证明终止于 x86-64/Linux 的指令、内存模型与系统调用模型。", focus: [[180, 368, 620, 52]], time: 0 },
      { text: "⑥ 现实假设：模型与真实 CPU/内核的对应通过测试而非证明；还假设无调试器、/proc 不被篡改等。", focus: [[180, 438, 620, 52], [180, 512, 520, 30]], time: 0 }
    ],
    "lock-levels.svg": [
      { text: "① 层级 0：堆分配与基础资源；不持锁等待，作为等待层级阶梯的起点。", focus: [[50, 360, 250, 58]], time: 0 },
      { text: "② 层级 1：把 Mutex 的 ghost level 加一，得到等待它时的层级；total 调用只能等待低于 lock_limit 的层级。", focus: [[50, 282, 250, 58]], time: 0 },
      { text: "③ 层级 2：线程 join 还要等待线程本地变量的析构，因此 counter 中 total_if 写 2 < lock_limit。", focus: [[50, 204, 250, 58], [720, 288, 320, 164]], time: 0 },
      { text: "④ 层级 3：调用者的 lock_limit 足够大（> 2）才能合法等待到这一层。", focus: [[50, 126, 250, 58]], time: 0 },
      { text: "⑤ 无死锁：带层级锁等待沿阶梯严格递减，不可能形成等待环；普通 Mutex 则可能死锁。", focus: [[380, 112, 660, 152], [380, 288, 320, 164]], time: 0 }
    ],
    "float-obligations.svg": [
      { text: "① 普通 f64：每个运算符都产生“结果 ≠ NaN”的证明义务，不能出现 UB；运行时不做检查。", focus: [[36, 96, 1008, 140]], time: 0 },
      { text: "② 需要前提：用范围条件保证不溢出、用非零条件保证除数非零；否则会得到 ∞ − ∞ = NaN。", focus: [[56, 142, 132, 34], [36, 96, 1008, 140]], time: 0 },
      { text: "③ MaybeNan<f64>：允许 NaN，没有非 NaN 义务；运算直接按规范化数学值定义。", focus: [[36, 254, 1008, 140]], time: 0 },
      { text: "④ 两种契约：root 证 specs.root 且 HasNoNan；root_or_nan 证 specs.formula，无前置条件。", focus: [[36, 398, 1008, 36]], time: 0 }
    ],
    "io-log.svg": [
      { text: "① 进入函数：io.old 是调用者之前的系统调用日志，requires io 描述它必须满足的条件。", focus: [[50, 172, 150, 76], [50, 362, 300, 46]], time: 0.8 },
      { text: "② 发起系统调用：每次 read/write 追加到日志；函数无法伪造调用名，逻辑记录完整历史。", focus: [[232, 172, 308, 76]], time: 2.0 },
      { text: "③ always io：每次系统调用之后都必须保持；它是循环/多次调用证明中的不变式。", focus: [[232, 286, 478, 46]], time: 2.6 },
      { text: "④ 返回：io.new 是追加后的日志，ensures io 描述返回时的日志关系。", focus: [[842, 172, 158, 76], [370, 362, 300, 46]], time: 4.2 },
      { text: "⑤ File claim / Logged：文件拥有的调用属于它的 claim；用 Logged 接口读写时，证据来自对应的日志。", focus: [[690, 362, 310, 46]], time: 4.2 }
    ],
    "owns-memory.svg": [
      { text: "① 类型 T 的 MIR：字段是物理表示（例如 NonNull 指针），不能直接当作契约里的数学值。", focus: [[36, 104, 250, 150]], time: 0 },
      { text: "② impl Owns：Value / decode 解释契约看到的值；definition 的 owned / lent / pinned 说明持有、借出与 pin 时拥有什么。", focus: [[334, 104, 250, 260]], time: 0 },
      { text: "③ 分离逻辑断言：room → points → own 表示位置、写入值、值拥有的全部资源。", focus: [[632, 104, 412, 150]], time: 0 },
      { text: "④ 内存资源：allocation / raw bytes / value 的释放权只能归还给来源，手写证明据此排除释放后使用与重复释放。", focus: [[632, 278, 412, 86]], time: 0 }
    ],
    "pin-self-ref.svg": [
      { text: "① 可移动的 future：内部包含 copy 与跨 await 的 &mut 借用，二者构成自引用关系。", focus: [[106, 246, 210, 96]], time: 0.3 },
      { text: "② 如果移动 future：地址改变，指向自身字段的引用失效（指针悬空），因此不能移动。", focus: [[106, 246, 330, 120]], time: 3.0 },
      { text: "③ 被 &pin mut 固定：地址锁定后自引用始终有效，Future::poll 通过 &pin mut self 轮询。", focus: [[684, 246, 230, 96], [564, 96, 480, 292]], time: 1.2 }
    ]
  };

  let uid = 0;

  function svgNS(name) { return "http://www.w3.org/2000/svg"; }

  function makeFocusOverlay(svg, boxes) {
    svg.querySelectorAll(".diagram-player-focus").forEach(el => el.remove());
    boxes.forEach(box => {
      const [x, y, w, h] = box;
      const rect = document.createElementNS(svgNS, "rect");
      rect.setAttribute("class", "diagram-player-focus");
      rect.setAttribute("x", x); rect.setAttribute("y", y);
      rect.setAttribute("width", w); rect.setAttribute("height", h);
      rect.setAttribute("rx", "12");
      rect.setAttribute("fill", "rgba(251,191,36,0.10)");
      rect.setAttribute("stroke", "#fbbf24");
      rect.setAttribute("stroke-width", "3");
      rect.setAttribute("stroke-dasharray", "9 6");
      rect.setAttribute("vector-effect", "non-scaling-stroke");
      svg.appendChild(rect);
    });
  }

  function buildPlayer(figure, svgText, steps) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    const parsed = doc.documentElement;
    if (!parsed || parsed.nodeName.toLowerCase() !== "svg") return;

    const img = figure.querySelector("img");
    const src = img ? img.getAttribute("src") : "";
    const alt = img ? img.getAttribute("alt") : "";
    const svg = document.importNode(parsed, true);
    svg.setAttribute("class", (svg.getAttribute("class") || "") + " diagram-player-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", alt || "图解");
    svg.style.width = "100%";
    svg.style.height = "auto";
    svg.style.display = "block";

    if (typeof svg.pauseAnimations === "function") svg.pauseAnimations();

    const stage = document.createElement("div");
    stage.className = "diagram-stage";
    stage.appendChild(svg);
    img.replaceWith(stage);

    const panel = document.createElement("div");
    panel.className = "diagram-panel";

    const dots = document.createElement("div");
    dots.className = "diagram-dots";

    const caption = document.createElement("div");
    caption.className = "diagram-caption";

    const controls = document.createElement("div");
    controls.className = "diagram-controls";
    const prev = document.createElement("button");
    prev.type = "button"; prev.textContent = "◀";
    prev.setAttribute("aria-label", "上一步");
    const play = document.createElement("button");
    play.type = "button"; play.textContent = "暂停";
    play.setAttribute("aria-label", "暂停或继续自动播放");
    const next = document.createElement("button");
    next.type = "button"; next.textContent = "▶";
    next.setAttribute("aria-label", "下一步");

    controls.append(prev, play, next);
    panel.append(dots, caption, controls);
    figure.insertBefore(panel, figure.querySelector("figcaption") || null);

    let current = -1;
    let playing = true;
    let timer = null;
    const interval = 4200;

    const buttons = steps.map((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "diagram-dot";
      b.textContent = String(i + 1);
      b.setAttribute("aria-label", `第 ${i + 1} 步`);
      b.addEventListener("click", () => { stopTimer(); playing = false; play.textContent = "播放"; show(i); });
      dots.appendChild(b);
      return b;
    });

    function show(i) {
      current = (i + steps.length) % steps.length;
      const step = steps[current];
      buttons.forEach((b, k) => b.classList.toggle("active", k === current));
      caption.innerHTML = "";
      const badge = document.createElement("span");
      badge.className = "diagram-step-badge";
      badge.textContent = `步骤 ${current + 1}/${steps.length}`;
      const text = document.createElement("span");
      text.textContent = step.text;
      caption.append(badge, text);
      if (typeof svg.setCurrentTime === "function") {
        svg.setCurrentTime(typeof step.time === "number" ? step.time : 0);
      }
      makeFocusOverlay(svg, step.focus || []);
    }

    function stopTimer() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }
    function startTimer() {
      stopTimer();
      timer = window.setInterval(() => show(current + 1), interval);
    }

    prev.addEventListener("click", () => { stopTimer(); playing = false; play.textContent = "播放"; show(current - 1); });
    next.addEventListener("click", () => { stopTimer(); playing = false; play.textContent = "播放"; show(current + 1); });
    play.addEventListener("click", () => {
      playing = !playing;
      if (playing) { play.textContent = "暂停"; startTimer(); }
      else { play.textContent = "播放"; stopTimer(); }
    });

    show(0);
    startTimer();
  }

  async function initDiagramPlayers() {
    const figures = Array.from(document.querySelectorAll("figure.diagram"));
    for (const figure of figures) {
      const img = figure.querySelector("img");
      if (!img) continue;
      const src = img.getAttribute("src") || "";
      const fileName = src.split("/").pop().split("?")[0];
      const steps = STEPS[fileName];
      if (!steps) continue;
      try {
        const res = await fetch(src);
        if (!res.ok) continue;
        const text = await res.text();
        buildPlayer(figure, text, steps);
        uid++;
      } catch (e) {
        /* 保留原始 img 作为降级方案 */
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDiagramPlayers);
  } else {
    initDiagramPlayers();
  }
})();