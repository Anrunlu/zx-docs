/* Shared queue and heap storage for branch-and-bound classroom demos. */
function livePathLabel(choice) {
  return choice && choice.length ? choice.join("") : "空";
}

function cloneLiveNode(node) {
  return {
    choice: [...node.choice],
    cw: node.cw,
    cp: node.cp,
    bound: node.bound,
    order: node.order,
    i: node.i
  };
}

function heapBeats(left, right) {
  if (Math.abs(left.bound - right.bound) > 1e-9) return left.bound > right.bound;
  return left.order < right.order;
}

function heapSiftUp(heap, index) {
  const swaps = [];
  while (index > 0) {
    const parent = Math.floor((index - 1) / 2);
    if (!heapBeats(heap[index], heap[parent])) break;
    swaps.push([index, parent]);
    [heap[index], heap[parent]] = [heap[parent], heap[index]];
    index = parent;
  }
  return swaps;
}

function heapSiftDown(heap, index) {
  const swaps = [];
  while (true) {
    const left = index * 2 + 1;
    const right = left + 1;
    let best = index;
    if (left < heap.length && heapBeats(heap[left], heap[best])) best = left;
    if (right < heap.length && heapBeats(heap[right], heap[best])) best = right;
    if (best === index) break;
    swaps.push([index, best]);
    [heap[index], heap[best]] = [heap[best], heap[index]];
    index = best;
  }
  return swaps;
}

function createLiveStore(strategy) {
  const nodes = [];
  let pendingAction = null;

  function snapshot() {
    return nodes.map(cloneLiveNode);
  }

  function enqueue(node) {
    if (strategy === "bfs") {
      nodes.push(node);
      pendingAction = {
        kind: "enqueue",
        label: livePathLabel(node.choice),
        index: nodes.length - 1
      };
      return;
    }

    nodes.push(node);
    const placedIndex = nodes.length - 1;
    const swaps = heapSiftUp(nodes, placedIndex).map(([from, to]) => ({
      from,
      to,
      moved: livePathLabel(nodes[to].choice),
      other: livePathLabel(nodes[from].choice)
    }));
    pendingAction = {
      kind: "heappush",
      label: livePathLabel(node.choice),
      placedIndex,
      swaps,
      finalIndex: nodes.findIndex(item => item.order === node.order)
    };
  }

  function dequeue() {
    if (!nodes.length) return null;

    if (strategy === "bfs") {
      const node = nodes.shift();
      pendingAction = {
        kind: "dequeue",
        label: livePathLabel(node.choice)
      };
      return node;
    }

    const node = nodes[0];
    const last = nodes.pop();
    let movedLabel = null;
    let swaps = [];
    if (nodes.length) {
      nodes[0] = last;
      movedLabel = livePathLabel(last.choice);
      swaps = heapSiftDown(nodes, 0).map(([from, to]) => ({
        from,
        to,
        moved: livePathLabel(nodes[to].choice),
        other: livePathLabel(nodes[from].choice)
      }));
    }
    pendingAction = {
      kind: "heappop",
      label: livePathLabel(node.choice),
      movedLabel,
      swaps
    };
    return node;
  }

  function takeAction() {
    const action = pendingAction;
    pendingAction = null;
    return action;
  }

  return { nodes, snapshot, enqueue, dequeue, takeAction };
}

function storeNodeHtml(node, options) {
  const formatBound = options.formatBound || (value => String(value));
  const tags = [];
  if (options.next) tags.push(options.strategy === "bfs" ? "下一个取出" : "堆顶");
  if (options.fresh) tags.push(options.strategy === "bfs" ? "刚入队" : "刚入堆");
  const valueLine = options.showValue ? `<span>cp=${node.cp}</span>` : "";
  return `<div class="store-node${options.next ? " next top" : ""}${options.fresh ? " fresh" : ""}${options.taken ? " taken" : ""}">
    ${tags.length ? `<span class="tag">${tags.join(" · ")}</span>` : ""}
    <strong>${livePathLabel(node.choice)}</strong>
    <span>U=${formatBound(node.bound)}</span>
    <span>cw=${node.cw}</span>
    ${valueLine}
  </div>`;
}

function heapTouched(action, index, label) {
  if (!action) return false;
  if (action.kind === "heappush" && (label === action.label || index === action.finalIndex)) return true;
  if (action.kind === "heappop" && index === 0) return true;
  return Boolean(action.swaps && action.swaps.some(swap => swap.from === index || swap.to === index));
}

