/* Queue-style and best-first branch and bound for the first ship's maximum load. */
const DEFAULT_WEIGHTS = [6, 5, 4];
const DEFAULT_C1 = 10;
const DEFAULT_C2 = 5;
const SAMPLE_WEIGHTS = [90, 80, 40, 30, 20, 12, 10];
const SAMPLE_C1 = 152;
const SAMPLE_C2 = 130;

function suffixWeights(weights) {
  const suffix = Array(weights.length + 1).fill(0);
  for (let i = weights.length - 1; i >= 0; i -= 1) {
    suffix[i] = suffix[i + 1] + weights[i];
  }
  return suffix;
}

function upperBound(cw, index, suffix, capacity) {
  return Math.min(capacity, cw + suffix[index]);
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

function cloneLive(live, strategy) {
  const nodes = live.map(node => ({
    choice: [...node.choice],
    cw: node.cw,
    bound: node.bound,
    order: node.order,
    i: node.i
  }));
  if (strategy === "best") {
    nodes.sort((a, b) => b.bound - a.bound || a.order - b.order);
  }
  return nodes;
}

function buildLoadingTimeline(weights, c1, strategy) {
  const events = [];
  const pruneSteps = [];
  const updateSteps = [];
  const suffix = suffixWeights(weights);
  const n = weights.length;
  let best = 0;
  let bestChoice = Array(n).fill(0);
  let order = 0;
  let expanded = 0;
  let overweight = 0;
  let bounds = 0;
  let updates = 0;
  const live = [];

  function record(type, extra = {}) {
    if (type === "overweight" || type === "bound" || type === "prune") pruneSteps.push(events.length);
    if (type === "update") updateSteps.push(events.length);
    events.push({
      type,
      best,
      bestChoice: [...bestChoice],
      live: cloneLive(live, strategy),
      expanded,
      overweight,
      bounds,
      updates,
      suffix: [...suffix],
      ...extra
    });
  }

  function makeNode(i, cw, choice) {
    const node = {
      i,
      cw,
      choice: [...choice],
      remain: suffix[i],
      bound: upperBound(cw, i, suffix, c1),
      order
    };
    order += 1;
    return node;
  }

  function push(node) {
    live.push(node);
  }

  function pop() {
    if (strategy === "best") {
      live.sort((a, b) => b.bound - a.bound || a.order - b.order);
    }
    return live.shift();
  }

  function consider(cw, choice, i, extra) {
    if (cw > best) {
      best = cw;
      bestChoice = choice.concat(Array(n - choice.length).fill(0));
      updates += 1;
      record("update", { i, cw, choice: [...choice], remain: suffix[Math.min(i, n)], bound: upperBound(cw, Math.min(i, n), suffix, c1), ...extra });
      return true;
    }
    return false;
  }

  record("start", { i: 0, cw: 0, choice: [], remain: suffix[0], bound: upperBound(0, 0, suffix, c1) });
  if (n === 0) {
    record("done", { i: 0, cw: 0, choice: [], remain: 0, bound: 0 });
    return { events, pruneSteps, updateSteps, suffix, best, bestChoice };
  }
  push(makeNode(0, 0, []));
  record("enqueue", {
    i: 0, cw: 0, choice: [], remain: suffix[0], bound: upperBound(0, 0, suffix, c1),
    reason: "root"
  });

  while (live.length) {
    const node = pop();
    if (node.bound <= best) {
      bounds += 1;
      record("prune", {
        i: node.i, cw: node.cw, choice: [...node.choice],
        remain: node.remain, bound: node.bound
      });
      continue;
    }

    expanded += 1;
    record("expand", {
      i: node.i, cw: node.cw, choice: [...node.choice],
      remain: node.remain, bound: node.bound
    });
    consider(node.cw, node.choice, node.i, { from: "expand" });

    if (node.i === n) continue;

    const weight = weights[node.i];
    if (node.cw + weight <= c1) {
      const childChoice = node.choice.concat(1);
      const childWeight = node.cw + weight;
      const child = makeNode(node.i + 1, childWeight, childChoice);
      record("load", {
        i: node.i, cw: childWeight, choice: childChoice,
        remain: child.remain, bound: child.bound, weight
      });
      consider(childWeight, childChoice, node.i + 1, { from: "load", weight });
      if (node.i + 1 < n) {
        if (child.bound > best) {
          push(child);
          record("enqueue", {
            i: child.i, cw: child.cw, choice: [...child.choice],
            remain: child.remain, bound: child.bound, reason: "load"
          });
        } else {
          bounds += 1;
          record("bound", {
            i: child.i, cw: child.cw, choice: [...child.choice],
            remain: child.remain, bound: child.bound, reason: "load"
          });
        }
      }
    } else {
      overweight += 1;
      record("overweight", {
        i: node.i, cw: node.cw, choice: [...node.choice],
        remain: node.remain, bound: node.bound, weight
      });
    }

    const skipChoice = node.choice.concat(0);
    if (node.i + 1 === n) {
      record("skip", {
        i: node.i, cw: node.cw, choice: skipChoice,
        remain: 0, bound: upperBound(node.cw, n, suffix, c1), weight, leaf: true
      });
      consider(node.cw, skipChoice, n, { from: "skip", weight });
    } else {
      const skip = makeNode(node.i + 1, node.cw, skipChoice);
      record("skip", {
        i: node.i, cw: node.cw, choice: skipChoice,
        remain: skip.remain, bound: skip.bound, weight, leaf: false
      });
      if (skip.bound > best) {
        push(skip);
        record("enqueue", {
          i: skip.i, cw: skip.cw, choice: [...skip.choice],
          remain: skip.remain, bound: skip.bound, reason: "skip"
        });
      } else {
        bounds += 1;
        record("bound", {
          i: skip.i, cw: skip.cw, choice: [...skip.choice],
          remain: skip.remain, bound: skip.bound, reason: "skip"
        });
      }
    }
  }

  record("done", {
    i: n, cw: best, choice: [...bestChoice],
    remain: 0, bound: best
  });
  return { events, pruneSteps, updateSteps, suffix, best, bestChoice };
}

function parseWeights(raw) {
  const text = raw.trim();
  if (!text) return [];
  if (!/^[\d\s,，;；]+$/.test(text)) {
    throw new Error("请写出集装箱重量，例如 6, 5, 4。");
  }
  const weights = text.split(/[\s,，;；]+/).filter(Boolean).map(Number);
  if (weights.some(weight => !Number.isInteger(weight) || weight < 1 || weight > 200)) {
    throw new Error("每个集装箱重量需为 1–200 的整数。");
  }
  if (weights.length > 7) {
    throw new Error("为了便于课堂观察子集树，演示最多支持 7 个集装箱。");
  }
  return weights;
}

function parseCapacity(raw, label) {
  if (!/^\d+$/.test(String(raw).trim())) {
    throw new Error(`请输入 0–400 的整数作为${label}。`);
  }
  const capacity = Number(raw);
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 400) {
    throw new Error(`为了便于课堂观察，${label}支持 0–400。`);
  }
  return capacity;
}

