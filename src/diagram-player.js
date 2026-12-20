/* 教学图解播放器：静态降级优先、分步聚焦、可暂停的确定性时间线、尊重减动效。 */
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const AUTOPLAY_KEY = "rattle-diagram-autoplay";
  const reducedQuery = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

  /*
   * motion:
   *   "ambient"  —— SVG 只有循环流动点/脉冲，时间线持续播放，步骤只移动聚光区域。
   *   "timeline" —— SVG 有分步状态；暂停 SMIL，按 time（秒）在步骤间平滑 tween 并定格。
   */
  const DIAGRAMS = {
    "verification-pipeline.svg": {
      motion: "ambient",
      steps: [
        { text: "① 写契约：函数在 src/ 中用 requires / ensures 描述约定；契约里的数学定义来自 specs/。", focus: [[30, 112, 172, 142], [30, 286, 172, 52]] },
        { text: "② 前端把源码与契约翻译成 MIR，并把契约变成证明义务；前端本身被信任。", focus: [[242, 112, 168, 142]] },
        { text: "③ 编译器整理出证明目标 record：needs.max-needs 的每个字段就是一个待证事实。", focus: [[450, 112, 190, 142]] },
        { text: "④ 你在 proofs/ 中填证明项：用 record、known、elim、tactic 等证明每个字段。", focus: [[680, 112, 164, 142]] },
        { text: "⑤ AnTT 检查证明项类型：通过才产出 verdict 与可执行文件；失败返回非零退出码。", focus: [[884, 112, 166, 142]] },
        { text: "⑥ 失败时按 missing goal 反馈：用 ? 看目标，修改契约、不变量或证明，再重新构建。", focus: [[450, 112, 190, 142], [884, 112, 166, 142], [590, 334, 280, 36]] }
      ]
    },
    "borrow-rules.svg": {
      motion: "ambient",
      steps: [
        { text: "① 创建所有者：a 拥有唯一的值 V；所有权决定谁负责移动、借用与最终消耗。", focus: [[430, 86, 220, 72]] },
        { text: "② 共享借用 &T：可以同时借给多个只读引用；借用期间不能修改或移动 V。", focus: [[30, 220, 320, 236]] },
        { text: "③ 独占借用 &mut T：同一时刻只能有一个可写引用；期间禁止其他借用或移动，契约用 old/new 描述变化。", focus: [[380, 220, 320, 236]] },
        { text: "④ 移动 move：赋值、传参或放入容器会转移所有权；a 随即失效。Copy 类型则复制。", focus: [[730, 220, 320, 236]] }
      ]
    },
    "ownership-move.svg": {
      motion: "timeline",
      steps: [
        { text: "① 初始：a 是唯一所有者，值 V 位于 a 中；b 尚未拥有任何值。", focus: [[150, 112, 240, 120], [150, 286, 150, 34]], time: 0.3 },
        { text: "② 执行 b = a：值 V 从 a 移动到 b（非 Copy 类型不是复制）。", focus: [[396, 148, 288, 58], [350, 286, 190, 34]], time: 2.4 },
        { text: "③ 移动后：只有 b 拥有 V；a 被标记为失效，再使用 a 是编译错误。", focus: [[690, 112, 240, 120], [590, 286, 240, 34], [150, 112, 240, 120]], time: 3.3 },
        { text: "④ 例外：Copy 类型赋值时复制值，a 与 b 各自有效、互不影响。", focus: [[28, 337, 392, 28]], time: 3.3 }
      ]
    },
    "old-new-seen.svg": {
      motion: "timeline",
      steps: [
        { text: "① 调用前：&mut 参数记录 x.old；& 参数用 x.now；需要历史值时用 Seen::of(&x) 保存快照。", focus: [[70, 120, 240, 92], [70, 312, 280, 72], [400, 312, 280, 72]], time: 0.3 },
        { text: "② 函数体修改 *x：每一步都要对照 x.old 说明最终 x.new 的关系，不能丢失旧值信息。", focus: [[400, 120, 280, 92]], time: 2.9 },
        { text: "③ 借用结束：调用者收到 x.new 的保证；返回引用时还要写清 result.old / result.new。", focus: [[770, 120, 250, 92], [754, 340, 260, 22]], time: 5.4 }
      ]
    },
    "linear-consumption.svg": {
      motion: "timeline",
      steps: [
        { text: "① 线性类型（默认）：值必须恰好被消耗一次，可用模式匹配拆开、传入函数或返回；直接离开作用域报错。", focus: [[30, 92, 334, 284]], time: 0.5 },
        { text: "② Drop 类型：允许自动丢弃，离开作用域时调用 drop；但不能随意复制，泛型丢弃 T 需要 T: Drop。", focus: [[374, 92, 334, 284]], time: 2.2 },
        { text: "③ Copy 类型：赋值和传参都会复制，原值保持不变；Copy 类型没有析构函数。", focus: [[718, 92, 334, 284]], time: 4.3 }
      ]
    },
    "crate-layout.svg": {
      motion: "ambient",
      steps: [
        { text: "① 工程布局：src/ 放代码与契约；specs/ 放 AnTT 数学定义；契约通过 specs.name 引用。", focus: [[52, 138, 438, 116]] },
        { text: "② 编译器读取 src、specs 与 BUILD 规则，为每个契约生成证明目标 needs.*-needs。", focus: [[626, 100, 170, 86]] },
        { text: "③ proofs/ 用 AnTT 填写目标记录；proofs/Lib.antt 还可配置默认 tactic。", focus: [[52, 264, 218, 116]] },
        { text: "④ AnTT 检查证明，通过后产出 verdict；BUILD.bazel 决定依赖、选项与公理。", focus: [[840, 100, 210, 86], [278, 264, 212, 116]] }
      ]
    },
    "contract-clauses.svg": {
      motion: "ambient",
      steps: [
        { text: "① 调用者在调用前必须证明 requires：它把调用后的环境约束交给函数使用。", focus: [[36, 150, 220, 130], [406, 136, 278, 60]] },
        { text: "② 函数体在契约约束下运行：运算、下标、调用、循环都会产生证明目标。", focus: [[406, 208, 278, 74]] },
        { text: "③ 返回时调用者获得 ensures：result、x.new 等事实可用于后续证明。", focus: [[406, 294, 278, 76], [820, 150, 220, 130]] },
        { text: "④ 附加子句补充说明：total_if / panics_only_if 管终止与 panic，canceled 管异步取消，io 管系统调用日志。", focus: [[28, 396, 860, 50]] }
      ]
    },
    "effects-matrix.svg": {
      motion: "timeline",
      steps: [
        { text: "① #[total]：不 panic、公平执行下终止、不做 IO；加在 async fn 上表示每次 poll 结束。", focus: [[37, 149, 1006, 62]], time: 0.4 },
        { text: "② #[never_panics]：只保证不 panic，不承诺终止或不做 IO。", focus: [[37, 213, 1006, 62]], time: 2.2 },
        { text: "③ #[unconfined]：允许退出与任意 IO（如 println!）；带此标记的 main 不能许诺功能后置条件。", focus: [[37, 277, 1006, 62]], time: 3.8 },
        { text: "④ #[partial]：撤销 crate 级 #![total] 默认要求；是否安全、是否终止仍需另外证明。", focus: [[37, 341, 1006, 62]], time: 5.2 }
      ]
    },
    "model-invariants.svg": {
      motion: "ambient",
      steps: [
        { text: "① 类型内部：字段保存运行时数据，ghost 不变量只存在于证明中，构造与修改时都必须保持。", focus: [[36, 100, 320, 282]] },
        { text: "② impl Model：把物理字段映射为数学值（如 n → ℕ），契约看不到字段细节，只能看到这个值。", focus: [[430, 158, 220, 130]] },
        { text: "③ 契约 / specs：requires / ensures 只使用 Model 值与 specs 定义来表述功能性质。", focus: [[728, 100, 312, 136]] },
        { text: "④ 方法与构造函数：写入字段后必须重新证明不变量成立，并说明新模式值满足 ensures。", focus: [[728, 270, 312, 112]] }
      ]
    },
    "slot-state.svg": {
      motion: "timeline",
      steps: [
        { text: "① 初始状态：len = 2，前 len 个槽（slot 0、1）是满的；packed 不变量保证这个范围。", focus: [[210, 136, 322, 150], [892, 176, 92, 36]], time: 0.4 },
        { text: "② push：值 v₃ 从上方进入 slot 2，len 从 2 变为 3；不变量范围随之扩大。", focus: [[528, 118, 162, 156], [892, 176, 92, 36]], time: 4.0 },
        { text: "③ pop：从 len-1 处的满槽 take() 取出值，len 减一，packed 范围收缩；空槽不能被读取。", focus: [[210, 136, 470, 150], [892, 176, 92, 36]], time: 5.98 }
      ]
    },
    "async-poll-cancel.svg": {
      motion: "ambient",
      steps: [
        { text: "① 创建 future：局部 next = 10；future 通过 &pin mut 固定地址，跨 await 保存自引用。", focus: [[28, 100, 150, 96], [28, 292, 250, 48]] },
        { text: "② poll #1：第一次 Pause 返回 Pending；此时若丢弃 future，走 canceled 路径。", focus: [[222, 100, 172, 96]] },
        { text: "③ poll #2：Pause 就绪，第一次 take_ticket 完成；进入第二个 Pause 时再次 Pending。", focus: [[438, 100, 204, 96]] },
        { text: "④ poll #3：第二个 Pause 就绪，写回 next = 12 并返回 Some(21)——两张票都取走。", focus: [[686, 100, 352, 96]] },
        { text: "⑤ 在 Pending 处丢弃：Drop future 触发 canceled，*next 未写回，保持 10（全有或全无）。", focus: [[300, 280, 520, 108], [28, 348, 250, 48]] }
      ]
    },
    "loop-invariant-cycle.svg": {
      motion: "ambient",
      steps: [
        { text: "① 初始化 init：进入循环前必须建立不变量 I（当前计数 + 剩余量 = 总量）。", focus: [[350, 92, 300, 68]] },
        { text: "② 条件检查：每轮开始都以 I 为前提检查条件；条件为真进入循环体，为假退出。", focus: [[700, 236, 320, 108]] },
        { text: "③ 执行循环体：修改状态并产生证明目标（算术、下标、调用等）。", focus: [[350, 456, 300, 72]] },
        { text: "④ 保持 preserved：证明循环体结束后 I 对下一轮状态仍成立，这是证明的主体。", focus: [[40, 236, 270, 108]] },
        { text: "⑤ 退出 returns：利用 I ∧ ¬条件 推出 ensures；同时用 measure 严格递减证明终止。", focus: [[760, 416, 280, 126], [350, 566, 300, 66]] }
      ]
    },
    "trust-base.svg": {
      motion: "ambient",
      steps: [
        { text: "① 输入：你写 Rattle 源码、契约与 proofs/；验证的命题与证明都从这些文件开始。", focus: [[180, 88, 620, 52]] },
        { text: "② 前端：解析、宏展开、类型检查与到 MIR 的翻译，本身被证明内存安全，但翻译正确性属于信任。", focus: [[180, 158, 620, 52]] },
        { text: "③ 证明链：程序逻辑把契约提升为 MIR 命题，证明生成与后端证明把语义传递到目标机器模型。", focus: [[180, 228, 620, 52]] },
        { text: "④ AnTT 检查器与自举链：Rust 生产实现和初始编译器未验证，是可信计算基的一部分。", focus: [[180, 298, 620, 52]] },
        { text: "⑤ 形式化模型：证明终止于 x86-64/Linux 的指令、内存模型与系统调用模型。", focus: [[180, 368, 620, 52]] },
        { text: "⑥ 现实假设：模型与真实 CPU/内核的对应通过测试而非证明；还假设无调试器、/proc 不被篡改等。", focus: [[180, 438, 620, 52], [180, 512, 520, 30]] }
      ]
    },
    "lock-levels.svg": {
      motion: "ambient",
      steps: [
        { text: "① 层级 0：堆分配与基础资源；不持锁等待，作为等待层级阶梯的起点。", focus: [[50, 360, 250, 58]] },
        { text: "② 层级 1：把 Mutex 的 ghost level 加一，得到等待它时的层级；total 调用只能等待低于 lock_limit 的层级。", focus: [[50, 282, 250, 58]] },
        { text: "③ 层级 2：线程 join 还要等待线程本地变量的析构，因此 counter 中 total_if 写 2 < lock_limit。", focus: [[50, 204, 250, 58], [720, 288, 320, 164]] },
        { text: "④ 层级 3：调用者的 lock_limit 足够大（> 2）才能合法等待到这一层。", focus: [[50, 126, 250, 58]] },
        { text: "⑤ 无死锁：带层级锁等待沿阶梯严格递减，不可能形成等待环；普通 Mutex 则可能死锁。", focus: [[380, 112, 660, 152], [380, 288, 320, 164]] }
      ]
    },
    "float-obligations.svg": {
      motion: "ambient",
      steps: [
        { text: "① 普通 f64：每个运算符都产生“结果 ≠ NaN”的证明义务，不能出现 UB；运行时不做检查。", focus: [[36, 96, 1008, 140]] },
        { text: "② 需要前提：用范围条件保证不溢出、用非零条件保证除数非零；否则会得到 ∞ − ∞ = NaN。", focus: [[56, 142, 156, 34], [36, 96, 1008, 140]] },
        { text: "③ MaybeNan<f64>：允许 NaN，没有非 NaN 义务；运算直接按规范化数学值定义。", focus: [[36, 254, 1008, 140]] },
        { text: "④ 两种契约：root 证 specs.root 且 HasNoNan；root_or_nan 证 specs.formula，无前置条件。", focus: [[30, 402, 960, 26]] }
      ]
    },
    "io-log.svg": {
      motion: "timeline",
      steps: [
        { text: "① 进入函数：io.old 是调用者之前的系统调用日志，requires io 描述它必须满足的条件。", focus: [[50, 172, 150, 76], [50, 362, 300, 46]], time: 0.4 },
        { text: "② 发起系统调用：每次 read/write 追加到日志；函数无法伪造调用名，逻辑记录完整历史。", focus: [[226, 166, 496, 88]], time: 2.8 },
        { text: "③ always io：每次系统调用之后都必须保持；它是循环/多次调用证明中的不变式。", focus: [[232, 286, 478, 46]], time: 4.4 },
        { text: "④ 返回：io.new 是追加后的日志，ensures io 描述返回时的日志关系。", focus: [[842, 172, 158, 76], [370, 362, 300, 46]], time: 5.6 },
        { text: "⑤ File claim / Logged：文件拥有的调用属于它的 claim；用 Logged 接口读写时，证据来自对应的日志。", focus: [[690, 362, 310, 54]], time: 5.6 }
      ]
    },
    "owns-memory.svg": {
      motion: "ambient",
      steps: [
        { text: "① 类型 T 的 MIR：字段是物理表示（例如 NonNull 指针），不能直接当作契约里的数学值。", focus: [[36, 104, 250, 150]] },
        { text: "② impl Owns：Value / decode 解释契约看到的值；definition 的 owned / lent / pinned 说明持有、借出与 pin 时拥有什么。", focus: [[334, 104, 250, 260]] },
        { text: "③ 分离逻辑断言：room → points → own 表示位置、写入值、值拥有的全部资源。", focus: [[632, 104, 412, 150]] },
        { text: "④ 内存资源：allocation / raw bytes / value 的释放权只能归还给来源，手写证明据此排除释放后使用与重复释放。", focus: [[632, 278, 412, 86]] }
      ]
    },
    "pin-self-ref.svg": {
      motion: "timeline",
      steps: [
        { text: "① 可移动的 future：内部包含 copy 与跨 await 的 &mut 借用，二者构成自引用关系。", focus: [[106, 246, 210, 96]], time: 0.3 },
        { text: "② 如果移动 future：地址改变，指向自身字段的引用失效（指针悬空），因此不能移动。", focus: [[102, 230, 332, 116]], time: 4.0 },
        { text: "③ 被 &pin mut 固定：地址锁定后自引用始终有效，Future::poll 通过 &pin mut self 轮询。", focus: [[684, 246, 230, 96], [564, 96, 480, 292]], time: 4.8 }
      ]
    }
  };

  const ICONS = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.2v13.6L19 12z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>',
    replay: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5V1.8L7.2 6.3 12 10.8V7.4a4.9 4.9 0 1 1-4.9 4.9H4.9A7.1 7.1 0 1 0 12 5z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15.4 6.4 14 5 7 12l7 7 1.4-1.4L9.8 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8.6 17.6 10 19l7-7-7-7-1.4 1.4 5.6 5.6z"/></svg>'
  };

  function prefersReducedMotion() {
    return !!(reducedQuery && reducedQuery.matches);
  }

  function readAutoplayPref() {
    try { return window.localStorage.getItem(AUTOPLAY_KEY) !== "off"; } catch (e) { return true; }
  }

  function writeAutoplayPref(on) {
    try { window.localStorage.setItem(AUTOPLAY_KEY, on ? "on" : "off"); } catch (e) { /* 隐私模式下忽略 */ }
  }

  function dwellFor(text) {
    const len = String(text || "").length;
    return Math.max(4200, Math.min(9000, 3400 + len * 45));
  }

  function svgEl(name) {
    return document.createElementNS(SVG_NS, name);
  }

  function uniquifyIds(root, prefix) {
    const idMap = new Map();
    root.querySelectorAll("[id]").forEach(el => {
      const oldId = el.getAttribute("id");
      const newId = prefix + oldId;
      idMap.set(oldId, newId);
      el.setAttribute("id", newId);
    });
    if (!idMap.size) return;
    const refAttrs = ["fill", "stroke", "filter", "clip-path", "mask", "marker-start", "marker-mid", "marker-end", "href", "xlink:href", "aria-labelledby", "aria-describedby"];
    [root, ...root.querySelectorAll("*")].forEach(el => {
      refAttrs.forEach(attr => {
        let value = el.getAttribute(attr);
        if (!value) return;
        if (value.indexOf("url(#") !== -1) {
          value = value.replace(/url\(#([^)]+)\)/g, (m, id) => idMap.has(id) ? "url(#" + idMap.get(id) + ")" : m);
        } else if ((attr === "href" || attr === "xlink:href") && value.charAt(0) === "#") {
          const id = value.slice(1);
          if (idMap.has(id)) value = "#" + idMap.get(id);
        } else if (attr === "aria-labelledby" || attr === "aria-describedby") {
          value = value.split(/\s+/).map(t => idMap.get(t) || t).join(" ");
        }
        el.setAttribute(attr, value);
      });
    });
  }

  function scopeSvgStyles(svg, scopeClass) {
    svg.querySelectorAll("style").forEach(style => {
      const css = style.textContent || "";
      style.textContent = css.replace(/(^|})\s*([^{}@]+)\{/g, (m, lead, sel) => {
        const scoped = sel.split(",").map(s => "." + scopeClass + " " + s.trim()).join(", ");
        return lead + scoped + " {";
      });
    });
  }

  function parseViewBox(svg) {
    const vb = svg.viewBox && svg.viewBox.baseVal;
    if (vb && vb.width && vb.height) return { x: vb.x, y: vb.y, width: vb.width, height: vb.height };
    const parts = (svg.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] && parts[3]) {
      return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
    }
    return { x: 0, y: 0, width: 1080, height: 600 };
  }

  let uid = 0;

  function makeButton(className, iconKey, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.innerHTML = ICONS[iconKey];
    button.setAttribute("aria-label", label);
    button.title = label;
    return button;
  }

  function buildPlayer(figure, parsedRoot, config, id) {
    const img = figure.querySelector("img");
    if (!img) return;
    const alt = img.getAttribute("alt") || "";
    const steps = config.steps;
    const timeline = config.motion === "timeline";
    const lastIndex = steps.length - 1;

    const svg = document.importNode(parsedRoot, true);
    const scopeClass = "diagram-scope-" + id;
    uniquifyIds(svg, "dp" + id + "-");
    scopeSvgStyles(svg, scopeClass);
    svg.setAttribute("class", ((svg.getAttribute("class") || "") + " diagram-player-svg " + scopeClass).trim());
    svg.setAttribute("focusable", "false");
    if (alt) svg.setAttribute("aria-label", alt);
    const vb = parseViewBox(svg);

    const stage = document.createElement("div");
    stage.className = "diagram-stage";
    stage.appendChild(svg);
    img.replaceWith(stage);

    /* ---------- 聚光遮罩：压暗非重点区域，焦点框平滑移动 ---------- */
    const maxSlots = steps.reduce((m, s) => Math.max(m, (s.focus || []).length), 0);
    const holes = [];
    const rings = [];
    let veilEl = null;

    if (maxSlots > 0) {
      const mask = svgEl("mask");
      mask.setAttribute("id", "dp" + id + "-veil-mask");
      mask.setAttribute("maskUnits", "userSpaceOnUse");
      mask.setAttribute("x", vb.x);
      mask.setAttribute("y", vb.y);
      mask.setAttribute("width", vb.width);
      mask.setAttribute("height", vb.height);
      const maskBg = svgEl("rect");
      maskBg.setAttribute("x", vb.x);
      maskBg.setAttribute("y", vb.y);
      maskBg.setAttribute("width", vb.width);
      maskBg.setAttribute("height", vb.height);
      maskBg.setAttribute("fill", "#fff");
      mask.appendChild(maskBg);
      for (let i = 0; i < maxSlots; i += 1) {
        const hole = svgEl("rect");
        hole.setAttribute("x", "0");
        hole.setAttribute("y", "0");
        hole.setAttribute("width", "0");
        hole.setAttribute("height", "0");
        hole.setAttribute("rx", "0");
        hole.setAttribute("fill", "#000");
        mask.appendChild(hole);
        holes.push(hole);
      }
      const defs = svgEl("defs");
      defs.appendChild(mask);
      svg.appendChild(defs);

      const veilGroup = svgEl("g");
      veilGroup.setAttribute("class", "diagram-player-veil");
      veilGroup.setAttribute("pointer-events", "none");
      veilGroup.setAttribute("aria-hidden", "true");
      veilEl = svgEl("rect");
      veilEl.setAttribute("x", vb.x);
      veilEl.setAttribute("y", vb.y);
      veilEl.setAttribute("width", vb.width);
      veilEl.setAttribute("height", vb.height);
      veilEl.setAttribute("fill", "#020617");
      veilEl.setAttribute("fill-opacity", "0.58");
      veilEl.setAttribute("mask", "url(#dp" + id + "-veil-mask)");
      veilEl.setAttribute("opacity", "0");
      veilGroup.appendChild(veilEl);
      svg.appendChild(veilGroup);

      const ringGroup = svgEl("g");
      ringGroup.setAttribute("class", "diagram-player-spotlight");
      ringGroup.setAttribute("pointer-events", "none");
      ringGroup.setAttribute("aria-hidden", "true");
      for (let i = 0; i < maxSlots; i += 1) {
        const ring = svgEl("rect");
        ring.setAttribute("class", "diagram-player-focus");
        ring.setAttribute("x", "0");
        ring.setAttribute("y", "0");
        ring.setAttribute("width", "0");
        ring.setAttribute("height", "0");
        ring.setAttribute("rx", "0");
        ring.setAttribute("fill", "#fbbf24");
        ring.setAttribute("fill-opacity", "0.05");
        ring.setAttribute("stroke", "#fbbf24");
        ring.setAttribute("stroke-width", "2.5");
        ring.setAttribute("vector-effect", "non-scaling-stroke");
        ring.setAttribute("opacity", "0");
        ringGroup.appendChild(ring);
        rings.push(ring);
      }
      svg.appendChild(ringGroup);
    }

    function getNum(el, name) { return parseFloat(el.getAttribute(name)) || 0; }
    function setBox(rect, b) {
      rect.setAttribute("x", b.x);
      rect.setAttribute("y", b.y);
      rect.setAttribute("width", Math.max(0, b.w));
      rect.setAttribute("height", Math.max(0, b.h));
      const r = Math.max(0, Math.min(12, b.h / 2));
      rect.setAttribute("rx", r);
    }
    function readSlot(i) {
      return { x: getNum(holes[i], "x"), y: getNum(holes[i], "y"), w: getNum(holes[i], "width"), h: getNum(holes[i], "height") };
    }
    function expandBox(b, pad) {
      return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
    }
    function applySpotlightGeometry(targets) {
      for (let i = 0; i < maxSlots; i += 1) {
        const t = targets[i];
        if (t) {
          setBox(holes[i], t);
          setBox(rings[i], t);
          rings[i].setAttribute("opacity", "1");
        } else {
          setBox(holes[i], { x: 0, y: 0, w: 0, h: 0 });
          setBox(rings[i], { x: 0, y: 0, w: 0, h: 0 });
          rings[i].setAttribute("opacity", "0");
        }
      }
      if (veilEl) veilEl.setAttribute("opacity", targets.some(Boolean) ? "1" : "0");
    }

    let spotRaf = null;
    function updateSpotlight(focusBoxes, animate) {
      if (maxSlots === 0) return;
      const boxes = (focusBoxes || []).map(b => ({ x: b[0], y: b[1], w: b[2], h: b[3] }));
      const targets = [];
      for (let i = 0; i < maxSlots; i += 1) targets.push(boxes[i] || null);

      if (spotRaf) { cancelAnimationFrame(spotRaf); spotRaf = null; }
      if (!animate || prefersReducedMotion()) {
        applySpotlightGeometry(targets);
        return;
      }

      const plans = targets.map((t, i) => {
        const prev = readSlot(i);
        const present = prev.w > 0.5 && prev.h > 0.5;
        const ringOpacity = parseFloat(rings[i].getAttribute("opacity")) || 0;
        if (t) {
          return {
            from: present ? prev : expandBox(t, 8),
            to: t,
            ringFrom: ringOpacity,
            ringTo: 1
          };
        }
        const collapsed = { x: prev.x + prev.w / 2, y: prev.y + prev.h / 2, w: 0, h: 0 };
        return {
          from: present ? prev : { x: 0, y: 0, w: 0, h: 0 },
          to: present ? collapsed : { x: 0, y: 0, w: 0, h: 0 },
          ringFrom: ringOpacity,
          ringTo: 0
        };
      });
      const veilFrom = veilEl ? (parseFloat(veilEl.getAttribute("opacity")) || 0) : 0;
      const veilTo = boxes.length ? 1 : 0;
      const startedAt = performance.now();
      const duration = 420;

      function frame(now) {
        const p = Math.max(0, Math.min(1, (now - startedAt) / duration));
        const e = 1 - Math.pow(1 - p, 3);
        for (let i = 0; i < maxSlots; i += 1) {
          const plan = plans[i];
          const cur = {
            x: plan.from.x + (plan.to.x - plan.from.x) * e,
            y: plan.from.y + (plan.to.y - plan.from.y) * e,
            w: plan.from.w + (plan.to.w - plan.from.w) * e,
            h: plan.from.h + (plan.to.h - plan.from.h) * e
          };
          setBox(holes[i], cur);
          setBox(rings[i], cur);
          rings[i].setAttribute("opacity", String(plan.ringFrom + (plan.ringTo - plan.ringFrom) * e));
        }
        if (veilEl) veilEl.setAttribute("opacity", String(veilFrom + (veilTo - veilFrom) * e));
        if (p < 1) {
          spotRaf = requestAnimationFrame(frame);
        } else {
          spotRaf = null;
          applySpotlightGeometry(targets);
        }
      }
      spotRaf = requestAnimationFrame(frame);
    }

    /* ---------- SVG 时间线：状态类图示在步骤间 tween 后定格 ---------- */
    let svgTime = 0;
    let tweenRaf = null;
    function pauseSvg() {
      if (typeof svg.pauseAnimations === "function") svg.pauseAnimations();
    }
    function playSvg() {
      if (typeof svg.unpauseAnimations === "function") svg.unpauseAnimations();
      else if (typeof svg.playAnimations === "function") svg.playAnimations();
    }
    function applyTime(target, animate) {
      if (!timeline || typeof svg.setCurrentTime !== "function") return;
      if (tweenRaf) { cancelAnimationFrame(tweenRaf); tweenRaf = null; }
      if (!animate || prefersReducedMotion() || Math.abs(target - svgTime) < 0.001) {
        svg.setCurrentTime(target);
        svgTime = target;
        return;
      }
      const from = svgTime;
      const startedAt = performance.now();
      const duration = 620;
      function frame(now) {
        const p = Math.max(0, Math.min(1, (now - startedAt) / duration));
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        const t = from + (target - from) * e;
        svg.setCurrentTime(t);
        svgTime = t;
        if (p < 1) {
          tweenRaf = requestAnimationFrame(frame);
        } else {
          tweenRaf = null;
          svg.setCurrentTime(target);
          svgTime = target;
        }
      }
      tweenRaf = requestAnimationFrame(frame);
    }

    /* ---------- 字幕、控制条与进度条 ---------- */
    const progress = document.createElement("div");
    progress.className = "diagram-progress";
    progress.setAttribute("aria-hidden", "true");
    const progressFill = document.createElement("span");
    progress.appendChild(progressFill);
    stage.appendChild(progress);

    const panel = document.createElement("div");
    panel.className = "diagram-panel";

    const captions = document.createElement("div");
    captions.className = "diagram-captions";
    const captionLive = document.createElement("div");
    captionLive.className = "diagram-caption diagram-caption-live";
    captionLive.setAttribute("role", "status");
    captionLive.setAttribute("aria-live", "polite");
    captionLive.setAttribute("aria-atomic", "true");
    const captionBadge = document.createElement("span");
    captionBadge.className = "diagram-step-badge";
    const captionText = document.createElement("span");
    captionText.className = "diagram-step-text";
    captionLive.append(captionBadge, captionText);

    const sizers = document.createElement("div");
    sizers.className = "diagram-caption-sizers";
    sizers.setAttribute("aria-hidden", "true");
    steps.forEach((step, i) => {
      const sizer = document.createElement("div");
      sizer.className = "diagram-caption";
      const badge = document.createElement("span");
      badge.className = "diagram-step-badge";
      badge.textContent = "步骤 " + (i + 1) + "/" + steps.length;
      const text = document.createElement("span");
      text.className = "diagram-step-text";
      text.textContent = step.text;
      sizer.append(badge, text);
      sizers.appendChild(sizer);
    });
    captions.append(captionLive, sizers);

    const controls = document.createElement("div");
    controls.className = "diagram-controls";
    const transport = document.createElement("div");
    transport.className = "diagram-transport";
    const playBtn = makeButton("diagram-btn diagram-play", "pause", "暂停自动播放");
    const prevBtn = makeButton("diagram-btn", "prev", "上一步");
    const nextBtn = makeButton("diagram-btn", "next", "下一步");
    transport.append(playBtn, prevBtn, nextBtn);

    const dotsWrap = document.createElement("div");
    dotsWrap.className = "diagram-steps";
    dotsWrap.setAttribute("role", "group");
    dotsWrap.setAttribute("aria-label", "选择步骤");
    const dots = steps.map((_, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "diagram-dot";
      dot.textContent = String(i + 1);
      dot.setAttribute("aria-label", "第 " + (i + 1) + " 步，共 " + steps.length + " 步");
      dotsWrap.appendChild(dot);
      return dot;
    });
    controls.append(transport, dotsWrap);
    panel.append(captions, controls);
    figure.insertBefore(panel, figure.querySelector("figcaption") || null);
    const panHint = document.createElement("div");
    panHint.className = "diagram-pan-hint";
    panHint.setAttribute("aria-hidden", "true");
    panHint.textContent = "← 左右滑动查看完整图解 →";
    figure.insertBefore(panHint, panel);

    const hint = document.createElement("p");
    hint.className = "diagram-sr-only";
    hint.id = "dp" + id + "-hint";
    hint.textContent = "分步图解：用左右方向键切换步骤，Home 和 End 跳到首尾，空格播放或暂停，R 重新播放。";
    figure.appendChild(hint);
    figure.classList.add("diagram-player-ready");
    figure.dataset.diagramMotion = config.motion;
    figure.tabIndex = 0;
    figure.setAttribute("aria-label", "分步图解" + (alt ? "：" + alt : ""));
    figure.setAttribute("aria-describedby", hint.id);

    pauseSvg();
    if (timeline) {
      svgTime = typeof steps[0].time === "number" ? steps[0].time : 0;
      if (typeof svg.setCurrentTime === "function") svg.setCurrentTime(svgTime);
    }

    let current = 0;
    let phase = prefersReducedMotion() ? "reduced" : (readAutoplayPref() ? "idle" : "paused");
    let visible = !("IntersectionObserver" in window);
    let hovered = false;
    let focusWithin = false;
    let dwellArmed = false;
    let dwellRemaining = 0;
    let dwellStartedAt = 0;
    let dwellTimer = null;
    let progressAnim = null;

    function updateControls() {
      const reduced = phase === "reduced";
      playBtn.hidden = reduced;
      playBtn.disabled = reduced;
      let icon = "play";
      let label = "播放";
      if (!reduced) {
        if (phase === "done") { icon = "replay"; label = "重播"; }
        else if (phase === "idle" || phase === "auto" || phase === "playing") { icon = "pause"; label = "暂停自动播放"; }
      }
      playBtn.innerHTML = ICONS[icon];
      playBtn.setAttribute("aria-label", label);
      playBtn.title = label;
      prevBtn.disabled = current === 0;
      nextBtn.disabled = current === lastIndex;
      dots.forEach((dot, i) => {
        const active = i === current;
        dot.classList.toggle("active", active);
        if (active) dot.setAttribute("aria-current", "step");
        else dot.removeAttribute("aria-current");
      });
    }

    function renderStep(index, animate) {
      current = Math.max(0, Math.min(lastIndex, index));
      const step = steps[current];
      captionBadge.textContent = "步骤 " + (current + 1) + "/" + steps.length;
      captionText.textContent = step.text;
      updateSpotlight(step.focus || [], animate);
      if (timeline) applyTime(typeof step.time === "number" ? step.time : 0, animate);
      updateControls();
      if (animate && !prefersReducedMotion() && typeof captionLive.animate === "function") {
        captionLive.animate(
          [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
        );
      }
    }

    function computeActive() {
      if (phase === "reduced" || phase === "paused" || phase === "done" || phase === "idle") return false;
      if (!visible || document.hidden) return false;
      if (phase === "auto" && (hovered || focusWithin)) return false;
      return phase === "auto" || phase === "playing";
    }

    function syncSvg(active) {
      if (timeline) { pauseSvg(); return; }
      if (active) playSvg();
      else pauseSvg();
    }

    function clearDwellTimer() {
      if (dwellTimer) {
        window.clearTimeout(dwellTimer);
        dwellTimer = null;
      }
    }

    function makeProgress(duration) {
      if (progressAnim) {
        try { progressAnim.cancel(); } catch (e) { /* ignore */ }
        progressAnim = null;
      }
      if (typeof progressFill.animate !== "function") return;
      progressAnim = progressFill.animate(
        [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
        { duration: duration, easing: "linear", fill: "forwards" }
      );
    }

    function suspendDwell() {
      if (!dwellArmed) return;
      if (dwellTimer) {
        dwellRemaining = Math.max(0, dwellRemaining - (performance.now() - dwellStartedAt));
        clearDwellTimer();
      }
      if (progressAnim && typeof progressAnim.pause === "function") progressAnim.pause();
    }

    function scheduleDwell() {
      if (!dwellArmed || dwellTimer) return;
      if (!computeActive()) {
        if (progressAnim && typeof progressAnim.pause === "function") progressAnim.pause();
        return;
      }
      if (dwellRemaining <= 0) {
        advanceAuto();
        return;
      }
      dwellStartedAt = performance.now();
      if (progressAnim && typeof progressAnim.play === "function") progressAnim.play();
      dwellTimer = window.setTimeout(() => {
        dwellTimer = null;
        dwellRemaining = 0;
        advanceAuto();
      }, dwellRemaining);
    }

    function startDwell() {
      if (!(phase === "auto" || phase === "playing")) return;
      clearDwellTimer();
      const duration = dwellFor(steps[current].text);
      dwellArmed = true;
      dwellRemaining = duration;
      progress.classList.add("is-visible");
      makeProgress(duration);
      if (!computeActive() && progressAnim && typeof progressAnim.pause === "function") progressAnim.pause();
      scheduleDwell();
    }

    function stopDwell() {
      clearDwellTimer();
      dwellArmed = false;
      dwellRemaining = 0;
      if (progressAnim) {
        try { progressAnim.cancel(); } catch (e) { /* ignore */ }
        progressAnim = null;
      }
      progress.classList.remove("is-visible");
      progressFill.style.transform = "scaleX(0)";
    }

    function syncPlayback() {
      const active = computeActive();
      syncSvg(active);
      if (phase === "auto" || phase === "playing") {
        if (active) scheduleDwell();
        else suspendDwell();
      } else {
        suspendDwell();
      }
      if (progressAnim) {
        if (active && (phase === "auto" || phase === "playing")) {
          if (typeof progressAnim.play === "function") progressAnim.play();
        } else if (typeof progressAnim.pause === "function") {
          progressAnim.pause();
        }
      }
    }

    function finishTour() {
      stopDwell();
      phase = "done";
      updateControls();
      syncPlayback();
    }

    function startAuto() {
      if (phase !== "idle") return;
      phase = "auto";
      renderStep(current, true);
      startDwell();
      updateControls();
      syncPlayback();
    }

    function advanceAuto() {
      if (!(phase === "auto" || phase === "playing")) return;
      if (!computeActive()) { suspendDwell(); return; }
      if (current >= lastIndex) {
        finishTour();
        return;
      }
      renderStep(current + 1, true);
      startDwell();
    }

    function replay() {
      stopDwell();
      if (phase === "reduced") {
        renderStep(0, false);
        return;
      }
      phase = "playing";
      writeAutoplayPref(true);
      renderStep(0, false);
      updateControls();
      startDwell();
      syncPlayback();
    }

    function togglePlay() {
      if (phase === "reduced") return;
      if (phase === "idle" || phase === "auto" || phase === "playing") {
        phase = "paused";
        writeAutoplayPref(false);
        stopDwell();
        updateControls();
        syncPlayback();
        return;
      }
      if (phase === "done") {
        replay();
        return;
      }
      phase = "playing";
      writeAutoplayPref(true);
      updateControls();
      startDwell();
      syncPlayback();
    }

    function goTo(index) {
      if (index < 0 || index > lastIndex) return;
      if (index === current && phase !== "done") return;
      stopDwell();
      if (phase !== "reduced") phase = "paused";
      renderStep(index, !prefersReducedMotion());
      syncPlayback();
      updateControls();
    }

    playBtn.addEventListener("click", togglePlay);
    prevBtn.addEventListener("click", () => goTo(current - 1));
    nextBtn.addEventListener("click", () => goTo(current + 1));
    dots.forEach((dot, i) => dot.addEventListener("click", () => goTo(i)));

    figure.addEventListener("keydown", (event) => {
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
      const isTyping = tag === "input" || tag === "textarea" || tag === "select" || (target && target.isContentEditable);
      const isControl = tag === "button" || tag === "a" || isTyping;
      const key = event.key;
      if (key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); goTo(current + 1); }
      else if (key === "ArrowLeft") { event.preventDefault(); event.stopPropagation(); goTo(current - 1); }
      else if (key === "Home") { event.preventDefault(); event.stopPropagation(); goTo(0); }
      else if (key === "End") { event.preventDefault(); event.stopPropagation(); goTo(lastIndex); }
      else if (key === " " || key === "Spacebar") {
        if (!isControl) { event.preventDefault(); event.stopPropagation(); togglePlay(); }
      } else if ((key === "r" || key === "R") && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (!isTyping) { event.preventDefault(); event.stopPropagation(); replay(); }
      }
    });

    figure.addEventListener("pointerenter", () => { hovered = true; syncPlayback(); });
    figure.addEventListener("pointerleave", () => { hovered = false; syncPlayback(); });
    figure.addEventListener("focusin", () => { focusWithin = true; syncPlayback(); });
    figure.addEventListener("focusout", (event) => {
      if (!figure.contains(event.relatedTarget)) { focusWithin = false; syncPlayback(); }
    });
    document.addEventListener("visibilitychange", syncPlayback);

    function onIntersect(entries) {
      entries.forEach(entry => {
        visible = entry.isIntersecting;
        if (visible && phase === "idle") startAuto();
        else syncPlayback();
      });
    }
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(onIntersect, { threshold: 0.2 });
      observer.observe(figure);
    } else {
      visible = true;
      if (phase === "idle") startAuto();
      else syncPlayback();
    }

    if (reducedQuery) {
      const onReducedChange = () => {
        if (prefersReducedMotion()) {
          stopDwell();
          if (tweenRaf) { cancelAnimationFrame(tweenRaf); tweenRaf = null; }
          if (spotRaf) { cancelAnimationFrame(spotRaf); spotRaf = null; }
          phase = "reduced";
          const step = steps[current];
          if (timeline) {
            svgTime = typeof step.time === "number" ? step.time : 0;
            if (typeof svg.setCurrentTime === "function") svg.setCurrentTime(svgTime);
          }
          updateSpotlight(step.focus || [], false);
          updateControls();
          syncPlayback();
        } else if (phase === "reduced") {
          phase = "paused";
          updateControls();
          syncPlayback();
        }
      };
      if (typeof reducedQuery.addEventListener === "function") reducedQuery.addEventListener("change", onReducedChange);
      else if (typeof reducedQuery.addListener === "function") reducedQuery.addListener(onReducedChange);
    }

    renderStep(0, false);
    syncPlayback();
  }

  async function initDiagramPlayers() {
    const figures = Array.from(document.querySelectorAll("figure.diagram"));
    await Promise.all(figures.map(async (figure) => {
      if (figure.dataset && figure.dataset.diagramPlayer) return;
      const img = figure.querySelector("img");
      if (!img) return;
      const src = img.getAttribute("src") || "";
      const fileName = src.split("/").pop().split("?")[0];
      const config = DIAGRAMS[fileName];
      if (!config) return;
      try {
        const res = await fetch(src);
        if (!res.ok) return;
        const text = await res.text();
        const parsed = new DOMParser().parseFromString(text, "image/svg+xml");
        const root = parsed.documentElement;
        if (!root || root.nodeName.toLowerCase() !== "svg") return;
        if (parsed.getElementsByTagName("parsererror").length) return;
        uid += 1;
        figure.dataset.diagramPlayer = "1";
        buildPlayer(figure, root, config, uid);
      } catch (e) {
        /* 保留原始 img 作为降级方案 */
      }
    }));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDiagramPlayers);
  } else {
    initDiagramPlayers();
  }

})();
