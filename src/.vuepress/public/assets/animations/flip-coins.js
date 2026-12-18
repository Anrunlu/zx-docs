/* The snapshots follow the left-to-right min_flips implementation. */
function buildCoinTimeline(start, target) {
  const coins = [...start];
  const events = [];
  let locked = 0;
  let flips = 0;

  function countDifferences() {
    return coins.reduce((count, face, i) => count + Number(face !== target[i]), 0);
  }

  const initialDifferences = countDifferences();

  function record(type, detail = {}) {
    events.push({
      type,
      current: coins.join(""),
      locked,
      flips,
      differences: countDifferences(),
      position: null,
      ...detail
    });
  }

  record("ready");

  for (let i = 0; i < coins.length - 1; i += 1) {
    const before = coins.join("");
    const previousDifferences = countDifferences();
    const shouldFlip = coins[i] !== target[i];
    record("inspect", { position: i, shouldFlip });

    if (shouldFlip) {
      coins[i] = coins[i] === "*" ? "o" : "*";
      coins[i + 1] = coins[i + 1] === "*" ? "o" : "*";
      flips += 1;
    }

    locked = i + 1;
    record(shouldFlip ? "flip" : "skip", {
      position: i, before, previousDifferences
    });
  }

  const possible = coins.join("") === target;
  if (coins.length > 0) {
    if (possible) locked = coins.length;
    record("last", { position: coins.length - 1, possible });
  }
  record("done", { possible });

  return { initialDifferences, events };
}

function parseCoinStrings(rawStart, rawTarget) {
  const start = rawStart.trim();
  const target = rawTarget.trim();

  if (!/^[*o]*$/.test(start) || !/^[*o]*$/.test(target)) {
    throw new Error("硬币只能用 * 和小写字母 o 表示，请检查是否误输了数字 0。");
  }
  if (start.length !== target.length) {
    throw new Error("初始状态和目标状态的长度必须相同。");
  }
  if (start.length > 24) {
    throw new Error("一次课堂演示最多支持 24 枚硬币。");
  }
  return { start, target };
}