const QUEUE_CODE = [
  { text: "from collections import deque", hot: ["start"] },
  { text: "", hot: [] },
  { text: "def max_loading_bfs(weights, capacity):", hot: ["start"] },
  { text: "    n = len(weights)", hot: ["start"] },
  { text: "    suffix = [0] * (n + 1)", hot: ["start"] },
  { text: "    for i in range(n - 1, -1, -1):", hot: ["start"] },
  { text: "        suffix[i] = suffix[i + 1] + weights[i]", hot: ["start"] },
  { text: "    best = 0", hot: ["start"] },
  { text: "    live = deque([(0, 0, [])])", hot: ["start", "root-enqueue"] },
  { text: "", hot: [] },
  { text: "    while live:", hot: ["expand", "prune", "done"] },
  { text: "        i, cw, choice = live.popleft()", hot: ["expand", "prune"] },
  { text: "        if min(capacity, cw + suffix[i]) <= best:", hot: ["prune"] },
  { text: "            continue", hot: ["prune"] },
  { text: "        if cw > best:", hot: ["update"] },
  { text: "            best = cw", hot: ["update"] },
  { text: "        if i == n:", hot: ["expand"] },
  { text: "            continue", hot: ["expand"] },
  { text: "        if cw + weights[i] <= capacity:", hot: ["load", "overweight"] },
  { text: "            next_weight = cw + weights[i]", hot: ["load"] },
  { text: "            if next_weight > best:", hot: ["update"] },
  { text: "                best = next_weight", hot: ["update"] },
  { text: "            if i + 1 < n and min(capacity, next_weight + suffix[i + 1]) > best:", hot: ["load", "bound"] },
  { text: "                live.append((i + 1, next_weight, choice + [1]))", hot: ["enqueue"] },
  { text: "        if i + 1 == n:", hot: ["skip"] },
  { text: "            if cw > best:", hot: ["update"] },
  { text: "                best = cw", hot: ["update"] },
  { text: "        elif min(capacity, cw + suffix[i + 1]) > best:", hot: ["skip", "bound"] },
  { text: "            live.append((i + 1, cw, choice + [0]))", hot: ["enqueue"] },
  { text: "    return best", hot: ["done"] }
];

