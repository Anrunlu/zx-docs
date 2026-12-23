/* The search follows knapsack_backtrack: update best, then try taking before skipping. */
const DEFAULT_ITEMS = [[1, 2], [2, 4], [3, 4], [4, 5]];
const DEFAULT_CAPACITY = 5;

function suffixValues(items) {
  const suffix = Array(items.length + 1).fill(0);
  for (let i = items.length - 1; i >= 0; i -= 1) {
    suffix[i] = suffix[i + 1] + items[i][1];
  }
  return suffix;
}

function buildKnapsackTimeline(items, capacity) {
  const events = [];
  const pruneSteps = [];
  const updateSteps = [];
  const suffix = suffixValues(items);
  const choice = [];
  let best = 0;
  let visited = 0;
  let overweight = 0;
  let bounds = 0;
  let updates = 0;

  function record(type, i, cw, cp, extra = {}) {
    if (type === "overweight" || type === "bound") pruneSteps.push(events.length);
    if (type === "update") updateSteps.push(events.length);
    events.push({
      type, i, cw, cp, best,
      choice: [...choice],
      remain: suffix[Math.min(i, items.length)],
      bound: cp + suffix[Math.min(i, items.length)],
      visited, overweight, bounds, updates,
      ...extra
    });
  }

  function dfs(i, cw, cp) {
    visited += 1;
    record("enter", i, cw, cp);

    if (cp > best) {
      best = cp;
      updates += 1;
      record("update", i, cw, cp);
    }

    if (i === items.length) {
      record("leaf", i, cw, cp);
      return;
    }

    if (cp + suffix[i] <= best) {
      bounds += 1;
      record("bound", i, cw, cp);
      return;
    }

    const [volume, value] = items[i];
    record("consider", i, cw, cp, { volume, value });

    if (cw + volume <= capacity) {
      choice.push(1);
      record("take", i, cw + volume, cp + value, { volume, value });
      dfs(i + 1, cw + volume, cp + value);
      choice.pop();
      record("undo-take", i, cw, cp, { volume, value });
    } else {
      overweight += 1;
      record("overweight", i, cw, cp, { volume, value });
    }

    choice.push(0);
    record("skip", i, cw, cp, { volume, value });
    dfs(i + 1, cw, cp);
    choice.pop();
    record("undo-skip", i, cw, cp, { volume, value });
    record("return", i, cw, cp);
  }

  record("start", 0, 0, 0);
  dfs(0, 0, 0);
  record("done", items.length, 0, 0);
  return { events, pruneSteps, updateSteps, suffix, best };
}

function parseItems(raw) {
  const text = raw.trim();
  if (!text) return [];
  const pairs = [...text.matchAll(/\(?\s*(\d+)\s*[,，]\s*(\d+)\s*\)?/g)];
  if (!pairs.length) {
    throw new Error("请按 (体积,价值) 写出物品，例如 (1,2), (2,4)。");
  }
  const leftover = text.replace(/\(?\s*\d+\s*[,，]\s*\d+\s*\)?/g, "").replace(/[\s,，;；]/g, "");
  if (leftover) {
    throw new Error("物品列表里有无法识别的内容。请使用 (体积,价值) 并用逗号分隔。");
  }
  if (pairs.length > 6) {
    throw new Error("为了便于课堂观察子集树，演示最多支持 6 件物品。");
  }
  return pairs.map(pair => {
    const volume = Number(pair[1]);
    const value = Number(pair[2]);
    if (volume < 1 || value < 1 || volume > 30 || value > 100) {
      throw new Error("每件物品的体积需为 1–30，价值需为 1–100。");
    }
    return [volume, value];
  });
}

function parseCapacity(raw) {
  if (!/^\d+$/.test(String(raw).trim())) {
    throw new Error("请输入 0–30 的整数作为背包容量。");
  }
  const capacity = Number(raw);
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 30) {
    throw new Error("为了便于课堂观察，演示支持容量 0–30。");
  }
  return capacity;
}

function pathKey(choice) {
  return choice.join("");
}

function pathLabel(choice) {
  return choice.length ? choice.join("") : "空";
}

function selectedIds(choice) {
  return choice.flatMap((flag, index) => flag === 1 ? [index + 1] : []);
}

