/* The search uses the same row order and occupied sets as solveNQueens. */
function buildQueensTimeline(size) {
  const events = [];
  const solutions = [];
  const solutionSteps = [];
  const undoSteps = [];
  const positions = [];
  const cols = new Set();
  const diag1 = new Set();
  const diag2 = new Set();

  let visited = 0;
  let checked = 0;
  let pruned = 0;
  let undos = 0;

  function record(type, row, col = null) {
    if (type === "solution") solutionSteps.push(events.length);
    if (type === "undo") undoSteps.push(events.length);

    events.push({
      type, row, col, path: [...positions],
      visited, checked, pruned, undos,
      solutionCount: solutions.length
    });
  }

  function backtrack(row) {
    visited += 1;
    if (row === size) {
      solutions.push([...positions]);
      record("solution", row);
      return;
    }

    record("enter", row);
    let legalChoices = 0;

    for (let col = 0; col < size; col += 1) {
      const difference = row - col;
      const total = row + col;
      checked += 1;

      if (cols.has(col) || diag1.has(difference) || diag2.has(total)) {
        pruned += 1;
        record("prune", row, col);
        continue;
      }

      legalChoices += 1;
      record("check", row, col);

      positions.push(col);
      cols.add(col);
      diag1.add(difference);
      diag2.add(total);
      record("place", row, col);

      backtrack(row + 1);

      diag2.delete(total);
      diag1.delete(difference);
      cols.delete(col);
      positions.pop();
      undos += 1;
      record("undo", row, col);
    }

    record(legalChoices === 0 ? "dead-end" : "return", row);
  }

  backtrack(0);
  record("done", 0);
  return { events, solutions, solutionSteps, undoSteps };
}

function occupiedQueens(path) {
  return {
    cols: new Set(path),
    diag1: new Set(path.map((col, row) => row - col)),
    diag2: new Set(path.map((col, row) => row + col))
  };
}

function queenAttackers(path, row, col) {
  const attackers = [];

  path.forEach((otherCol, otherRow) => {
    const reasons = [];
    if (otherCol === col) reasons.push("cols");
    if (otherRow - otherCol === row - col) reasons.push("diag1");
    if (otherRow + otherCol === row + col) reasons.push("diag2");
    if (reasons.length) {
      attackers.push({ row: otherRow, col: otherCol, reasons });
    }
  });

  return attackers;
}

function parseQueenSize(raw) {
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error("请输入 1–8 的整数作为棋盘大小。");
  }
  const size = Number(raw);
  if (!Number.isInteger(size) || size < 1 || size > 8) {
    throw new Error("为了便于课堂逐步观察，演示支持 1–8 皇后。");
  }
  return size;
}

function pathKey(path) {
  return path.join(",");
}

function pathLabel(path) {
  return "[" + path.join(", ") + "]";
}

const CODE_LINES = [
  { text: "def solveNQueens(n):", hot: ["start"] },
  { text: "    results = []", hot: ["start"] },
  { text: "    positions = []", hot: ["start"] },
  { text: "    cols = set()", hot: ["start"] },
  { text: "    diag1 = set()", hot: ["start"] },
  { text: "    diag2 = set()", hot: ["start"] },
  { text: "", hot: [] },
  { text: "    def backtrack(row):", hot: ["enter", "dead-end", "return"] },
  { text: "        if row == n:", hot: ["solution"] },
  { text: "            board = [", hot: ["solution"] },
  { text: "                \".\" * col + \"Q\" + \".\" * (n - col - 1)", hot: ["solution"] },
  { text: "                for col in positions", hot: ["solution"] },
  { text: "            ]", hot: ["solution"] },
  { text: "            results.append(board)", hot: ["solution"] },
  { text: "            return", hot: ["solution"] },
  { text: "", hot: [] },
  { text: "        for col in range(n):", hot: ["enter", "check", "prune"] },
  { text: "            difference = row - col", hot: ["check", "prune"] },
  { text: "            total = row + col", hot: ["check", "prune"] },
  { text: "            if col in cols or difference in diag1 or total in diag2:", hot: ["check", "prune"] },
  { text: "                continue", hot: ["prune"] },
  { text: "", hot: [] },
  { text: "            positions.append(col)", hot: ["place"] },
  { text: "            cols.add(col)", hot: ["place"] },
  { text: "            diag1.add(difference)", hot: ["place"] },
  { text: "            diag2.add(total)", hot: ["place"] },
  { text: "            backtrack(row + 1)", hot: ["place"] },
  { text: "", hot: [] },
  { text: "            diag2.remove(total)", hot: ["undo"] },
  { text: "            diag1.remove(difference)", hot: ["undo"] },
  { text: "            cols.remove(col)", hot: ["undo"] },
  { text: "            positions.pop()", hot: ["undo"] },
  { text: "", hot: [] },
  { text: "    backtrack(0)", hot: ["start", "done"] },
  { text: "    return results", hot: ["done"] }
];

