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

/* Derive display annotations from the immutable path of the current step. */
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

    switch (event.type) {
      case "enter":
        setEvent("递归", "", `进入第 ${event.row} 行`,
          `已放置 ${event.path.length} 个皇后，从第 0 列开始检查本行候选。`);
        break;

      case "check":
        setEvent("检查", "amber", `检查格子 ${position}`,
          "它的列号、行列差和行列和均未被占用。下一步在这个位置放置皇后。");
        break;

      case "prune": {
        const reasons = Array.from(new Set(attackers.flatMap(attacker => attacker.reasons)))
          .map(reason => reasonNames[reason]).join("、");
        const locations = attackers.map(attacker => `(${attacker.row}, ${attacker.col})`).join("、");
        setEvent("剪枝", "danger", `跳过格子 ${position}`,
          `与已放皇后 ${locations} 发生${reasons}。该候选无法成为合法解的一部分，继续检查本行的后续列。`);
        break;
      }

      case "place":
        setEvent("放置", "success", `在 ${position} 放置皇后`,
          `路径加入列号 ${event.col}，同时记录该列与两条对角线。下一步调用 backtrack(${event.row + 1})。`);
        break;

      case "dead-end":
        setEvent("死路", "danger", `第 ${event.row} 行无合法位置`,
          `本行的 ${size} 个候选列均受到已放皇后的攻击。结束这一层递归，并返回上一层。`);
        break;

      case "return":
        setEvent("返回", "violet", `第 ${event.row} 行的候选均已检查`,
          event.row === 0
            ? "根调用即将结束，所有首行分支均已探索。"
            : "这一层的全部分支已经探索完毕，返回父层并撤销父层做出的选择。");
        break;

      case "undo":
        setEvent("回溯", "violet", `撤销位置 ${position} 的皇后`,
          `弹出列号 ${event.col}，释放列 ${event.col}、行列差 ${event.row - event.col} 和行列和 ${event.row + event.col}。${event.col + 1 < size ? "下一步尝试本行的第 " + (event.col + 1) + " 列。" : "本行已无后续列，接下来结束这一层调用。"}`);
        break;

      case "solution":
        setEvent("找到解", "success", `记录第 ${event.solutionCount} 组方案`,
          `${size} 个皇后全部放置成功，当前棋盘为一组完整解。保存方案后仍要返回并撤销选择，继续寻找其他解。`);
        break;

      case "done":
        setEvent("完成", "success", `搜索结束，共 ${event.solutionCount} 组解`,
          "所有分支均已检查，路径和占用集合恢复为空。可以从下方回看已记录的方案，也可以回退到任意步骤。");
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
    renderState(event, occupied, attackers);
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