const CODE_LINES = [
  { text: "def knapsack_backtrack(items, capacity):", hot: ["start"] },
  { text: "    n = len(items)", hot: ["start"] },
  { text: "    suffix_value = [0] * (n + 1)", hot: ["start"] },
  { text: "    for i in range(n - 1, -1, -1):", hot: ["start"] },
  { text: "        suffix_value[i] = suffix_value[i + 1] + items[i][1]", hot: ["start"] },
  { text: "", hot: [] },
  { text: "    best = 0", hot: ["start"] },
  { text: "", hot: [] },
  { text: "    def dfs(i, current_weight, current_value):", hot: ["enter", "return"] },
  { text: "        nonlocal best", hot: ["enter"] },
  { text: "        if current_value > best:", hot: ["update"] },
  { text: "            best = current_value", hot: ["update"] },
  { text: "        if i == n:", hot: ["leaf"] },
  { text: "            return", hot: ["leaf"] },
  { text: "        if current_value + suffix_value[i] <= best:", hot: ["bound"] },
  { text: "            return", hot: ["bound"] },
  { text: "", hot: [] },
  { text: "        volume, value = items[i]", hot: ["consider"] },
  { text: "        if current_weight + volume <= capacity:", hot: ["consider", "take", "overweight"] },
  { text: "            dfs(i + 1, current_weight + volume, current_value + value)", hot: ["take"] },
  { text: "        dfs(i + 1, current_weight, current_value)", hot: ["skip"] },
  { text: "", hot: [] },
  { text: "    dfs(0, 0, 0)", hot: ["start", "done"] },
  { text: "    return best", hot: ["done"] }
];

function buildTreeView(events, index) {
  const root = {
    choice: [],
    children: [],
    best: false,
    bound: false,
    leaf: false,
    cw: 0,
    cp: 0,
    step: 0
  };
  const nodes = new Map([["", root]]);
  let currentKey = "";
  let activePrune = null;

  function ensureNode(choice, step, cw, cp) {
    const key = pathKey(choice);
    if (!nodes.has(key)) {
      const node = {
        choice: [...choice],
        children: [],
        best: false,
        bound: false,
        leaf: false,
        cw,
        cp,
        step
      };
      nodes.set(key, node);
      const parent = ensureNode(choice.slice(0, -1), step, cw, cp);
      parent.children.push({
        bit: choice[choice.length - 1],
        kind: "branch",
        node
      });
    }
    return nodes.get(key);
  }

  function addPrune(choice, step, label) {
    const parent = ensureNode(choice, step, 0, 0);
    const exists = parent.children.some(child => child.kind === "prune" && child.label === label);
    if (!exists) {
      parent.children.push({ kind: "prune", label, step });
    }
    activePrune = { parentKey: pathKey(choice), label, step };
  }

  for (let step = 0; step <= index; step += 1) {
    const event = events[step];
    if (event.type !== "overweight") activePrune = null;

    if (event.type === "start" || event.type === "enter" || event.type === "return") {
      currentKey = pathKey(event.choice);
      const node = ensureNode(event.choice, step, event.cw, event.cp);
      node.cw = event.cw;
      node.cp = event.cp;
    }
    if (event.type === "update") {
      const node = ensureNode(event.choice, step, event.cw, event.cp);
      node.best = true;
      currentKey = pathKey(event.choice);
    }
    if (event.type === "leaf") {
      ensureNode(event.choice, step, event.cw, event.cp).leaf = true;
      currentKey = pathKey(event.choice);
    }
    if (event.type === "bound") {
      const node = ensureNode(event.choice, step, event.cw, event.cp);
      node.bound = true;
      currentKey = pathKey(event.choice);
    }
    if (event.type === "consider") {
      currentKey = pathKey(event.choice);
    }
    if (event.type === "take") {
      ensureNode(event.choice, step, event.cw, event.cp);
      currentKey = pathKey(event.choice);
    }
    if (event.type === "overweight") {
      currentKey = pathKey(event.choice);
      addPrune(event.choice, step, "超重");
    }
    if (event.type === "skip") {
      ensureNode(event.choice, step, event.cw, event.cp);
      currentKey = pathKey(event.choice);
    }
    if (event.type === "undo-take" || event.type === "undo-skip") {
      currentKey = pathKey(event.choice);
    }
    if (event.type === "done") {
      currentKey = "";
    }
  }

  return { root, currentKey, activePrune };
}