const BEST_CODE = [
  { text: "import heapq", hot: ["start"] },
  { text: "", hot: [] },
  { text: "def max_loading_best(weights, capacity):", hot: ["start"] },
  { text: "    n = len(weights)", hot: ["start"] },
  { text: "    suffix = [0] * (n + 1)", hot: ["start"] },
  { text: "    for i in range(n - 1, -1, -1):", hot: ["start"] },
  { text: "        suffix[i] = suffix[i + 1] + weights[i]", hot: ["start"] },
  { text: "    best = 0", hot: ["start"] },
  { text: "    order = 0", hot: ["start"] },
  { text: "    live = []", hot: ["start"] },
  { text: "    heapq.heappush(live, (-min(capacity, suffix[0]), 0, 0, 0, []))", hot: ["start", "root-enqueue"] },
  { text: "", hot: [] },
  { text: "    while live:", hot: ["expand", "prune", "done"] },
  { text: "        _, _, i, cw, choice = heapq.heappop(live)", hot: ["expand", "prune"] },
  { text: "        if min(capacity, cw + suffix[i]) <= best:", hot: ["prune"] },
  { text: "            continue", hot: ["prune"] },
  { text: "        if cw > best:", hot: ["update"] },
  { text: "            best = cw", hot: ["update"] },
  { text: "        if i == n:", hot: ["expand"] },
  { text: "            continue", hot: ["expand"] },
  { text: "        if cw + weights[i] <= capacity:", hot: ["load", "overweight"] },
  { text: "            next_weight = cw + weights[i]", hot: ["load"] },
  { text: "            if next_weight > best:", hot: ["update"] },
  { text: "                best = next_weight", hot: ["update"] },
  { text: "            child_bound = min(capacity, next_weight + suffix[i + 1])", hot: ["load", "bound"] },
  { text: "            if i + 1 < n and child_bound > best:", hot: ["load", "bound"] },
  { text: "                order += 1", hot: ["enqueue"] },
  { text: "                heapq.heappush(live, (-child_bound, order, i + 1, next_weight, choice + [1]))", hot: ["enqueue"] },
  { text: "        if i + 1 == n:", hot: ["skip"] },
  { text: "            if cw > best:", hot: ["update"] },
  { text: "                best = cw", hot: ["update"] },
  { text: "        else:", hot: ["skip"] },
  { text: "            child_bound = min(capacity, cw + suffix[i + 1])", hot: ["skip", "bound"] },
  { text: "            if child_bound > best:", hot: ["skip", "bound"] },
  { text: "                order += 1", hot: ["enqueue"] },
  { text: "                heapq.heappush(live, (-child_bound, order, i + 1, cw, choice + [0]))", hot: ["enqueue"] },
  { text: "    return best", hot: ["done"] }
];