function actionText(event, strategy) {
  const action = event.storeAction;
  if (!action) {
    if (event.type === "start") {
      return strategy === "bfs"
        ? "队列还是空的。下一步把根结点从队尾放入。"
        : "堆还是空的。下一步把根结点放入堆中。";
    }
    if (event.type === "bound" || event.type === "overweight") {
      return strategy === "bfs"
        ? "这个子结点没有希望，不进入队列。"
        : "这个子结点没有希望，不进入堆。";
    }
    if (event.type === "load" || event.type === "skip" || event.type === "update") {
      return strategy === "bfs"
        ? "正在扩展当前结点。队列里剩下的活结点继续等待。"
        : "正在扩展当前结点。堆里剩下的活结点继续等待。";
    }
    return "";
  }

  if (action.kind === "enqueue") {
    return `结点 ${action.label} 从右边队尾进入。左边队首仍然是下一个要扩展的结点。`;
  }
  if (action.kind === "dequeue") {
    return event.type === "prune"
      ? `从左边队首取出 ${action.label}。它的上界已经不够，直接丢弃。`
      : `从左边队首取出 ${action.label}，开始扩展这个结点。`;
  }
  if (action.kind === "heappush") {
    const move = action.swaps.length
      ? `先放到数组末尾，再向上调整：${action.swaps.map(swap => `${swap.moved} 与 ${swap.other} 交换`).join("，")}。`
      : "放到数组末尾后，父结点上界已经更大，不必上浮。";
    return `结点 ${action.label} 入堆。${move}`;
  }
  if (action.kind === "heappop") {
    const down = action.swaps.length
      ? `，再向下调整：${action.swaps.map(swap => `${swap.moved} 与 ${swap.other} 交换`).join("，")}`
      : "";
    const repair = action.movedLabel
      ? `末尾的 ${action.movedLabel} 补到堆顶${down}。`
      : "堆已经空了。";
    return event.type === "prune"
      ? `取出堆顶 ${action.label}。它的上界已经不够，直接丢弃。${repair}`
      : `取出堆顶 ${action.label}，开始扩展这个结点。${repair}`;
  }
  return "";
}

function renderQueueStore(container, event, options) {
  const live = event.live;
  const action = event.storeAction;
  const taken = action && action.kind === "dequeue"
    ? `<div class="store-taken">刚从队首取出 ${storeNodeHtml({
        choice: event.choice, cw: event.cw, cp: event.cp, bound: event.bound
      }, { ...options, taken: true, strategy: "bfs" })}</div>`
    : "";

  const nodes = live.length
    ? live.map((node, index) => {
        const card = storeNodeHtml(node, {
          ...options,
          strategy: "bfs",
          next: index === 0,
          fresh: action && action.kind === "enqueue" && index === live.length - 1
        });
        return index === 0 ? card : `<span class="queue-arrow" aria-hidden="true">→</span>${card}`;
      }).join("")
    : `<p class="store-empty inline">${
        event.type === "done" ? "队列已空，搜索结束。" : "队列为空，没有等待扩展的活结点。"
      }</p>`;

  container.innerHTML = `${taken}
    <div class="queue-shell">
      <div class="queue-gate out">队首<small>从这里出队</small></div>
      <div class="queue-track">${nodes}</div>
      <div class="queue-gate in">队尾<small>从这里入队</small></div>
    </div>
    <p class="store-note">队列像排队：左边先出，右边后进。先生成的活结点先扩展。</p>`;
}

function heapLevel(index) {
  return Math.floor(Math.log2(index + 1));
}

