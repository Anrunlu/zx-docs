/* Queue-style and best-first branch and bound for 01 knapsack. */
const DEFAULT_ITEMS = [[4, 7], [3, 5], [3, 5]];
const DEFAULT_CAPACITY = 6;
const SAMPLE_ITEMS = [[1, 2], [2, 4], [3, 4], [4, 5]];
const SAMPLE_CAPACITY = 5;

function densityOrder(items) {
  return items
    .map((item, index) => index)
    .sort((a, b) => items[b][1] / items[b][0] - items[a][1] / items[a][0] || a - b);
}

function fractionalBoundInfo(items, capacity, order, i, currentWeight, currentValue) {
  let remain = capacity - currentWeight;
  let bound = currentValue;
  const packs = [];

  for (const j of order) {
    if (j < i) continue;
    const [volume, value] = items[j];
    if (remain <= 0) break;
    if (volume <= remain) {
      remain -= volume;
      bound += value;
      packs.push({ index: j, volume, value, take: "full", fraction: 1, added: value });
    } else {
      const fraction = remain / volume;
      const added = value * fraction;
      bound += added;
      packs.push({ index: j, volume, value, take: "frac", fraction, added });
      remain = 0;
      break;
    }
  }

  return { bound, remainStart: capacity - currentWeight, packs, leftover: remain };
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

function almostEqual(a, b) {
  return Math.abs(a - b) < 1e-9;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return String(value);
  if (almostEqual(value, Math.round(value))) return String(Math.round(value));
  const thirds = Math.round(value * 3);
  if (almostEqual(thirds / 3, value) && thirds % 3 !== 0) return `${thirds}/3`;
  return String(Math.round(value * 100) / 100);
}

function formatDensity(volume, value) {
  return formatNumber(value / volume);
}

function cloneLive(live, strategy) {
  const nodes = live.map(node => ({
    choice: [...node.choice],
    cw: node.cw,
    cp: node.cp,
    bound: node.bound,
    order: node.order,
    i: node.i
  }));
  if (strategy === "best") {
    nodes.sort((a, b) => b.bound - a.bound || a.order - b.order);
  }
  return nodes;
}

function buildKnapsackBoundTimeline(items, capacity, strategy) {
  const events = [];
  const pruneSteps = [];
  const updateSteps = [];
  const order = densityOrder(items);
  const n = items.length;
  let best = 0;
  let bestChoice = Array(n).fill(0);
  let seq = 0;
  let expanded = 0;
  let overweight = 0;
  let bounds = 0;
  let updates = 0;
  const live = [];

  function boundOf(i, cw, cp) {
    return fractionalBoundInfo(items, capacity, order, i, cw, cp);
  }

  function record(type, extra = {}) {
    if (type === "overweight" || type === "bound" || type === "prune") pruneSteps.push(events.length);
    if (type === "update") updateSteps.push(events.length);
    const i = extra.i ?? 0;
    const cw = extra.cw ?? 0;
    const cp = extra.cp ?? 0;
    const info = extra.boundInfo || boundOf(Math.min(i, n), cw, cp);
    events.push({
      type,
      best,
      bestChoice: [...bestChoice],
      live: cloneLive(live, strategy),
      expanded,
      overweight,
      bounds,
      updates,
      order: [...order],
      i,
      cw,
      cp,
      remain: capacity - cw,
      bound: info.bound,
      boundInfo: info,
      ...extra
    });
  }

  function makeNode(i, cw, cp, choice) {
    const info = boundOf(i, cw, cp);
    const node = {
      i,
      cw,
      cp,
      choice: [...choice],
      bound: info.bound,
      boundInfo: info,
      order: seq
    };
    seq += 1;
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

  function consider(cw, cp, choice, i, extra) {
    if (cp > best) {
      best = cp;
      bestChoice = choice.concat(Array(n - choice.length).fill(0));
      updates += 1;
      record("update", {
        i,
        cw,
        cp,
        choice: [...choice],
        boundInfo: boundOf(Math.min(i, n), cw, cp),
        ...extra
      });
      return true;
    }
    return false;
  }

  const rootInfo = boundOf(0, 0, 0);
  record("start", { i: 0, cw: 0, cp: 0, choice: [], boundInfo: rootInfo });

  if (n === 0 || capacity <= 0) {
    record("done", { i: 0, cw: 0, cp: 0, choice: [], boundInfo: { bound: 0, remainStart: Math.max(capacity, 0), packs: [], leftover: Math.max(capacity, 0) } });
    return { events, pruneSteps, updateSteps, order, best, bestChoice };
  }

  push(makeNode(0, 0, 0, []));
  record("enqueue", {
    i: 0, cw: 0, cp: 0, choice: [], boundInfo: rootInfo, reason: "root"
  });

  while (live.length) {
    const node = pop();
    if (node.bound <= best) {
      bounds += 1;
      record("prune", {
        i: node.i, cw: node.cw, cp: node.cp, choice: [...node.choice],
        boundInfo: node.boundInfo
      });
      continue;
    }

    expanded += 1;
    record("expand", {
      i: node.i, cw: node.cw, cp: node.cp, choice: [...node.choice],
      boundInfo: node.boundInfo
    });
    consider(node.cw, node.cp, node.choice, node.i, { from: "expand" });

    if (node.i === n) continue;

    const [volume, value] = items[node.i];
    if (node.cw + volume <= capacity) {
      const childChoice = node.choice.concat(1);
      const childWeight = node.cw + volume;
      const childValue = node.cp + value;
      const child = makeNode(node.i + 1, childWeight, childValue, childChoice);
      record("load", {
        i: node.i, cw: childWeight, cp: childValue, choice: childChoice,
        boundInfo: child.boundInfo, volume, value
      });
      consider(childWeight, childValue, childChoice, node.i + 1, { from: "load", volume, value });
      if (node.i + 1 < n) {
        if (child.bound > best) {
          push(child);
          record("enqueue", {
            i: child.i, cw: child.cw, cp: child.cp, choice: [...child.choice],
            boundInfo: child.boundInfo, reason: "load"
          });
        } else {
          bounds += 1;
          record("bound", {
            i: child.i, cw: child.cw, cp: child.cp, choice: [...child.choice],
            boundInfo: child.boundInfo, reason: "load"
          });
        }
      }
    } else {
      overweight += 1;
      record("overweight", {
        i: node.i, cw: node.cw, cp: node.cp, choice: [...node.choice],
        boundInfo: node.boundInfo, volume, value
      });
    }

    const skipChoice = node.choice.concat(0);
    if (node.i + 1 === n) {
      const skipInfo = boundOf(n, node.cw, node.cp);
      record("skip", {
        i: node.i, cw: node.cw, cp: node.cp, choice: skipChoice,
        boundInfo: skipInfo, volume, value, leaf: true
      });
      consider(node.cw, node.cp, skipChoice, n, { from: "skip", volume, value });
    } else {
      const skip = makeNode(node.i + 1, node.cw, node.cp, skipChoice);
      record("skip", {
        i: node.i, cw: node.cw, cp: node.cp, choice: skipChoice,
        boundInfo: skip.boundInfo, volume, value, leaf: false
      });
      if (skip.bound > best) {
        push(skip);
        record("enqueue", {
          i: skip.i, cw: skip.cw, cp: skip.cp, choice: [...skip.choice],
          boundInfo: skip.boundInfo, reason: "skip"
        });
      } else {
        bounds += 1;
        record("bound", {
          i: skip.i, cw: skip.cw, cp: skip.cp, choice: [...skip.choice],
          boundInfo: skip.boundInfo, reason: "skip"
        });
      }
    }
  }

  record("done", {
    i: n, cw: bestChoice.reduce((sum, flag, index) => sum + flag * items[index][0], 0),
    cp: best, choice: [...bestChoice],
    boundInfo: { bound: best, remainStart: 0, packs: [], leftover: 0 }
  });
  return { events, pruneSteps, updateSteps, order, best, bestChoice };
}

function parseItems(raw) {
  const text = raw.trim();
  if (!text) return [];
  const pairs = [...text.matchAll(/\(?\s*(\d+)\s*[,，]\s*(\d+)\s*\)?/g)];
  if (!pairs.length) {
    throw new Error("请按 (体积,价值) 写出物品，例如 (4,7), (3,5)。");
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

const QUEUE_CODE = [
  { text: "from collections import deque", hot: ["start"] },
  { text: "", hot: [] },
  { text: "def density_order(items):", hot: ["start"] },
  { text: "    return sorted(range(len(items)),", hot: ["start"] },
  { text: "                  key=lambda i: items[i][1] / items[i][0], reverse=True)", hot: ["start"] },
  { text: "", hot: [] },
  { text: "def fractional_bound(items, capacity, order, i, cw, cp):", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "    remain, bound = capacity - cw, float(cp)", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "    for j in order:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        if j < i:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "            continue", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        volume, value = items[j]", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        if volume <= remain:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "            remain -= volume; bound += value", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        else:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "            bound += value * remain / volume; break", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "    return bound", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "", hot: [] },
  { text: "def knapsack_bound_bfs(items, capacity):", hot: ["start"] },
  { text: "    n = len(items)", hot: ["start"] },
  { text: "    if n == 0 or capacity <= 0:", hot: ["start", "done"] },
  { text: "        return 0", hot: ["done"] },
  { text: "    order = density_order(items)", hot: ["start"] },
  { text: "    best = 0", hot: ["start"] },
  { text: "    live = deque([(0, 0, 0)])", hot: ["start", "root-enqueue"] },
  { text: "", hot: [] },
  { text: "    while live:", hot: ["expand", "prune", "done"] },
  { text: "        i, cw, cp = live.popleft()", hot: ["expand", "prune"] },
  { text: "        if fractional_bound(items, capacity, order, i, cw, cp) <= best:", hot: ["prune"] },
  { text: "            continue", hot: ["prune"] },
  { text: "        if cp > best:", hot: ["update"] },
  { text: "            best = cp", hot: ["update"] },
  { text: "        if i == n:", hot: ["expand"] },
  { text: "            continue", hot: ["expand"] },
  { text: "        volume, value = items[i]", hot: ["load", "overweight", "skip"] },
  { text: "        if cw + volume <= capacity:", hot: ["load", "overweight"] },
  { text: "            next_weight, next_value = cw + volume, cp + value", hot: ["load"] },
  { text: "            if next_value > best:", hot: ["update"] },
  { text: "                best = next_value", hot: ["update"] },
  { text: "            if i + 1 < n and fractional_bound(", hot: ["load", "bound"] },
  { text: "                    items, capacity, order, i + 1, next_weight, next_value) > best:", hot: ["load", "bound"] },
  { text: "                live.append((i + 1, next_weight, next_value))", hot: ["enqueue"] },
  { text: "        if i + 1 == n:", hot: ["skip"] },
  { text: "            if cp > best:", hot: ["update"] },
  { text: "                best = cp", hot: ["update"] },
  { text: "        elif fractional_bound(items, capacity, order, i + 1, cw, cp) > best:", hot: ["skip", "bound"] },
  { text: "            live.append((i + 1, cw, cp))", hot: ["enqueue"] },
  { text: "    return best", hot: ["done"] }
];

const BEST_CODE = [
  { text: "import heapq", hot: ["start"] },
  { text: "", hot: [] },
  { text: "def density_order(items):", hot: ["start"] },
  { text: "    return sorted(range(len(items)),", hot: ["start"] },
  { text: "                  key=lambda i: items[i][1] / items[i][0], reverse=True)", hot: ["start"] },
  { text: "", hot: [] },
  { text: "def fractional_bound(items, capacity, order, i, cw, cp):", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "    remain, bound = capacity - cw, float(cp)", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "    for j in order:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        if j < i:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "            continue", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        volume, value = items[j]", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        if volume <= remain:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "            remain -= volume; bound += value", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "        else:", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "            bound += value * remain / volume; break", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "    return bound", hot: ["start", "expand", "load", "skip", "bound", "prune"] },
  { text: "", hot: [] },
  { text: "def knapsack_bound_best(items, capacity):", hot: ["start"] },
  { text: "    n = len(items)", hot: ["start"] },
  { text: "    if n == 0 or capacity <= 0:", hot: ["start", "done"] },
  { text: "        return 0", hot: ["done"] },
  { text: "    order, best, seq, live = density_order(items), 0, 0, []", hot: ["start"] },
  { text: "    heapq.heappush(live, (-fractional_bound(items, capacity, order, 0, 0, 0), 0, 0, 0, 0))", hot: ["start", "root-enqueue"] },
  { text: "", hot: [] },
  { text: "    while live:", hot: ["expand", "prune", "done"] },
  { text: "        _, _, i, cw, cp = heapq.heappop(live)", hot: ["expand", "prune"] },
  { text: "        if fractional_bound(items, capacity, order, i, cw, cp) <= best:", hot: ["prune"] },
  { text: "            continue", hot: ["prune"] },
  { text: "        if cp > best:", hot: ["update"] },
  { text: "            best = cp", hot: ["update"] },
  { text: "        if i == n:", hot: ["expand"] },
  { text: "            continue", hot: ["expand"] },
  { text: "        volume, value = items[i]", hot: ["load", "overweight", "skip"] },
  { text: "        if cw + volume <= capacity:", hot: ["load", "overweight"] },
  { text: "            next_weight, next_value = cw + volume, cp + value", hot: ["load"] },
  { text: "            if next_value > best:", hot: ["update"] },
  { text: "                best = next_value", hot: ["update"] },
  { text: "            child_bound = fractional_bound(", hot: ["load", "bound"] },
  { text: "                items, capacity, order, i + 1, next_weight, next_value)", hot: ["load", "bound"] },
  { text: "            if i + 1 < n and child_bound > best:", hot: ["load", "bound"] },
  { text: "                seq += 1", hot: ["enqueue"] },
  { text: "                heapq.heappush(live, (-child_bound, seq, i + 1, next_weight, next_value))", hot: ["enqueue"] },
  { text: "        if i + 1 == n:", hot: ["skip"] },
  { text: "            if cp > best:", hot: ["update"] },
  { text: "                best = cp", hot: ["update"] },
  { text: "        else:", hot: ["skip"] },
  { text: "            child_bound = fractional_bound(items, capacity, order, i + 1, cw, cp)", hot: ["skip", "bound"] },
  { text: "            if child_bound > best:", hot: ["skip", "bound"] },
  { text: "                seq += 1", hot: ["enqueue"] },
  { text: "                heapq.heappush(live, (-child_bound, seq, i + 1, cw, cp))", hot: ["enqueue"] },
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

  function ensureNode(choice, step, cw, cp) {
    const key = pathKey(choice);
    if (!nodes.has(key)) {
      const node = {
        choice: [...choice], children: [], best: false, bound: false, leaf: false,
        cw, cp, step
      };
      nodes.set(key, node);
      const parent = ensureNode(choice.slice(0, -1), step, cw, cp);
      parent.children.push({ bit: choice[choice.length - 1], kind: "branch", node });
    }
    return nodes.get(key);
  }

  function addPrune(choice, step, label) {
    const parent = ensureNode(choice, step, 0, 0);
    const exists = parent.children.some(child => child.kind === "prune" && child.label === label);
    if (!exists) parent.children.push({ kind: "prune", label, step });
    activePrune = { parentKey: pathKey(choice), label, step };
  }

  for (let step = 0; step <= index; step += 1) {
    const event = events[step];
    if (event.type !== "overweight") activePrune = null;

    if (event.type === "start" || event.type === "expand" || event.type === "enqueue") {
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
    if (event.type === "load" || event.type === "skip") {
      ensureNode(event.choice, step, event.cw, event.cp);
      currentKey = pathKey(event.choice);
      if (event.choice.length === events[0].order.length) {
        ensureNode(event.choice, step, event.cw, event.cp).leaf = true;
      }
    }
    if (event.type === "overweight") {
      currentKey = pathKey(event.choice);
      addPrune(event.choice, step, "超重");
    }
    if (event.type === "bound" || event.type === "prune") {
      const node = ensureNode(event.choice, step, event.cw, event.cp);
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

function boundStepText(pack) {
  const name = `第 ${pack.index + 1} 件`;
  if (pack.take === "full") {
    return `${name}整装，体积 ${pack.volume}，价值 +${formatNumber(pack.added)}`;
  }
  return `${name}装入 ${formatNumber(pack.fraction)}，价值 +${formatNumber(pack.added)}`;
}

function mountKnapsackBoundDemo() {
  const byId = id => document.getElementById(id);

  let items = DEFAULT_ITEMS.map(item => [...item]);
  let capacity = DEFAULT_CAPACITY;
  let strategy = "bfs";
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

  function liveText(event) {
    if (!event.live.length) return "空";
    return event.live.map(node => `${pathLabel(node.choice)}(U=${formatNumber(node.bound)})`).join(strategy === "bfs" ? " → " : " ＞ ");
  }

  function renderEvent(event) {
    const path = pathLabel(event.choice);
    const selected = selectedIds(event.choice);
    const selectedText = selected.length ? selected.join("、") : "无";
    const modeName = strategy === "bfs" ? "队列" : "优先队列";
    const boundText = formatNumber(event.bound);

    switch (event.type) {
      case "start":
        if (items.length === 0 || capacity <= 0) {
          setEvent("准备", "", "当前没有可搜索的方案",
            items.length === 0
              ? "物品列表为空，最大价值为 0。"
              : `容量为 ${capacity}，任何正体积物品都无法装入，最大价值为 0。`);
        } else {
          setEvent("准备", "", "从空方案开始搜索",
            `容量为 ${capacity}。单位价值顺序为 [${model.order.map(index => index + 1).join(", ")}]。根结点上界为 ${boundText}。先把根结点放入${modeName}。`);
        }
        break;
      case "enqueue":
        setEvent("入队", "success", `活结点 ${path} 进入${modeName}`,
          event.reason === "root"
            ? `根结点上界为 ${boundText}。${strategy === "bfs" ? "队列按生成顺序扩展。" : "优先队列每次取出上界最大的结点。"}`
            : `当前体积 ${event.cw}，价值 ${event.cp}，上界 ${boundText}，仍可能超过 best=${event.best}，因此保留为活结点。`);
        break;
      case "expand":
        setEvent("扩展", "", `扩展结点 ${path}`,
          `当前体积 ${event.cw}，价值 ${event.cp}，上界 ${boundText}。已选物品：${selectedText}。接着尝试选入或跳过${event.i < items.length ? itemName(event.i) : "后续物品"}。`);
        break;
      case "update":
        setEvent("更新", "success", `best 更新为 ${event.best}`,
          `当前价值 ${event.cp} 高于原先的最优值。题目允许不装满，所以不必等到全部物品都决定完。`);
        break;
      case "load":
        setEvent("选入", "success", `选入${itemName(event.i)}`,
          `背包体积变成 ${event.cw}，价值变成 ${event.cp}。树上沿左分支走到 ${path}，上界为 ${boundText}。`);
        break;
      case "overweight":
        setEvent("超重剪枝", "danger", `${itemName(event.i)}不能选入`,
          `当前体积 ${event.cw} 加上 ${event.volume} 变成 ${event.cw + event.volume}，超过容量 ${capacity}。选入分支被剪掉，接着生成跳过这件物品的分支。`);
        break;
      case "skip":
        setEvent("跳过", "", `不选${itemName(event.i)}`,
          `体积和价值保持 ${event.cw} 与 ${event.cp}。树上沿右分支走到 ${path}，上界为 ${boundText}。`);
        break;
      case "bound":
        setEvent("上界剪枝", "danger", `结点 ${path} 的上界无法超过 best=${event.best}`,
          `即使按分数背包继续装入，价值最多达到 ${boundText}。因为 ${boundText}≤${event.best}，这个子结点不再进入活结点表。`);
        break;
      case "prune":
        setEvent("上界剪枝", "danger", `取出的结点 ${path} 已经没有希望`,
          `它入队时上界还可能改进答案，但现在 best=${event.best}，而上界只有 ${boundText}。取出后直接丢弃，不再扩展。`);
        break;
      case "done":
        setEvent("完成", "success", `搜索结束，最大价值为 ${event.best}`,
          event.best
            ? `活结点表已空。当前最优方案选择第 ${selectedIds(event.bestChoice).join("、")} 件。可以点击树上的结点或下方更新记录回看。`
            : "活结点表已空。当前没有装入任何物品，最大价值为 0。");
        break;
    }
  }

  function renderBag(event) {
    const decided = event.choice.length;
    const currentIndex = event.type === "done" || event.type === "start" ? -1 : event.i;
    const fill = capacity === 0 ? 0 : Math.min(100, (event.cw / capacity) * 100);
    const fillClass = event.cw > capacity ? "over" : event.cw === capacity && capacity > 0 ? "full" : "";
    const boundItems = new Set((event.boundInfo?.packs || []).map(pack => pack.index));

    byId("weightLabel").textContent = `${event.cw} / ${capacity}`;
    byId("valueLabel").textContent = String(event.cp);
    byId("capacityFill").style.width = `${fill}%`;
    byId("capacityFill").className = `capacity-fill${fillClass ? " " + fillClass : ""}`;

    byId("itemList").innerHTML = items.map((item, index) => {
      const [volume, value] = item;
      const classes = ["item-card"];
      let flag = "未决定";
      const acting = index === currentIndex && ["expand", "load", "skip", "overweight"].includes(event.type);
      if (acting && event.type === "overweight") {
        classes.push("overweight");
        flag = "超重";
      } else if (acting && event.type === "load") {
        classes.push("taken");
        flag = "本步选入";
      } else if (acting && event.type === "skip") {
        classes.push("skipped");
        flag = "本步跳过";
      } else if (index < decided) {
        if (event.choice[index] === 1) {
          classes.push("taken");
          flag = "已选入";
        } else {
          classes.push("skipped");
          flag = "已跳过";
        }
      } else if (index === currentIndex) {
        classes.push("current");
        flag = "当前";
      }
      if (boundItems.has(index) && !classes.includes("taken") && !classes.includes("overweight")) {
        classes.push("bound-used");
      }
      return `<div class="${classes.join(" ")}">
        <span class="item-index">${index + 1}</span>
        <div class="item-main">
          <div class="item-title">第 ${index + 1} 件</div>
          <div class="item-meta">体积 ${volume} · 价值 ${value} · 单位价值 ${formatDensity(volume, value)}</div>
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

  function renderBound(event) {
    const info = event.boundInfo || { bound: 0, remainStart: 0, packs: [], leftover: 0 };
    byId("boundPanelValue").textContent = `U=${formatNumber(event.bound)}`;
    if (event.type === "done") {
      byId("boundPanelHint").textContent = "搜索结束后，上界不再用于扩展新结点。";
      byId("boundSteps").innerHTML = `<li class="bound-step">最终 best=${event.best}</li>`;
      return;
    }
    byId("boundPanelHint").textContent = `剩余容量 ${info.remainStart}。按单位价值顺序装入尚未决策的物品。`;
    if (!info.packs.length) {
      byId("boundSteps").innerHTML = `<li class="bound-step">没有还能装入的剩余物品，上界等于当前价值 ${formatNumber(event.cp)}。</li>`;
      return;
    }
    byId("boundSteps").innerHTML = info.packs.map(pack =>
      `<li class="bound-step${pack.take === "frac" ? " frac" : ""}">${boundStepText(pack)}</li>`
    ).join("") + `<li class="bound-step">上界 = 当前价值 ${formatNumber(event.cp)} + 上述装入价值 = ${formatNumber(event.bound)}</li>`;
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
        <span>cw=${node.cw} cp=${node.cp}</span>
        <span>U=${formatNumber(node.bound)}</span>
      </div>`;
    }).join("");
  }

  function renderTree(event, index) {
    const view = buildTreeView(model.events, index);
    const leaves = layoutTree(view.root);
    const xGap = items.length <= 4 ? 86 : 70;
    const yGap = 62;
    const padX = 48;
    const padY = 30;
    const width = Math.max(320, padX * 2 + (leaves - 1) * xGap);
    const height = padY * 2 + Math.max(items.length, 1) * yGap + 28;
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
          nodes.push(`<span class="tree-edge-label" style="left:${(x + cx) / 2}px;top:${(y + cy) / 2}px">${child.bit === 1 ? "选入" : "跳过"}</span>`);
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
    byId("boundValue").textContent = formatNumber(event.bound);
    byId("liveValue").textContent = liveText(event);

    if (event.type === "start") {
      byId("checkDetails").innerHTML = `<div class="check-empty">${
        items.length === 0 || capacity <= 0
          ? "空物品列表或容量 0 时，最大价值直接为 0。"
          : "先按单位价值排出上界顺序，再把根结点放入活结点表。"
      }</div>`;
      return;
    }
    if (event.type === "done") {
      const ids = selectedIds(event.bestChoice);
      byId("checkDetails").innerHTML = `<div class="check-empty">最大价值为 ${event.best}${ids.length ? `，选择第 ${ids.join("、")} 件` : ""}。宽度优先和最优优先应得到同一个最大价值。</div>`;
      return;
    }

    const checks = [{
      name: "更新最优价值",
      detail: `cp=${event.cp}，best=${event.best}`,
      result: event.type === "update" ? "已更新" : event.cp > event.best ? "可以更新" : "保持",
      tone: event.type === "update" ? "success" : ""
    }, {
      name: "上界检查",
      detail: `U=${formatNumber(event.bound)} 与 best=${event.best}`,
      result: event.bound <= event.best ? "剪枝" : "继续",
      tone: event.type === "bound" || event.type === "prune" || event.bound <= event.best ? "conflict" : ""
    }];

    if (event.volume !== undefined) {
      checks.push({
        name: "容量检查",
        detail: event.type === "load"
          ? `选入后体积 ${event.cw} ≤ ${capacity}`
          : `${event.cw}+${event.volume}=${event.cw + event.volume} 与容量 ${capacity}`,
        result: event.type === "overweight" ? "超重" : event.type === "load" ? "已选入" : "本步跳过",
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
    scrollHotCodeIntoPanel(byId("codePanel"));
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
      byId("solutions").innerHTML = `<p class="empty">${event.type === "done" ? "本次搜索没有得到正价值方案。" : "出现更大可行价值后，这里将记录更新过程。"}</p>`;
      return;
    }

    byId("solutions").innerHTML = updates.map((entry, i) => {
      const active = entry.step === index ? ' aria-current="step"' : "";
      const ids = selectedIds(entry.item.bestChoice);
      return `<button type="button" class="solution-link" data-step="${entry.step}"${active}>
        <span>更新 ${i + 1} · best=${entry.item.best}</span>
        <code>${ids.length ? "选 " + ids.join("、") : "空方案"}</code>
      </button>`;
    }).join("");
  }

  const player = createStepPlayer((event, index) => {
    renderEvent(event);
    renderBag(event);
    renderBound(event);
    renderLive(event);
    renderTree(event, index);
    renderState(event);
    renderCode(event);
    renderCounters(event);
    renderSolutions(event, index);
    syncSearchTreeViewport();
    lastIndex = index;
  });

  function load(nextItems, nextCapacity, nextStrategy = strategy) {
    items = nextItems.map(item => [...item]);
    capacity = nextCapacity;
    strategy = nextStrategy;
    lastIndex = -1;
    model = buildKnapsackBoundTimeline(items, capacity, strategy);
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
  byId("modeBfs").addEventListener("click", () => load(items, capacity, "bfs"));
  byId("modeBest").addEventListener("click", () => load(items, capacity, "best"));
  byId("btnSampleSmall").addEventListener("click", () => {
    byId("itemInput").value = DEFAULT_ITEMS.map(item => `(${item[0]},${item[1]})`).join(", ");
    byId("capacityInput").value = String(DEFAULT_CAPACITY);
    load(DEFAULT_ITEMS.map(item => [...item]), DEFAULT_CAPACITY, strategy);
  });
  byId("btnSampleFull").addEventListener("click", () => {
    byId("itemInput").value = SAMPLE_ITEMS.map(item => `(${item[0]},${item[1]})`).join(", ");
    byId("capacityInput").value = String(SAMPLE_CAPACITY);
    load(SAMPLE_ITEMS.map(item => [...item]), SAMPLE_CAPACITY, strategy);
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
      load(nextItems, nextCapacity, strategy);
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("itemInput").setAttribute("aria-invalid", "true");
    }
  });

  load(DEFAULT_ITEMS.map(item => [...item]), DEFAULT_CAPACITY, "bfs");
}