function buildTreeView(events, index, size) {
  const keepHistoryPrunes = size <= 4;
  const root = {
    path: [],
    children: [],
    dead: false,
    solution: false,
    step: 0
  };
  const nodes = new Map([["", root]]);
  let currentKey = "";
  let activePrune = null;

  function ensureNode(path, step) {
    const key = pathKey(path);
    if (!nodes.has(key)) {
      const node = {
        path: [...path],
        children: [],
        dead: false,
        solution: false,
        step
      };
      nodes.set(key, node);
      const parent = ensureNode(path.slice(0, -1), step);
      parent.children.push({
        col: path[path.length - 1],
        kind: "place",
        node
      });
    }
    return nodes.get(key);
  }

  function addPrune(path, col, step) {
    const parent = ensureNode(path, step);
    const exists = parent.children.some(child => child.kind === "prune" && child.col === col);
    if (!exists) {
      parent.children.push({ col, kind: "prune", step });
    }
    activePrune = { parentKey: pathKey(path), col, step };
  }

  for (let step = 0; step <= index; step += 1) {
    const event = events[step];
    if (event.type !== "prune") activePrune = null;
    if (event.type === "enter" || event.type === "dead-end" || event.type === "return") {
      currentKey = pathKey(event.path);
      ensureNode(event.path, step);
    }
    if (event.type === "check") {
      currentKey = pathKey(event.path);
    }
    if (event.type === "prune") {
      currentKey = pathKey(event.path);
      if (keepHistoryPrunes || step === index) addPrune(event.path, event.col, step);
      else activePrune = { parentKey: pathKey(event.path), col: event.col, step };
    }
    if (event.type === "place") {
      ensureNode(event.path, step);
      currentKey = pathKey(event.path);
      activePrune = null;
    }
    if (event.type === "undo") {
      currentKey = pathKey(event.path);
      activePrune = null;
    }
    if (event.type === "solution") {
      const node = ensureNode(event.path, step);
      node.solution = true;
      currentKey = pathKey(event.path);
    }
    if (event.type === "dead-end") {
      ensureNode(event.path, step).dead = true;
    }
    if (event.type === "done") {
      currentKey = "";
    }
  }

  if (!keepHistoryPrunes && activePrune && events[index].type === "prune") {
    addPrune(events[index].path, events[index].col, index);
  }

  return { root, currentKey, activePrune, keepHistoryPrunes };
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

function mountQueensDemo() {
  const byId = id => document.getElementById(id);
  const reasonNames = {
    cols: "列冲突",
    diag1: "行列差冲突",
    diag2: "行列和冲突"
  };

  let size = 4;
  let model;
  let lastIndex = -1;

  function setEvent(phase, tone, title, text) {
    byId("phase").textContent = phase;
    byId("phase").dataset.tone = tone;
    byId("eventTitle").textContent = title;
    byId("eventText").textContent = text;
  }

  function renderEvent(event, attackers) {
    const position = `(${event.row}, ${event.col})`;
    const node = pathLabel(event.path);

    switch (event.type) {
      case "enter":
        setEvent("递归", "", `进入第 ${event.row} 行`,
          `棋盘已放下 ${event.path.length} 个皇后，树上停在结点 ${node}。从第 0 列开始检查本行候选。`);
        break;

      case "check":
        setEvent("检查", "amber", `检查格子 ${position}`,
          `列号、行列差和行列和都还可用。下一步在棋盘落下皇后，树上从 ${node} 长出列 ${event.col}。`);
        break;

      case "prune": {
        const reasons = Array.from(new Set(attackers.flatMap(attacker => attacker.reasons)))
          .map(reason => reasonNames[reason]).join("、");
        const locations = attackers.map(attacker => `(${attacker.row}, ${attacker.col})`).join("、");
        setEvent("剪枝", "danger", `跳过格子 ${position}`,
          `棋盘上该格与 ${locations} 发生${reasons}。树上只长出红色短枝，皇后不落下，继续检查本行后续列。`);
        break;
      }

      case "place":
        setEvent("放置", "success", `在 ${position} 放置皇后`,
          `棋盘落下皇后，路径变成 ${node}。树上沿列 ${event.col} 走到新结点，下一步调用 backtrack(${event.row + 1})。`);
        break;

      case "dead-end":
        setEvent("死路", "danger", `第 ${event.row} 行无合法位置`,
          `棋盘第 ${event.row} 行全部受攻击，树上结点 ${node} 标成死路。这一层递归结束，准备返回上一层。`);
        break;

      case "return":
        setEvent("返回", "violet", `第 ${event.row} 行的候选均已检查`,
          event.row === 0
            ? "根调用即将结束，所有首行分支均已探索。"
            : `结点 ${node} 的分支已经走完，返回父结点并撤销父层选择。`);
        break;

      case "undo":
        setEvent("回溯", "violet", `撤销位置 ${position} 的皇后`,
          `棋盘拿起该皇后，树上回到结点 ${node}。弹出列号 ${event.col}，释放列、行列差和行列和。${event.col + 1 < size ? "下一步尝试本行的第 " + (event.col + 1) + " 列。" : "本行已无后续列，接下来结束这一层调用。"}`);
        break;

      case "solution":
        setEvent("找到解", "success", `记录第 ${event.solutionCount} 组方案`,
          `棋盘上 ${size} 个皇后全部放好，树上结点 ${node} 标成完整方案。保存后仍要返回并撤销，继续寻找其他解。`);
        break;

      case "done":
        setEvent("完成", "success", `搜索结束，共 ${event.solutionCount} 组解`,
          "所有分支均已检查，棋盘和搜索树都回到起点。可以点击树上的结点或下方方案回看。");
        break;
    }
  }

  function renderBoard(event, occupied, attackers, animate) {
    const path = event.path;
    const hasCandidate = event.col !== null;
    const activeRow = event.type === "solution" || event.type === "done" ? -1 : event.row;
    const cells = [];

    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const queen = row < path.length && path[row] === col;
        const threatened = row >= path.length && (
          occupied.cols.has(col) || occupied.diag1.has(row - col) ||
          occupied.diag2.has(row + col)
        );
        const candidate = hasCandidate && row === event.row && col === event.col;
        const attacker = attackers.some(item => row === item.row && col === item.col);

        const classes = ["cell"];
        if ((row + col) % 2) classes.push("dark");
        if (queen) classes.push("occupied");
        if (threatened) classes.push("threatened");
        if (attacker) classes.push("attacker");

        let mark = "";
        if (queen) {
          mark = '<span class="piece">♛</span>';
        } else if (threatened && row === activeRow) {
          mark = '<span class="cell-mark">×</span>';
        }

        if (candidate) {
          if (event.type === "check") {
            classes.push("valid");
            mark = '<span class="cell-mark">✓</span>';
          } else if (event.type === "prune") {
            classes.push("pruned");
            mark = '<span class="cell-mark">×</span>';
          } else if (event.type === "place") {
            classes.push("placed");
            if (animate) classes.push("animate");
          } else if (event.type === "undo") {
            classes.push("undone");
            mark = '<span class="cell-mark">↶</span>';
          }
        }

        cells.push(`<div class="${classes.join(" ")}" data-row="${row}" data-col="${col}">${mark}</div>`);
      }
    }

    let overlay = "";
    if (event.type === "prune" && attackers.length) {
      const lines = attackers.map(attacker =>
        `<line x1="${event.col + .5}" y1="${event.row + .5}" x2="${attacker.col + .5}" y2="${attacker.row + .5}"
          stroke="#ae3638" stroke-width=".045" stroke-dasharray=".12 .065" stroke-linecap="round"/>`
      ).join("");
      overlay = `<svg class="attack-overlay" viewBox="0 0 ${size} ${size}" aria-hidden="true">${lines}</svg>`;
    }

    const columns = Array.from({ length: size }, (_, col) =>
      `<span class="coord${hasCandidate && col === event.col ? " active" : ""}">${col}</span>`).join("");
    const rows = Array.from({ length: size }, (_, row) =>
      `<span class="coord${row === activeRow ? " active" : ""}">${row}</span>`).join("");
    const pieceSize = Math.min(52, Math.round(244 / size));
    const boardLabel = `${size} 乘 ${size} 棋盘，当前列号路径为 [${path.join(", ")}]。${hasCandidate ? "当前格子为第 " + event.row + " 行第 " + event.col + " 列。" : ""}`;

    byId("board").innerHTML = `<div class="board-shell" style="--size:${size};--piece-size:${pieceSize}px" role="img" aria-label="${boardLabel}">
      <span class="origin">r/c</span>
      <div class="column-labels">${columns}</div>
      <div class="row-labels">${rows}</div>
      <div class="chessboard${event.type === "solution" ? " solved" : ""}">${cells.join("")}${overlay}</div>
    </div>`;

    byId("rowLabel").textContent = event.type === "solution"
      ? `第 ${event.solutionCount} 组完整棋盘`
      : event.type === "done" ? "搜索已结束" : `当前第 ${event.row} 行`;
  }

  function renderTree(event, index) {
    const view = buildTreeView(model.events, index, size);
    const leaves = layoutTree(view.root);
    let longestLabel = 2;
    (function measure(node) {
      longestLabel = Math.max(longestLabel, pathLabel(node.path).length + (node.dead || node.solution ? 2 : 0));
      node.children.forEach(child => {
        if (child.kind === "place") measure(child.node);
      });
    })(view.root);
    const xGap = Math.max(size <= 4 ? 78 : 58, Math.ceil(longestLabel * 7.4 + 22));
    const yGap = 58;
    const padX = Math.max(36, Math.ceil(xGap / 2));
    const padY = 28;
    const width = Math.max(320, padX * 2 + (leaves - 1) * xGap);
    const height = padY * 2 + size * yGap + 18;
    const currentPath = new Set();
    const walker = view.currentKey === "" ? [] : view.currentKey.split(",").map(Number);
    for (let i = 0; i <= walker.length; i += 1) {
      currentPath.add(pathKey(walker.slice(0, i)));
    }

    const edges = [];
    const nodes = [];

    function visit(node) {
      const x = padX + node.x * xGap;
      const y = padY + node.y * yGap;
      const key = pathKey(node.path);
      const classes = ["tree-node"];
      if (currentPath.has(key)) classes.push("on-path");
      if (key === view.currentKey) classes.push("current");
      if (node.dead) classes.push("dead");
      if (node.solution) classes.push("solution");
      const mark = node.solution ? " ✓" : node.dead ? " ×" : "";
      nodes.push(`<button type="button" class="${classes.join(" ")}" data-step="${node.step}"
        style="left:${x}px;top:${y}px" title="回到路径 ${pathLabel(node.path)}">${pathLabel(node.path)}${mark}</button>`);

      node.children.forEach(child => {
        const cx = padX + child.x * xGap;
        const cy = padY + child.y * yGap;
        const prune = child.kind === "prune";
        const active = prune && view.activePrune &&
          view.activePrune.parentKey === key && view.activePrune.col === child.col;
        edges.push(`<line x1="${x}" y1="${y + 12}" x2="${cx}" y2="${cy - 12}"
          stroke="${prune ? "#c45b57" : currentPath.has(key) && (!prune && currentPath.has(pathKey(child.node.path))) ? "#176c5d" : "#9bb0a8"}"
          stroke-width="${currentPath.has(key) ? 2.4 : 1.5}"
          stroke-dasharray="${prune ? "4 3" : "0"}"/>`);
        if (prune) {
          nodes.push(`<button type="button" class="tree-stub${active ? " current" : ""}" data-step="${child.step}"
            style="left:${cx}px;top:${cy}px" title="列 ${child.col} 冲突，未放置皇后">×${child.col}</button>`);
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
      : `当前结点 ${pathLabel(view.currentKey === "" ? [] : view.currentKey.split(",").map(Number))}`;
    byId("treeNote").textContent = view.keepHistoryPrunes
      ? "4 皇后会保留已经出现过的冲突短枝。点击结点，棋盘恢复成对应局面。"
      : "棋盘较大时，树上保留已经走过的合法结点，只显示当前这一步的冲突短枝。";

    const scroller = byId("searchTree");
    const current = scroller.querySelector(".tree-node.current, .tree-stub.current");
    if (current) {
      const left = current.offsetLeft - scroller.clientWidth / 2;
      const top = current.offsetTop - scroller.clientHeight / 2;
      scroller.scrollTo({ left: Math.max(0, left), top: Math.max(0, top) });
    }
  }

  function renderCode(event) {
    byId("codePanel").innerHTML = CODE_LINES.map(line => {
      const hot = line.hot.includes(event.type);
      return `<span class="code-line${hot ? " hot" : ""}">${escapeHtml(line.text || " ")}</span>`;
    }).join("");
    const firstHot = byId("codePanel").querySelector(".code-line.hot");
    if (firstHot) firstHot.scrollIntoView({ block: "nearest" });
  }

  function escapeHtml(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }

  function setText(values) {
    return values.size
      ? "{" + Array.from(values).sort((a, b) => a - b).join(", ") + "}"
      : "∅";
  }

  function renderState(event, occupied, attackers) {
    byId("positions").textContent = "[" + event.path.join(", ") + "]";
    byId("cols").textContent = setText(occupied.cols);
    byId("diag1").textContent = setText(occupied.diag1);
    byId("diag2").textContent = setText(occupied.diag2);

    if (event.col === null) {
      byId("checkTitle").textContent = "候选检查";
      const hints = {
        enter: "依次检查本行候选的列号、行列差和行列和。",
        "dead-end": "当前行的全部格子都发生冲突，返回上一层。",
        return: "当前行的候选已经处理完毕。",
        solution: "已经记录当前完整棋盘，等待递归返回。",
        done: "全部候选已处理，三个占用集合均已清空。"
      };
      byId("checkDetails").innerHTML = `<div class="check-empty">${hints[event.type]}</div>`;
      return;
    }

    const row = event.row;
    const col = event.col;
    const checks = [
      { key: "cols", name: "列", value: col, expression: `c = ${col}` },
      { key: "diag1", name: "行列差", value: row - col, expression: `${row} − ${col} = ${row - col}` },
      { key: "diag2", name: "行列和", value: row + col, expression: `${row} + ${col} = ${row + col}` }
    ];

    const updating = event.type === "place" || event.type === "undo";
    byId("checkTitle").textContent = updating
      ? (event.type === "place" ? "加入占用标记" : "删除占用标记")
      : `检查候选 (${row}, ${col})`;

    byId("checkDetails").innerHTML = checks.map(check => {
      let className = "check";
      let result;
      let note = "";

      if (event.type === "place") {
        result = "已加入";
      } else if (event.type === "undo") {
        className += " released";
        result = "已释放";
      } else if (occupied[check.key].has(check.value)) {
        className += " conflict";
        result = "冲突";
        note = attackers.filter(attacker => attacker.reasons.includes(check.key))
          .map(attacker => `(${attacker.row}, ${attacker.col})`).join("、") + " 已占用";
      } else {
        result = "可用";
      }

      return `<div class="${className}" data-key="${check.key}">
        <span>${check.name} <code>${check.expression}</code></span><strong>${result}</strong>
        ${note ? "<small>" + note + "</small>" : ""}
      </div>`;
    }).join("");
  }

  function renderCounters(event) {
    byId("visitedCount").textContent = event.visited;
    byId("checkedCount").textContent = event.checked;
    byId("prunedCount").textContent = event.pruned;
    byId("undoCount").textContent = event.undos;
    byId("solutionCount").textContent = event.solutionCount;
  }

  function renderSolutions(event, index) {
    const found = model.solutions.slice(0, event.solutionCount);

    byId("btnNextUndo").disabled = !model.undoSteps.some(step => step > index);
    byId("btnNextSolution").disabled = !model.solutionSteps.some(step => step > index);

    if (found.length === 0) {
      byId("solutions").innerHTML = `<p class="empty">${event.type === "done" ? "本次搜索没有合法方案。" : "找到完整棋盘后，这里将记录对应方案。"}</p>`;
      return;
    }

    byId("solutions").innerHTML = found.map((path, i) => {
      const step = model.solutionSteps[i];
      const active = step === index ? ' aria-current="step"' : "";
      return `<button type="button" class="solution-link" data-step="${step}"${active}>
        <span>方案 ${i + 1}</span><code>[${path.join(", ")}]</code>
      </button>`;
    }).join("");
  }

  const player = createStepPlayer((event, index) => {
    const animate = lastIndex >= 0 && index === lastIndex + 1;
    const occupied = occupiedQueens(event.path);
    const attackers = event.type === "prune"
      ? queenAttackers(event.path, event.row, event.col) : [];

    renderEvent(event, attackers);
    renderBoard(event, occupied, attackers, animate);
    renderTree(event, index);
    renderState(event, occupied, attackers);
    renderCode(event);
    renderCounters(event);
    renderSolutions(event, index);
    lastIndex = index;
  });

  function load(newSize) {
    size = newSize;
    lastIndex = -1;
    model = buildQueensTimeline(size);
    player.load(model.events);
  }

  function jumpToNext(steps) {
    const step = steps.find(value => value > player.index);
    if (step !== undefined) player.goTo(step);
  }

  byId("btnNextUndo").addEventListener("click", () => jumpToNext(model.undoSteps));
  byId("btnNextSolution").addEventListener("click", () => jumpToNext(model.solutionSteps));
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
      const value = parseQueenSize(byId("boardSize").value);
      byId("inputError").hidden = true;
      byId("boardSize").removeAttribute("aria-invalid");
      load(value);
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("boardSize").setAttribute("aria-invalid", "true");
    }
  });

  load(4);
}