function mountFlipCoinsDemo() {
  const byId = id => document.getElementById(id);
  let target;
  let model;
  let lastIndex = -1;

  function setEvent(phase, tone, title, description) {
    byId("phase").textContent = phase;
    byId("phase").dataset.tone = tone;
    byId("eventTitle").textContent = title;
    byId("eventText").textContent = description;
  }

  function renderEvent(event) {
    const i = event.position;

    switch (event.type) {
      case "ready": {
        if (target.length === 0) {
          setEvent("初始化", "", "初始串与目标串均为空", "没有硬币需要翻转，下一步直接得到 0 次。");
          break;
        }
        const odd = model.initialDifferences % 2 === 1;
        setEvent("初始化", odd ? "danger" : "", `初始有 ${model.initialDifferences} 枚硬币与目标不同`,
          odd
            ? "差异数为奇数。这种输入无解，仍可继续演示逐位扫描，观察最后一枚为何无法对齐。"
            : "差异数为偶数。从第 0 枚开始依次对照目标，只在当前位不同的时候翻转相邻两枚。");
        break;
      }

      case "inspect": {
        const face = event.current[i];
        const expected = target[i];
        const explanation = event.shouldFlip
          ? `当前为 ${face}，目标为 ${expected}。能够改变第 ${i} 枚的剩余操作只有翻转 (${i}, ${i + 1})，所以下一步必须翻。`
          : `当前与目标都是 ${face}。本位已经一致，保持相邻两枚原状即可固定这一位。`;
        setEvent("检查", "amber", `比较下标 ${i} 的硬币`, explanation);
        break;
      }

      case "flip": {
        const beforePair = event.before.slice(i, i + 2).split("").join("、");
        const afterPair = event.current.slice(i, i + 2).split("").join("、");
        setEvent("翻转", "success", `翻转相邻硬币 (${i}, ${i + 1})`,
          `两枚硬币由 ${beforePair} 变为 ${afterPair}。第 ${i} 枚已固定，第 ${i + 1} 枚也发生变化。差异数 ${event.previousDifferences} → ${event.differences}，累计翻转 ${event.flips} 次。`);
        break;
      }

      case "skip":
        setEvent("跳过", "", `下标 ${i} 已经一致`,
          `固定第 ${i} 枚，直接处理下一位。这一步不产生翻转次数，累计仍为 ${event.flips} 次。`);
        break;

      case "last":
        if (event.possible) {
          setEvent("末位核对", "success", `最后一枚（下标 ${i}）已经对齐`,
            "前面的硬币都已固定，差异数为 0，因此无需再翻。");
        } else {
          setEvent("末位核对", "danger", `最后一枚（下标 ${i}）仍与目标不同`,
            "前缀已全部对齐，初始差异的奇偶性又无法改变。这一目标状态不可达。");
        }
        break;

      case "done":
        setEvent("完成", event.possible ? "success" : "danger",
          event.possible ? `全部对齐，最少翻转 ${event.flips} 次` : "无解",
          event.possible
            ? "每次翻转都由当时无法跳过的差异决定。已经得到目标串，可以回退核对每次必要的翻转。"
            : "扫描结束后仍有一枚硬币不同，奇数差异无法由成对翻转消除。");
        break;
    }
  }

  function coinFace(face, extraClasses = []) {
    return `<span class="coin-face${face === "o" ? " reverse" : ""}${extraClasses.length ? " " + extraClasses.join(" ") : ""}">${face}</span>`;
  }

  function renderBoard(event, animate) {
    const board = byId("coinBoard");
    if (target.length === 0) {
      board.innerHTML = '<div class="empty-board">初始串和目标串都为空，已经一致。</div>';
      return;
    }

    const position = event.position;
    const inPair = i => position !== null && ["inspect", "flip", "skip"].includes(event.type) &&
      (i === position || i === position + 1);
    const columns = [];

    for (let i = 0; i < target.length; i += 1) {
      const matches = event.current[i] === target[i];
      const fixed = i < event.locked;
      const paired = inPair(i);
      const active = i === position || (event.type === "done" && !event.possible && i === target.length - 1);
      const classes = ["coin-column"];
      if (fixed) classes.push("locked");
      if (paired) classes.push("pair");
      if (active) classes.push("active");
      if (active && !matches && (event.type === "last" || event.type === "done")) {
        classes.push("last-error");
      }

      const faceClasses = [];
      if (!matches) faceClasses.push("mismatch");
      if (paired && event.type === "flip") {
        faceClasses.push("flipped");
        if (animate) faceClasses.push("turning");
      }
      const mark = fixed ? "✓" : matches ? "" : "×";
      const label = `下标 ${i}，目标 ${target[i]}，当前 ${event.current[i]}${fixed ? "，已固定" : matches ? "，当前相同" : "，与目标不同"}`;

      columns.push(`<div class="${classes.join(" ")}" data-index="${i}" aria-label="${label}">
        <span class="coin-index">${i}</span>
        <div class="coin-slot target-slot">${coinFace(target[i])}</div>
        <div class="coin-slot current-slot">${coinFace(event.current[i], faceClasses)}</div>
        <span class="coin-mark${!matches ? " pending" : ""}">${mark}</span>
      </div>`);
    }

    board.innerHTML = `<div class="coin-grid" style="--count:${target.length}" role="img"
      aria-label="目标字符串 ${target}，当前字符串 ${event.current}，已固定前 ${event.locked} 枚硬币">
      <div class="row-labels"><span>下标</span><span>目标</span><span>当前</span><span>状态</span></div>
      ${columns.join("")}
    </div>`;

    // Keep the candidate pair visible on narrow screens or on long inputs.
    if (event.type === "ready") {
      board.scrollLeft = 0;
    } else if (position !== null && board.scrollWidth > board.clientWidth) {
      const first = board.querySelector(`[data-index="${position}"]`);
      const lastIndexInPair = inPair(position + 1) ? position + 1 : position;
      const last = board.querySelector(`[data-index="${lastIndexInPair}"]`);
      if (first && last) {
        const left = first.offsetLeft;
        const right = last.offsetLeft + last.offsetWidth;
        if (left < board.scrollLeft) {
          board.scrollLeft = Math.max(0, left - 6);
        } else if (right > board.scrollLeft + board.clientWidth) {
          board.scrollLeft = right - board.clientWidth + 6;
        }
      }
    }
  }

  function renderMetrics(event) {
    byId("currentString").textContent = event.current || "（空串）";
    byId("targetString").textContent = target || "（空串）";
    byId("position").textContent = event.position === null ? "—" : event.position;
    byId("lockedCount").textContent = `${event.locked} / ${target.length}`;
    byId("differenceCount").textContent = event.differences;
    byId("parity").textContent = `${event.differences % 2 === 0 ? "偶数" : "奇数"} · 奇偶性不变`;
    byId("flipCount").textContent = event.flips;
    byId("flipMetric").dataset.impossible = String(event.type === "done" && !event.possible);

    if (event.type === "done") {
      byId("flipLabel").textContent = event.possible ? "最少翻转次数" : "演示翻转次数";
      byId("resultLabel").textContent = event.possible ? "已经全部对齐" : "目标不可达";
    } else {
      byId("flipLabel").textContent = "累计翻转次数";
      byId("resultLabel").textContent = "";
    }
  }

  function renderHistory(event, index, events) {
    const processed = events.slice(0, index + 1)
      .filter(item => item.type === "flip" || item.type === "skip");

    if (processed.length === 0) {
      byId("history").innerHTML = '<tr><td colspan="5" class="empty">尚未完成任何位置的处理</td></tr>';
      return;
    }

    byId("history").innerHTML = processed.map(item => {
      const active = (event.type === "flip" || event.type === "skip") && event.position === item.position;
      const action = item.type === "flip"
        ? `翻 (${item.position}, ${item.position + 1})` : "跳过";
      return `<tr class="${active ? "active" : ""}">
        <td>${item.position}</td><td>${item.before}</td><td>${action}</td>
        <td>${item.current}</td><td>${item.flips}</td>
      </tr>`;
    }).join("");
  }

  const player = createStepPlayer((event, index, events) => {
    const animate = lastIndex >= 0 && index === lastIndex + 1;
    renderEvent(event);
    renderBoard(event, animate);
    renderMetrics(event);
    renderHistory(event, index, events);
    lastIndex = index;
  });

  function load(newStart, newTarget) {
    target = newTarget;
    model = buildCoinTimeline(newStart, target);
    lastIndex = -1;
    player.load(model.events);
    byId("coinBoard").scrollLeft = 0;
  }

  byId("inputForm").addEventListener("submit", event => {
    event.preventDefault();
    player.pause();
    try {
      const inputs = parseCoinStrings(byId("startInput").value, byId("targetInput").value);
      load(inputs.start, inputs.target);
      byId("inputError").hidden = true;
      byId("startInput").removeAttribute("aria-invalid");
      byId("targetInput").removeAttribute("aria-invalid");
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("startInput").setAttribute("aria-invalid", "true");
      byId("targetInput").setAttribute("aria-invalid", "true");
    }
  });

  load("**********", "o****o****");
}