function buildTreeView(events, index) {
  const root = {
    choice: [], children: [], best: false, bound: false, leaf: false,
    cw: 0, cp: 0, step: 0
  };
  const nodes = new Map([["", root]]);
  let currentKey = "";
  let activePrune = null;

  function ensureNode(choice, step, cw) {
    const key = pathKey(choice);
    if (!nodes.has(key)) {
      const node = {
        choice: [...choice], children: [], best: false, bound: false, leaf: false,
        cw, step
      };
      nodes.set(key, node);
      const parent = ensureNode(choice.slice(0, -1), step, cw);
      parent.children.push({ bit: choice[choice.length - 1], kind: "branch", node });
    }
    return nodes.get(key);
  }

  function addPrune(choice, step, label) {
    const parent = ensureNode(choice, step, 0);
    const exists = parent.children.some(child => child.kind === "prune" && child.label === label);
    if (!exists) parent.children.push({ kind: "prune", label, step });
    activePrune = { parentKey: pathKey(choice), label, step };
  }

  for (let step = 0; step <= index; step += 1) {
    const event = events[step];
    if (event.type !== "overweight") activePrune = null;

    if (event.type === "start" || event.type === "expand" || event.type === "enqueue") {
      currentKey = pathKey(event.choice);
      const node = ensureNode(event.choice, step, event.cw);
      node.cw = event.cw;
    }
    if (event.type === "update") {
      const node = ensureNode(event.choice, step, event.cw);
      node.best = true;
      currentKey = pathKey(event.choice);
    }
    if (event.type === "load" || event.type === "skip") {
      ensureNode(event.choice, step, event.cw);
      currentKey = pathKey(event.choice);
      if (event.choice.length === events[0].suffix.length - 1) {
        ensureNode(event.choice, step, event.cw).leaf = true;
      }
    }
    if (event.type === "overweight") {
      currentKey = pathKey(event.choice);
      addPrune(event.choice, step, "超重");
    }
    if (event.type === "bound" || event.type === "prune") {
      const node = ensureNode(event.choice, step, event.cw);
      node.bound = true;
      currentKey = pathKey(event.choice);
    }
    if (event.type === "done") currentKey = pathKey(event.bestChoice);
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

function mountLoadingDemo() {
  const byId = id => document.getElementById(id);

  let weights = [...DEFAULT_WEIGHTS];
  let c1 = DEFAULT_C1;
  let c2 = DEFAULT_C2;
  let strategy = "bfs";
  let model;
  let lastIndex = -1;

  function setEvent(phase, tone, title, text) {
    byId("phase").textContent = phase;
    byId("phase").dataset.tone = tone;
    byId("eventTitle").textContent = title;
    byId("eventText").textContent = text;
  }

  function boxName(index) {
    return `第 ${index + 1} 箱`;
  }

  function liveText(event) {
    if (!event.live.length) return "空";
    return event.live.map(node => `${pathLabel(node.choice)}(U=${node.bound})`).join(strategy === "bfs" ? " → " : " ＞ ");
  }

  function renderEvent(event) {
    const path = pathLabel(event.choice);
    const selected = selectedIds(event.choice);
    const selectedText = selected.length ? selected.join("、") : "无";
    const modeName = strategy === "bfs" ? "队列" : "优先队列";

    switch (event.type) {
      case "start":
        setEvent("准备", "", "从空方案开始搜索",
          `第一艘船容量 ${c1}，后缀重量为 [${model.suffix.join(", ")}]。先把根结点放入${modeName}。`);
        break;
      case "enqueue":
        setEvent("入队", "success", `活结点 ${path} 进入${modeName}`,
          event.reason === "root"
            ? `根结点上界为 ${event.bound}。${strategy === "bfs" ? "队列按生成顺序扩展。" : "优先队列每次取出上界最大的结点。"}`
            : `当前重量 ${event.cw}，上界 ${event.bound}，仍可能超过 best=${event.best}，因此保留为活结点。`);
        break;
      case "expand":
        setEvent("扩展", "", `扩展结点 ${path}`,
          `当前重量 ${event.cw}，上界 ${event.bound}。已装入第一艘船的箱子：${selectedText}。接着尝试装入或留下${event.i < weights.length ? boxName(event.i) : "后续箱子"}。`);
        break;
      case "update":
        setEvent("更新", "success", `best 更新为 ${event.best}`,
          `第一艘船当前重量 ${event.cw} 高于原先的最优装载。后面的箱子即使全部留给第二艘船，这个重量也已经可行。`);
        break;
      case "load":
        setEvent("装入", "success", `把${boxName(event.i)}装入第一艘船`,
          `第一艘船重量变成 ${event.cw}。树上沿左分支走到 ${path}，上界为 ${event.bound}。`);
        break;
      case "overweight":
        setEvent("超重剪枝", "danger", `${boxName(event.i)}不能装入第一艘船`,
          `当前重量 ${event.cw} 加上 ${event.weight} 变成 ${event.cw + event.weight}，超过容量 ${c1}。装入分支被剪掉，接着生成留给第二艘船的分支。`);
        break;
      case "skip":
        setEvent("留下", "", `把${boxName(event.i)}留给第二艘船`,
          `第一艘船重量保持 ${event.cw}。树上沿右分支走到 ${path}，上界为 ${event.bound}。`);
        break;
      case "bound":
        setEvent("上界剪枝", "danger", `结点 ${path} 的上界无法超过 best=${event.best}`,
          `即使继续装载，第一艘船最多达到 ${event.bound}。因为 ${event.bound}≤${event.best}，这个子结点不再进入活结点表。`);
        break;
      case "prune":
        setEvent("上界剪枝", "danger", `取出的结点 ${path} 已经没有希望`,
          `它入队时上界还可能改进答案，但现在 best=${event.best}，而上界只有 ${event.bound}。取出后直接丢弃，不再扩展。`);
        break;
      case "done":
        setEvent("完成", "success", `搜索结束，第一艘船最大装载重量为 ${event.best}`,
          "活结点表已空。可以点击树上的结点或下方更新记录回看，再检查剩余箱子能否装入第二艘船。");
        break;
    }
  }

  function renderShips(event) {
    const decided = event.choice.length;
    const currentIndex = event.type === "done" || event.type === "start" ? -1 : event.i;
    const fill = c1 === 0 ? 0 : Math.min(100, (event.cw / c1) * 100);
    const fillClass = event.cw > c1 ? "over" : event.cw === c1 && c1 > 0 ? "full" : "";
    const remainWeight = model.suffix[0] - event.best;
    const secondFill = c2 === 0 ? 0 : Math.min(100, (remainWeight / Math.max(c2, 1)) * 100);

    byId("weightLabel").textContent = `${event.cw} / ${c1}`;
    byId("bestLabel").textContent = String(event.best);
    byId("capacityFill").style.width = `${fill}%`;
    byId("capacityFill").className = `capacity-fill${fillClass ? " " + fillClass : ""}`;
    byId("secondLabel").textContent = event.type === "done"
      ? `${remainWeight} / ${c2}`
      : `待判定 / ${c2}`;
    byId("secondFill").style.width = event.type === "done" ? `${Math.min(100, secondFill)}%` : "0%";
    byId("secondFill").className = `capacity-fill${event.type === "done" && remainWeight > c2 ? " over" : event.type === "done" ? " full" : ""}`;

    byId("itemList").innerHTML = weights.map((weight, index) => {
      const classes = ["item-card"];
      let flag = "未决定";
      const acting = index === currentIndex && ["expand", "load", "skip", "overweight"].includes(event.type);
      if (acting && event.type === "overweight") {
        classes.push("overweight");
        flag = "超重";
      } else if (acting && event.type === "load") {
        classes.push("taken");
        flag = "本步装入";
      } else if (acting && event.type === "skip") {
        classes.push("skipped");
        flag = "本步留下";
      } else if (index < decided) {
        if (event.choice[index] === 1) {
          classes.push("taken");
          flag = "第一艘船";
        } else {
          classes.push("skipped");
          flag = "第二艘船";
        }
      } else if (index === currentIndex) {
        classes.push("current");
        flag = "当前";
      }
      return `<div class="${classes.join(" ")}">
        <span class="item-index">${index + 1}</span>
        <div class="item-main">
          <div class="item-title">第 ${index + 1} 箱</div>
          <div class="item-meta">重量 ${weight}</div>
        </div>
        <span class="item-flag">${flag}</span>
      </div>`;
    }).join("") || `<p class="empty">当前没有集装箱，第一艘船装载重量为 0。</p>`;

    byId("itemLabel").textContent = event.type === "done"
      ? "搜索已结束"
      : currentIndex >= 0 && currentIndex < weights.length
        ? `当前考虑第 ${currentIndex + 1} 箱`
        : "尚未开始决策";
  }

  function renderLive(event) {
    byId("liveTitle").textContent = strategy === "bfs" ? "活结点队列" : "活结点优先队列";
    byId("liveHint").textContent = strategy === "bfs"
      ? "队首在左侧，按生成顺序扩展。"
      : "按上界从大到小排列，上界相同则先生成者优先。";
    if (!event.live.length) {
      byId("liveList").innerHTML = `<p class="empty">${event.type === "done" ? "活结点表已空，搜索结束。" : "当前没有等待扩展的活结点。"}</p>`;
      return;
    }
    byId("liveList").innerHTML = event.live.map((node, index) => {
      const current = event.type !== "done" && pathKey(node.choice) === pathKey(event.choice) && event.type === "expand";
      return `<div class="live-card${index === 0 ? " next" : ""}${current ? " current" : ""}">
        <strong>${pathLabel(node.choice)}</strong>
        <span>cw=${node.cw}</span>
        <span>U=${node.bound}</span>
      </div>`;
    }).join("");
  }

  function renderTree(event, index) {
    const view = buildTreeView(model.events, index);
    const leaves = layoutTree(view.root);
    const xGap = weights.length <= 4 ? 86 : 70;
    const yGap = 62;
    const padX = 48;
    const padY = 30;
    const width = Math.max(320, padX * 2 + (leaves - 1) * xGap);
    const height = padY * 2 + Math.max(weights.length, 1) * yGap + 28;
    const currentPath = new Set();
    for (let i = 0; i <= view.currentKey.length; i += 1) {
      currentPath.add(view.currentKey.slice(0, i));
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
          nodes.push(`<span class="tree-edge-label" style="left:${(x + cx) / 2}px;top:${(y + cy) / 2}px">${child.bit === 1 ? "装入" : "留下"}</span>`);
        }
        if (prune) {
          nodes.push(`<button type="button" class="tree-stub${active ? " current" : ""}" data-step="${child.step}"
            style="left:${cx}px;top:${cy}px" title="装入后超重，未进入该分支">${child.label}</button>`);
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
    byId("bestValue").textContent = String(event.best);
    byId("remainValue").textContent = String(event.remain);
    byId("boundValue").textContent = String(event.bound);
    byId("liveValue").textContent = liveText(event);

    if (event.type === "start") {
      byId("checkDetails").innerHTML = `<div class="check-empty">先计算后缀重量，再把根结点放入活结点表。</div>`;
      return;
    }
    if (event.type === "done") {
      const total = model.suffix[0];
      const remain = total - event.best;
      const ok = remain <= c2;
      byId("checkDetails").innerHTML = `<div class="check-empty">第一艘船最大装载 ${event.best}。剩余重量 ${remain} ${ok ? "不超过" : "超过"}第二艘船容量 ${c2}，因此${ok ? "可以装载" : "无法装载"}。</div>`;
      return;
    }

    const checks = [{
      name: "更新最优重量",
      detail: `cw=${event.cw}，best=${event.best}`,
      result: event.type === "update" ? "已更新" : event.cw > event.best ? "可以更新" : "保持",
      tone: event.type === "update" ? "success" : ""
    }, {
      name: "上界检查",
      detail: `U=${event.bound} 与 best=${event.best}`,
      result: event.bound <= event.best ? "剪枝" : "继续",
      tone: event.type === "bound" || event.type === "prune" || event.bound <= event.best ? "conflict" : ""
    }];

    if (event.weight !== undefined) {
      checks.push({
        name: "容量检查",
        detail: event.type === "load"
          ? `装入后重量 ${event.cw} ≤ ${c1}`
          : `${event.cw}+${event.weight}=${event.cw + event.weight} 与容量 ${c1}`,
        result: event.type === "overweight" ? "超重" : event.type === "load" ? "已装入" : "本步留下",
        tone: event.type === "overweight" ? "conflict" : event.type === "load" ? "success" : ""
      });
    }

    byId("checkDetails").innerHTML = checks.map(check => `<div class="check${check.tone ? " " + check.tone : ""}">
      <span>${check.name}</span><strong>${check.result}</strong>
      <small>${check.detail}</small>
    </div>`).join("");
  }

  function renderCode(event) {
    const lines = strategy === "bfs" ? QUEUE_CODE : BEST_CODE;
    const hotType = event.type === "enqueue" && event.reason === "root" ? "root-enqueue" : event.type;
    byId("codePanel").innerHTML = lines.map(line => {
      const hot = line.hot.includes(hotType);
      return `<span class="code-line${hot ? " hot" : ""}">${escapeHtml(line.text || " ")}</span>`;
    }).join("");
    const firstHot = byId("codePanel").querySelector(".code-line.hot");
    if (firstHot) firstHot.scrollIntoView({ block: "nearest" });
  }

  function escapeHtml(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }

  function renderCounters(event) {
    byId("visitedCount").textContent = event.expanded;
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
      byId("solutions").innerHTML = `<p class="empty">${event.type === "done" ? "本次搜索没有得到正重量方案。" : "第一艘船出现更大可行重量后，这里将记录更新过程。"}</p>`;
      return;
    }

    byId("solutions").innerHTML = updates.map((entry, i) => {
      const active = entry.step === index ? ' aria-current="step"' : "";
      const ids = selectedIds(entry.item.bestChoice);
      return `<button type="button" class="solution-link" data-step="${entry.step}"${active}>
        <span>更新 ${i + 1} · best=${entry.item.best}</span>
        <code>${ids.length ? "装 " + ids.join("、") : "空方案"}</code>
      </button>`;
    }).join("");
  }

  const player = createStepPlayer((event, index) => {
    renderEvent(event);
    renderShips(event);
    renderLive(event);
    renderTree(event, index);
    renderState(event);
    renderCode(event);
    renderCounters(event);
    renderSolutions(event, index);
    lastIndex = index;
  });

  function load(nextWeights, nextC1, nextC2, nextStrategy = strategy) {
    weights = nextWeights;
    c1 = nextC1;
    c2 = nextC2;
    strategy = nextStrategy;
    lastIndex = -1;
    model = buildLoadingTimeline(weights, c1, strategy);
    byId("modeBfs").setAttribute("aria-pressed", String(strategy === "bfs"));
    byId("modeBest").setAttribute("aria-pressed", String(strategy === "best"));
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
  byId("modeBfs").addEventListener("click", () => load(weights, c1, c2, "bfs"));
  byId("modeBest").addEventListener("click", () => load(weights, c1, c2, "best"));
  byId("btnSampleSmall").addEventListener("click", () => {
    byId("weightInput").value = DEFAULT_WEIGHTS.join(", ");
    byId("c1Input").value = String(DEFAULT_C1);
    byId("c2Input").value = String(DEFAULT_C2);
    load([...DEFAULT_WEIGHTS], DEFAULT_C1, DEFAULT_C2, strategy);
  });
  byId("btnSampleFull").addEventListener("click", () => {
    byId("weightInput").value = SAMPLE_WEIGHTS.join(", ");
    byId("c1Input").value = String(SAMPLE_C1);
    byId("c2Input").value = String(SAMPLE_C2);
    load([...SAMPLE_WEIGHTS], SAMPLE_C1, SAMPLE_C2, strategy);
  });

  byId("inputForm").addEventListener("submit", event => {
    event.preventDefault();
    player.pause();
    try {
      const nextWeights = parseWeights(byId("weightInput").value);
      const nextC1 = parseCapacity(byId("c1Input").value, "第一艘船容量");
      const nextC2 = parseCapacity(byId("c2Input").value, "第二艘船容量");
      byId("inputError").hidden = true;
      byId("weightInput").removeAttribute("aria-invalid");
      byId("c1Input").removeAttribute("aria-invalid");
      byId("c2Input").removeAttribute("aria-invalid");
      load(nextWeights, nextC1, nextC2, strategy);
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("weightInput").setAttribute("aria-invalid", "true");
    }
  });

  load([...DEFAULT_WEIGHTS], DEFAULT_C1, DEFAULT_C2, "bfs");
}