function renderHeapStore(container, event, options) {
  const live = event.live;
  const action = event.storeAction;
  const formatBound = options.formatBound || (value => String(value));
  const taken = action && action.kind === "heappop"
    ? `<div class="store-taken">刚从堆顶取出 ${storeNodeHtml({
        choice: event.choice, cw: event.cw, cp: event.cp, bound: event.bound
      }, { ...options, taken: true, strategy: "best" })}</div>`
    : "";

  if (!live.length) {
    container.innerHTML = `${taken}
      <div class="heap-tree empty-heap">
        <p class="store-empty">${event.type === "done" ? "堆已空，搜索结束。" : "堆为空，没有等待扩展的活结点。"}</p>
      </div>
      <div class="heap-array-wrap">
        <p class="heap-array-label">heapq 数组</p>
        <p class="store-empty inline">[]</p>
      </div>
      <p class="store-note">堆顶永远是下一个取出的结点。父结点上界不小于子结点。</p>`;
    return;
  }

  const visibleCount = Math.min(live.length, 15);
  const levels = heapLevel(visibleCount - 1) + 1;
  const nodeHalf = 28;
  const yGap = 70;
  const width = Math.max(280, (2 ** (levels - 1)) * 74);
  const height = 24 + levels * yGap;
  const positions = [];

  for (let index = 0; index < visibleCount; index += 1) {
    const level = heapLevel(index);
    const offset = index - (2 ** level - 1);
    positions.push({
      x: ((offset + 0.5) / (2 ** level)) * width,
      y: 18 + nodeHalf + level * yGap
    });
  }

  const lines = positions.slice(1).map((point, i) => {
    const index = i + 1;
    const parent = positions[Math.floor((index - 1) / 2)];
    return `<line x1="${parent.x}" y1="${parent.y + nodeHalf}" x2="${point.x}" y2="${point.y - nodeHalf}" stroke="#7eaa9c" stroke-width="1.8"/>`;
  }).join("");

  const nodes = live.slice(0, visibleCount).map((node, index) => {
    const point = positions[index];
    const label = livePathLabel(node.choice);
    const fresh = heapTouched(action, index, label);
    return `<div class="store-node compact${index === 0 ? " next top" : ""}${fresh ? " fresh" : ""}" style="left:${point.x}px;top:${point.y}px">
      <small>位置 ${index}</small>
      ${index === 0 ? `<span class="tag">堆顶</span>` : ""}
      <strong>${label}</strong>
      <span>U=${formatBound(node.bound)}</span>
    </div>`;
  }).join("");

  const hidden = live.length > visibleCount
    ? `<p class="store-note">堆中还有 ${live.length - visibleCount} 个结点，完整存放见下方数组。</p>`
    : "";

  container.innerHTML = `${taken}
    <div class="heap-tree" data-width="${width}" data-height="${height}" style="height:${height}px">
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${lines}</svg>
      <div class="heap-tree-nodes" style="width:${width}px;height:${height}px">${nodes}</div>
    </div>
    ${hidden}
    <div class="heap-array-wrap">
      <p class="heap-array-label">heapq 数组，位置从 0 开始。位置 0 就是堆顶。</p>
      <div class="heap-array">
        ${live.map((node, index) => `<div class="heap-slot${index === 0 ? " top" : ""}${
          heapTouched(action, index, livePathLabel(node.choice)) ? " fresh" : ""
        }">
          <small>位置 ${index}</small>
          <strong>${livePathLabel(node.choice)}</strong>
          <span>U=${formatBound(node.bound)}</span>
        </div>`).join("")}
      </div>
    </div>
    <p class="store-note">这是一棵完全二叉树：父结点上界不小于子结点。堆内部不必全部排好序，但堆顶一定是下一个取出的结点。</p>`;
}

function renderLiveStore(container, event, options) {
  const strategy = options.strategy;
  const text = actionText(event, strategy);
  const body = document.createElement("div");
  if (strategy === "bfs") renderQueueStore(body, event, options);
  else renderHeapStore(body, event, options);
  container.innerHTML = `${text ? `<p class="store-action">${text}</p>` : ""}${body.innerHTML}`;
  fitHeapTree(container);
}

function fitHeapTree(container) {
  if (!window.__heapFitBound) {
    window.__heapFitBound = true;
    window.addEventListener("resize", () => {
      const live = document.getElementById("liveList");
      if (live) fitHeapTree(live);
    });
  }
  const tree = container.querySelector(".heap-tree[data-width]");
  if (!tree) return;
  const layoutWidth = Number(tree.dataset.width);
  const layoutHeight = Number(tree.dataset.height);
  const available = tree.clientWidth - 2;
  if (!(available > 0) || layoutWidth <= available) return;
  const scale = available / layoutWidth;
  const svg = tree.querySelector("svg");
  const nodes = tree.querySelector(".heap-tree-nodes");
  svg.style.transform = `scale(${scale})`;
  svg.style.transformOrigin = "top left";
  nodes.style.transform = `scale(${scale})`;
  nodes.style.transformOrigin = "top left";
  tree.style.height = `${Math.ceil(layoutHeight * scale)}px`;
  tree.style.overflow = "hidden";
}

function liveStoreText(event, strategy, formatBound) {
  if (!event.live.length) return "空";
  const format = formatBound || (value => String(value));
  if (strategy === "bfs") {
    return event.live.map(node => `${livePathLabel(node.choice)}(U=${format(node.bound)})`).join(" → ");
  }
  const top = event.live[0];
  const array = event.live.map(node => livePathLabel(node.choice)).join(", ");
  return `堆顶 ${livePathLabel(top.choice)}(U=${format(top.bound)})；数组 [${array}]`;
}