function layoutTree(root) {
  let leaf = 0;

  function walk(node, depth) {
    if (!node.children.length) {
      node.x = leaf;
      node.y = depth;
      leaf += 1;
      return;
    }

    node.children.forEach(child => {
      if (child.kind === "prune") {
        child.x = leaf;
        child.y = depth + 1;
        leaf += 1;
      } else {
        walk(child.node, depth + 1);
        child.x = child.node.x;
        child.y = child.node.y;
      }
    });

    node.x = (node.children[0].x + node.children[node.children.length - 1].x) / 2;
    node.y = depth;
  }

  walk(root, 0);
  return Math.max(1, leaf);
}

function mountKnapsackDemo() {
  const byId = id => document.getElementById(id);

  let items = DEFAULT_ITEMS.map(item => [...item]);
  let capacity = DEFAULT_CAPACITY;
  let model;
  let lastIndex = -1;

  function setEvent(phase, tone, title, text) {
    byId("phase").textContent = phase;
    byId("phase").dataset.tone = tone;
    byId("eventTitle").textContent = title;
    byId("eventText").textContent = text;
  }

  function itemName(index) {
    return `第 ${index + 1} 件`;
  }

  function renderEvent(event) {
    const path = pathLabel(event.choice);
    const selected = selectedIds(event.choice);
    const selectedText = selected.length ? selected.join("、") : "无";

    switch (event.type) {
      case "start":
        setEvent("准备", "", "从空方案开始搜索",
          `容量为 ${capacity}，后缀价值和为 [${model.suffix.join(", ")}]。先计算后缀和，再调用 dfs(0, 0, 0)。`);
        break;
      case "enter":
        setEvent("递归", "", `进入结点 ${path}`,
          `当前体积 ${event.cw}，价值 ${event.cp}。已选物品：${selectedText}。先用当前可行价值尝试更新 best。`);
        break;
      case "update":
        setEvent("更新", "success", `best 更新为 ${event.best}`,
          `当前价值 ${event.cp} 高于原先的最优值。题目允许不装满，所以不必等到全部物品都决定完。`);
        break;
      case "leaf":
        setEvent("叶结点", "success", `全部 ${items.length} 件物品都已决定`,
          `路径 ${path} 对应完整取舍，当前价值 ${event.cp}。这一层返回后，继续尝试其他分支。`);
        break;
      case "bound":
        setEvent("上界剪枝", "danger", `上界 ${event.bound} 无法超过 best=${event.best}`,
          `即使把剩余物品全部选入，价值也不会超过 ${event.cp}+${event.remain}=${event.bound}。因为 ${event.bound}≤${event.best}，当前分支停止扩展。`);
        break;
      case "consider":
        setEvent("决策", "amber", `考虑${itemName(event.i)}`,
          `${itemName(event.i)}体积 ${event.volume}、价值 ${event.value}。先检查选入后是否超重，再决定是否进入左分支。`);
        break;
      case "overweight":
        setEvent("超重剪枝", "danger", `${itemName(event.i)}不能选入`,
          `当前体积 ${event.cw} 加上 ${event.volume} 变成 ${event.cw + event.volume}，超过容量 ${capacity}。选入分支被剪掉，接下来改走不选分支。`);
        break;
      case "take":
        setEvent("选入", "success", `选入${itemName(event.i)}`,
          `背包体积变成 ${event.cw}，价值变成 ${event.cp}。树上沿左分支走到 ${path}，下一步调用 dfs(${event.i + 1}, ${event.cw}, ${event.cp})。`);
        break;
      case "skip":
        setEvent("跳过", "", `不选${itemName(event.i)}`,
          `体积和价值保持 ${event.cw} 与 ${event.cp}。树上沿右分支走到 ${path}，下一步调用 dfs(${event.i + 1}, ${event.cw}, ${event.cp})。`);
        break;
      case "undo-take":
        setEvent("回溯", "violet", `撤销选入${itemName(event.i)}`,
          `选入分支已经返回。递归参数回到体积 ${event.cw}、价值 ${event.cp}，树上回到结点 ${path}，接着尝试不选这件物品。`);
        break;
      case "undo-skip":
        setEvent("回溯", "violet", `撤销跳过${itemName(event.i)}`,
          `不选分支已经返回。树上回到结点 ${path}，这一件物品的两种决定都已检查。`);
        break;
      case "return":
        setEvent("返回", "violet", `结点 ${path} 的分支已经走完`,
          event.i === 0 ? "根调用即将结束，全部取舍均已探索。" : "返回上一层，继续处理父结点尚未尝试的分支。");
        break;
      case "done":
        setEvent("完成", "success", `搜索结束，最大价值为 ${event.best}`,
          "所有需要展开的分支均已检查。可以点击树上的结点或下方更新记录回看。");
        break;
    }
  }

  function renderBag(event) {
    const decided = event.choice.length;
    const currentIndex = event.type === "done" || event.type === "start" ? -1 : event.i;
    const fill = capacity === 0 ? 0 : Math.min(100, (event.cw / capacity) * 100);
    const fillClass = event.cw > capacity ? "over" : event.cw === capacity && capacity > 0 ? "full" : "";

    byId("weightLabel").textContent = `${event.cw} / ${capacity}`;
    byId("valueLabel").textContent = String(event.cp);
    byId("capacityFill").style.width = `${fill}%`;
    byId("capacityFill").className = `capacity-fill${fillClass ? " " + fillClass : ""}`;

    byId("itemList").innerHTML = items.map((item, index) => {
      const classes = ["item-card"];
      let flag = "未决定";
      const acting = index === currentIndex && ["consider", "take", "skip", "overweight"].includes(event.type);
      if (acting) {
        classes.push(event.type === "overweight" ? "overweight" : event.type === "take" ? "taken" : event.type === "skip" ? "skipped" : "current");
        flag = event.type === "overweight" ? "超重" : event.type === "take" ? "本步选入" : event.type === "skip" ? "本步跳过" : "当前";
      } else if (index < decided) {
        if (event.choice[index] === 1) {
          classes.push("taken");
          flag = "已选";
        } else {
          classes.push("skipped");
          flag = "不选";
        }
      } else if (index === currentIndex) {
        classes.push("current");
        flag = "当前";
      }
      return `<div class="${classes.join(" ")}">
        <span class="item-index">${index + 1}</span>
        <div class="item-main">
          <div class="item-title">第 ${index + 1} 件</div>
          <div class="item-meta">体积 ${item[0]} · 价值 ${item[1]}</div>
        </div>
        <span class="item-flag">${flag}</span>
      </div>`;
    }).join("") || `<p class="empty">当前没有物品，最大价值为 0。</p>`;

    byId("itemLabel").textContent = event.type === "done"
      ? "搜索已结束"
      : currentIndex >= 0 && currentIndex < items.length
        ? `当前考虑第 ${currentIndex + 1} 件`
        : "尚未开始决策";
  }

  function renderTree(event, index) {
    const view = buildTreeView(model.events, index);
    const leaves = layoutTree(view.root);
    const xGap = items.length <= 4 ? 86 : 74;
    const yGap = 62;
    const padX = 48;
    const padY = 30;
    const width = Math.max(320, padX * 2 + (leaves - 1) * xGap);
    const height = padY * 2 + items.length * yGap + 28;
    const currentPath = new Set();
    const walker = view.currentKey;
    for (let i = 0; i <= walker.length; i += 1) {
      currentPath.add(walker.slice(0, i));
    }

    const edges = [];
    const nodes = [];

    function visit(node) {
      const x = padX + node.x * xGap;
      const y = padY + node.y * yGap;
      const key = pathKey(node.choice);
      const classes = ["tree-node"];
      if (currentPath.has(key)) classes.push("on-path");
      if (key === view.currentKey) classes.push("current");
      if (node.best) classes.push("best");
      if (node.bound) classes.push("bound");
      const mark = node.bound ? " ×" : node.best ? " ★" : "";
      nodes.push(`<button type="button" class="${classes.join(" ")}" data-step="${node.step}"
        style="left:${x}px;top:${y}px" title="回到路径 ${pathLabel(node.choice)}">${pathLabel(node.choice)}${mark}</button>`);

      node.children.forEach(child => {
        const cx = padX + child.x * xGap;
        const cy = padY + child.y * yGap;
        const prune = child.kind === "prune";
        const active = prune && view.activePrune &&
          view.activePrune.parentKey === key && view.activePrune.step === child.step;
        const onPath = !prune && currentPath.has(key) && currentPath.has(pathKey(child.node.choice));
        edges.push(`<line x1="${x}" y1="${y + 12}" x2="${cx}" y2="${cy - 12}"
          stroke="${prune ? "#c45b57" : onPath ? "#176c5d" : "#9bb0a8"}"
          stroke-width="${onPath ? 2.4 : 1.5}"
          stroke-dasharray="${prune ? "4 3" : "0"}"/>`);
        if (!prune) {
          nodes.push(`<span class="tree-edge-label" style="left:${(x + cx) / 2}px;top:${(y + cy) / 2}px">${child.bit === 1 ? "选" : "不选"}</span>`);
        }
        if (prune) {
          nodes.push(`<button type="button" class="tree-stub${active ? " current" : ""}" data-step="${child.step}"
            style="left:${cx}px;top:${cy}px" title="选入后超重，未进入该分支">${child.label}</button>`);
        } else {
          visit(child.node);
        }
      });
    }

    visit(view.root);

    byId("searchTree").innerHTML = `<div class="tree-canvas" style="width:${width}px;height:${height}px">
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${edges.join("")}</svg>
      ${nodes.join("")}
    </div>`;

    byId("treeLabel").textContent = event.type === "done"
      ? "搜索结束，可点击结点回看"
      : `当前结点 ${pathLabel(view.currentKey === "" ? [] : view.currentKey.split("").map(Number))}`;

    const scroller = byId("searchTree");
    const current = scroller.querySelector(".tree-node.current, .tree-stub.current");
    if (current) {
      const left = current.offsetLeft - scroller.clientWidth / 2;
      const top = current.offsetTop - scroller.clientHeight / 2;
      scroller.scrollTo({ left: Math.max(0, left), top: Math.max(0, top) });
    }
  }

  function renderState(event) {
    byId("choicePath").textContent = "[" + event.choice.join(", ") + "]";
    byId("cwValue").textContent = String(event.cw);
    byId("cpValue").textContent = String(event.cp);
    byId("bestValue").textContent = String(event.best);
    byId("remainValue").textContent = String(event.remain);

    const checks = [];
    if (event.type === "start") {
      byId("checkTitle").textContent = "当前判断";
      byId("checkDetails").innerHTML = `<div class="check-empty">先准备后缀价值和，再从空方案开始搜索。</div>`;
      return;
    }
    if (event.type === "done") {
      byId("checkTitle").textContent = "当前判断";
      byId("checkDetails").innerHTML = `<div class="check-empty">搜索结束，最大价值为 ${event.best}。</div>`;
      return;
    }

    checks.push({
      name: "更新最优值",
      detail: `cp=${event.cp}，best=${event.best}`,
      result: event.type === "update" ? "已更新" : event.cp > event.best ? "可以更新" : "保持",
      tone: event.type === "update" ? "success" : ""
    });

    if (event.i === items.length || event.type === "leaf") {
      checks.push({
        name: "是否到达叶结点",
        detail: `i=${event.i}，n=${items.length}`,
        result: event.i === items.length ? "已完成" : "继续",
        tone: event.type === "leaf" ? "success" : ""
      });
    } else {
      checks.push({
        name: "上界检查",
        detail: `${event.cp}+${event.remain}=${event.bound} 与 best=${event.best}`,
        result: event.bound <= event.best ? "剪枝" : "继续",
        tone: event.type === "bound" || event.bound <= event.best ? "conflict" : ""
      });
    }

    if (event.volume !== undefined) {
      const overweight = event.type === "overweight" || (event.type !== "take" && event.cw + event.volume > capacity);
      checks.push({
        name: "容量检查",
        detail: event.type === "take"
          ? `选入后体积 ${event.cw} ≤ ${capacity}`
          : `${event.cw}+${event.volume}=${event.cw + event.volume} 与容量 ${capacity}`,
        result: event.type === "overweight" ? "超重" : event.type === "take" ? "已选入" : overweight ? "将超重" : "可以选入",
        tone: event.type === "overweight" ? "conflict" : event.type === "take" ? "success" : ""
      });
    }

    byId("checkTitle").textContent = "当前判断";
    byId("checkDetails").innerHTML = checks.map(check => `<div class="check${check.tone ? " " + check.tone : ""}">
      <span>${check.name}</span><strong>${check.result}</strong>
      <small>${check.detail}</small>
    </div>`).join("");
  }

  function renderCode(event) {
    byId("codePanel").innerHTML = CODE_LINES.map(line => {
      const hot = line.hot.includes(event.type) ||
        ((event.type === "undo-take" || event.type === "undo-skip") && line.hot.includes("return"));
      return `<span class="code-line${hot ? " hot" : ""}">${escapeHtml(line.text || " ")}</span>`;
    }).join("");
    const firstHot = byId("codePanel").querySelector(".code-line.hot");
    if (firstHot) firstHot.scrollIntoView({ block: "nearest" });
  }

  function escapeHtml(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }

  function renderCounters(event) {
    byId("visitedCount").textContent = event.visited;
    byId("overweightCount").textContent = event.overweight;
    byId("boundCount").textContent = event.bounds;
    byId("updateCount").textContent = event.updates;
    byId("bestMetric").textContent = event.best;
  }

  function renderSolutions(event, index) {
    const updates = model.events
      .map((item, step) => ({ item, step }))
      .filter(entry => entry.item.type === "update" && entry.step <= index);

    byId("btnNextPrune").disabled = !model.pruneSteps.some(step => step > index);
    byId("btnNextBest").disabled = !model.updateSteps.some(step => step > index);

    if (!updates.length) {
      byId("solutions").innerHTML = `<p class="empty">${event.type === "done" ? "本次搜索没有得到正价值方案。" : "当前价值超过 best 后，这里将记录更新过程。"}</p>`;
      return;
    }

    byId("solutions").innerHTML = updates.map((entry, i) => {
      const active = entry.step === index ? ' aria-current="step"' : "";
      const ids = selectedIds(entry.item.choice);
      return `<button type="button" class="solution-link" data-step="${entry.step}"${active}>
        <span>更新 ${i + 1} · best=${entry.item.best}</span>
        <code>${ids.length ? "选 " + ids.join("、") : "空方案"}</code>
      </button>`;
    }).join("");
  }

  const player = createStepPlayer((event, index) => {
    renderEvent(event);
    renderBag(event);
    renderTree(event, index);
    renderState(event);
    renderCode(event);
    renderCounters(event);
    renderSolutions(event, index);
    lastIndex = index;
  });

  function load(nextItems, nextCapacity) {
    items = nextItems;
    capacity = nextCapacity;
    lastIndex = -1;
    model = buildKnapsackTimeline(items, capacity);
    player.load(model.events);
  }

  function jumpToNext(steps) {
    const step = steps.find(value => value > player.index);
    if (step !== undefined) player.goTo(step);
  }

  byId("btnNextPrune").addEventListener("click", () => jumpToNext(model.pruneSteps));
  byId("btnNextBest").addEventListener("click", () => jumpToNext(model.updateSteps));
  byId("solutions").addEventListener("click", event => {
    const button = event.target.closest("button[data-step]");
    if (button) player.goTo(Number(button.dataset.step));
  });
  byId("searchTree").addEventListener("click", event => {
    const button = event.target.closest("button[data-step]");
    if (button) player.goTo(Number(button.dataset.step));
  });

  byId("inputForm").addEventListener("submit", event => {
    event.preventDefault();
    player.pause();
    try {
      const nextItems = parseItems(byId("itemInput").value);
      const nextCapacity = parseCapacity(byId("capacityInput").value);
      byId("inputError").hidden = true;
      byId("itemInput").removeAttribute("aria-invalid");
      byId("capacityInput").removeAttribute("aria-invalid");
      load(nextItems, nextCapacity);
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("itemInput").setAttribute("aria-invalid", "true");
    }
  });

  load(DEFAULT_ITEMS.map(item => [...item]), DEFAULT_CAPACITY);
}
