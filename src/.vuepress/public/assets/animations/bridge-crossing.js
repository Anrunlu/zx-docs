/* Each snapshot represents a legal state of the bridge-and-torch problem. */
function buildBridgeTimeline(times) {
  const people = times.map((time, i) => ({ id: i + 1, time }));
  const ordered = [...people].sort((a, b) => a.time - b.time || a.id - b.id);
  const left = new Set(people.map(person => person.id));
  const events = [];

  let torch = "left";
  let sorted = false;
  let total = 0;
  let tripCount = 0;
  let remaining = people.length;
  let round = 0;
  let plan = null;
  let selected = false;
  let completedTrips = 0;
  let groupCost = 0;

  function record(type, detail = {}) {
    events.push({
      type, sorted, torch, total, tripCount, remaining, round, plan,
      selected, completedTrips, groupCost,
      leftIds: [...left],
      ...detail
    });
  }

  function trip(direction, ...travelers) {
    return {
      direction,
      ids: travelers.map(person => person.id),
      cost: Math.max(...travelers.map(person => person.time))
    };
  }

  function strategy(id, name, formula, trips) {
    return { id, name, formula, trips, cost: trips.reduce((sum, item) => sum + item.cost, 0) };
  }

  function executeStrategy(option) {
    for (const movement of option.trips) {
      const departing = movement.direction === "out" ? "left" : "right";
      if (torch !== departing ||
          movement.ids.some(id => left.has(id) !== (departing === "left"))) {
        throw new Error("过河方案中出现了错误的手电筒或人员位置。");
      }

      for (const id of movement.ids) {
        if (departing === "left") left.delete(id);
        else left.add(id);
      }

      torch = departing === "left" ? "right" : "left";
      const previousTotal = total;
      total += movement.cost;
      groupCost += movement.cost;
      tripCount += 1;
      completedTrips += 1;

      record("trip", { movement, previousTotal });
    }
  }

  record("ready");
  sorted = true;
  record("sort");

  while (remaining > 3) {
    round += 1;
    selected = false;
    completedTrips = 0;
    groupCost = 0;

    const a = ordered[0];
    const b = ordered[1];
    const c = ordered[remaining - 2];
    const d = ordered[remaining - 1];

    const option1 = strategy(1, "最快者接送",
      `2 × ${a.time} + ${d.time} + ${c.time}`, [
        trip("out", a, d),
        trip("back", a),
        trip("out", a, c),
        trip("back", a)
      ]);

    const option2 = strategy(2, "两名快者配合",
      `${a.time} + 2 × ${b.time} + ${d.time}`, [
        trip("out", a, b),
        trip("back", a),
        trip("out", c, d),
        trip("back", b)
      ]);

    plan = {
      kind: "round",
      count: remaining,
      fast: [a.id, b.id],
      slow: [c.id, d.id],
      options: [option1, option2],
      chosen: option1.cost <= option2.cost ? 1 : 2
    };

    record("compare");
    selected = true;
    record("choose");
    executeStrategy(plan.options.find(option => option.id === plan.chosen));
    remaining -= 2;
    record("round-end");
  }

  // For the final one, two or three people, no return is needed after the last trip.
  const a = ordered[0];
  const b = ordered[1];
  const c = ordered[2];
  let finalOption;

  if (remaining === 1) {
    finalOption = strategy(0, "一人直接过河", String(a.time), [trip("out", a)]);
  } else if (remaining === 2) {
    finalOption = strategy(0, "两人一起过河", `max(${a.time}, ${b.time})`, [trip("out", a, b)]);
  } else {
    finalOption = strategy(0, "三人的收尾方案", `${c.time} + ${a.time} + ${b.time}`, [
      trip("out", a, c),
      trip("back", a),
      trip("out", a, b)
    ]);
  }

  plan = {
    kind: "base", count: remaining, options: [finalOption], chosen: 0,
    fast: [], slow: []
  };
  selected = true;
  completedTrips = 0;
  groupCost = 0;
  record("base");
  executeStrategy(finalOption);
  remaining = 0;
  record("done");

  return { people, ordered, events };
}

function parseBridgeTimes(raw) {
  let text = raw.trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    text = text.slice(1, -1).trim();
  }
  if (text === "") {
    throw new Error("至少需要输入一个人的过河时间。");
  }

  const parts = text.split(/[\s,，]+/);
  if (parts.length > 12) {
    throw new Error("一次课堂演示最多支持 12 人。");
  }
  if (parts.some(part => !/^\d+$/.test(part))) {
    throw new Error("请用空格或逗号分隔整数过河时间。");
  }

  const times = parts.map(Number);
  if (times.some(time => !Number.isSafeInteger(time) || time < 1 || time > 100)) {
    throw new Error("每个人的过河时间必须是 1–100 的整数。");
  }
  return times;
}

function mountBridgeDemo() {
  const byId = id => document.getElementById(id);
  let model;
  let personById;
  let lastIndex = -1;

  function personLabel(id) {
    const person = personById.get(id);
    return `${person.id}号(${person.time})`;
  }

  function travelerNames(ids) {
    return ids.map(personLabel).join("、");
  }

  function setEvent(phase, tone, title, description) {
    byId("phase").textContent = phase;
    byId("phase").dataset.tone = tone;
    byId("eventTitle").textContent = title;
    byId("eventText").textContent = description;
  }

  function renderEvent(event) {
    switch (event.type) {
      case "ready":
        setEvent("初始化", "", "所有人在起点，累计耗时为 0",
          "每次最多两人同行，耗时取其中较慢者。下一步将按时间排序。");
        break;

      case "sort":
        setEvent("排序", "", "按过河时间从小到大排列",
          event.remaining <= 3
            ? "当前人数不超过 3，下一步直接采用对应的收尾方案。"
            : "确定最快、次快及当前最慢两人。时间相同的人仍按原输入编号区分。");
        break;

      case "compare": {
        const [one, two] = event.plan.options;
        setEvent("策略比较", "amber", `第 ${event.round} 轮 · 送走当前最慢两人`,
          `当前最慢两人为 ${travelerNames(event.plan.slow)}。策略 1 耗时 ${one.cost}，策略 2 耗时 ${two.cost}，先比较两个局部代价。`);
        break;
      }

      case "choose": {
        const [one, two] = event.plan.options;
        const chosen = event.plan.options.find(option => option.id === event.plan.chosen);
        const tie = one.cost === two.cost ? "两种方案等价，本演示选择策略 1。" : "";
        setEvent("贪心选择", "success", `选择策略 ${chosen.id} · ${chosen.name}`,
          `min(${one.cost}, ${two.cost}) = ${chosen.cost}。${tie}接下来逐次执行这一轮的四次往返。`);
        break;
      }

      case "trip": {
        const movement = event.movement;
        const direction = movement.direction === "out" ? "过河" : "返回";
        const costs = movement.ids.map(id => personById.get(id).time);
        const calculation = costs.length === 1 ? String(costs[0]) : `max(${costs.join(", ")}) = ${movement.cost}`;
        setEvent(direction, movement.direction === "out" ? "success" : "amber",
          `第 ${event.tripCount} 次移动 · ${travelerNames(movement.ids)} ${direction}`,
          `本次耗时 ${calculation}，累计 ${event.previousTotal} + ${movement.cost} = ${event.total}。手电筒随人员移动到${event.torch === "left" ? "起点" : "对岸"}。`);
        break;
      }

      case "round-end":
        setEvent("缩小问题", "success", `第 ${event.round} 轮完成 · 剩余 ${event.remaining} 人`,
          `本轮花费 ${event.groupCost}，两名慢者已经留在对岸，手电筒回到起点。继续处理剩余人员。`);
        break;

      case "base": {
        const option = event.plan.options[0];
        setEvent("边界处理", "", `剩 ${event.plan.count} 人 · ${option.name}`,
          `收尾代价为 ${option.formula} = ${option.cost}，最后一次过去后无需安排返回。`);
        break;
      }

      case "done":
        setEvent("完成", "success", `所有人到达对岸 · 最短时间 ${event.total}`,
          `共完成 ${event.tripCount} 次人员移动，累加每次耗时得到最优总时间。可以回退核对任意一轮策略和往返。`);
        break;
    }
  }

  function renderScene(event, animate) {
    const scene = byId("scene");
    const previousRects = new Map();
    const previousTorch = scene.querySelector("[data-torch=true]");
    const previousTorchRect = animate && previousTorch
      ? previousTorch.getBoundingClientRect() : null;

    if (animate) {
      for (const token of scene.querySelectorAll("[data-person]")) {
        previousRects.set(Number(token.dataset.person), token.getBoundingClientRect());
      }
    }

    const order = event.sorted ? model.ordered : model.people;
    const left = new Set(event.leftIds);
    const settled = new Set(model.ordered.slice(event.remaining).map(person => person.id));
    const moving = new Set(event.movement?.ids ?? []);
    const columns = Math.min(3, Math.ceil(Math.sqrt(order.length)));

    function personToken(person) {
      let appearance = "";
      let role = "";
      if (settled.has(person.id)) {
        appearance = " settled";
        role = "已送达";
      } else if (event.plan?.fast.includes(person.id)) {
        appearance = " fast";
        role = event.plan.fast[0] === person.id ? "最快" : "次快";
      } else if (event.plan?.slow.includes(person.id)) {
        appearance = " slow";
        role = event.plan.slow[0] === person.id ? "次慢" : "最慢";
      }

      if (moving.has(person.id)) {
        appearance += " moving";
        if (event.movement.direction === "back") appearance += " returning";
      }

      return `<div class="traveler${appearance}" data-person="${person.id}">
        <span class="person-id">${person.id}号</span>
        <strong class="person-time">${person.time}</strong>
        <span class="person-role">${role}</span>
      </div>`;
    }

    function bank(direction, name) {
      const occupants = order.filter(person => left.has(person.id) === (direction === "left"));
      const hasTorch = event.torch === direction;
      const slots = order.map(person => {
        const present = left.has(person.id) === (direction === "left");
        return `<div class="person-slot">${present ? personToken(person) : ""}</div>`;
      }).join("");

      return `<div class="bank" data-bank="${direction}">
        <div class="bank-heading"><span>${name}</span><span class="bank-count">${occupants.length} 人</span></div>
        <div class="torch-marker${hasTorch ? "" : " absent"}"${hasTorch ? ' data-torch="true"' : ""}>
          <i class="torch-icon"></i>手电筒
        </div>
        <div class="people-grid">${slots}${occupants.length === 0 ? '<span class="empty-bank">无人</span>' : ""}</div>
      </div>`;
    }

    const direction = event.movement?.direction;
    const arrow = direction === "out" ? "→" : direction === "back" ? "←" : event.type === "done" ? "✓" : "—";
    const routeCaption = event.movement
      ? event.movement.ids.map(id => id + "号").join("、") + " · 耗时 " + event.movement.cost
      : event.type === "done" ? "全部到达" : "最多 2 人";
    const leftNames = travelerNames(order.filter(p => left.has(p.id)).map(p => p.id)) || "无人";
    const rightNames = travelerNames(order.filter(p => !left.has(p.id)).map(p => p.id)) || "无人";
    const sceneLabel = "起点 " + leftNames + "，对岸 " + rightNames +
      "，手电筒在" + (event.torch === "left" ? "起点" : "对岸");

    scene.innerHTML = `<div class="bridge-scene" style="--bank-cols:${columns};--mobile-cols:${Math.min(columns, 2)}" role="img" aria-label="${sceneLabel}">
      ${bank("left", "起点")}
      <div class="river" aria-hidden="true">
        <span class="river-label">河流</span>
        <div class="bridge-deck${direction ? " " + direction : ""}">${arrow}</div>
        <span class="route-caption">${routeCaption}</span>
      </div>
      ${bank("right", "对岸")}
    </div>`;

    byId("sortedTimes").textContent = (event.sorted ? "排序后 " : "输入顺序 ") +
      "[" + order.map(person => person.time).join(", ") + "]";

    if (!animate) return;
    const deck = scene.querySelector(".bridge-deck").getBoundingClientRect();
    for (const token of scene.querySelectorAll("[data-person]")) {
      const id = Number(token.dataset.person);
      const start = previousRects.get(id);
      if (!start || (!moving.has(id) && event.type !== "sort")) continue;
      const end = token.getBoundingClientRect();
      const dx = start.left - end.left;
      const dy = start.top - end.top;
      if (!dx && !dy) continue;

      const frames = [{ transform: `translate(${dx}px, ${dy}px)` }];
      if (moving.has(id)) {
        const offset = event.movement.ids.indexOf(id) === 0 ? -12 : 12;
        const middleX = deck.left + deck.width / 2 + offset - (end.left + end.width / 2);
        const middleY = deck.top + deck.height / 2 - (end.top + end.height / 2);
        frames.push({ transform: `translate(${middleX}px, ${middleY}px)`, offset: .5 });
      }
      frames.push({ transform: "translate(0, 0)" });
      token.animate(frames, { duration: 440, easing: "ease-in-out" });
    }

    const torch = scene.querySelector("[data-torch=true]");
    if (previousTorchRect && torch && event.movement) {
      const end = torch.getBoundingClientRect();
      torch.animate([
        { transform: `translate(${previousTorchRect.left - end.left}px, ${previousTorchRect.top - end.top}px)` },
        { transform: "translate(0, 0)" }
      ], { duration: 440, easing: "ease-in-out" });
    }
  }

  function renderPlan(event) {
    const target = byId("strategies");
    if (!event.plan) {
      byId("planTitle").textContent = "本轮策略";
      byId("planNote").textContent = "";
      target.innerHTML = '<div class="plan-empty">排序完成后，比较两种送走最慢两人的方法；剩余不超过 3 人时进入边界处理。</div>';
      return;
    }

    byId("planTitle").textContent = event.plan.kind === "round"
      ? `第 ${event.round} 轮策略比较` : "最后一组人员";
    byId("planNote").textContent = event.selected
      ? `本组累计 ${event.groupCost}`
      : `当前待处理 ${event.plan.count} 人`;

    target.innerHTML = event.plan.options.map(option => {
      const chosen = event.selected && option.id === event.plan.chosen;
      const title = event.plan.kind === "round" ? `策略 ${option.id} · ${option.name}` : option.name;
      const lines = option.trips.map((movement, index) => {
        const done = chosen && index < event.completedTrips;
        const active = done && event.type === "trip" && index === event.completedTrips - 1;
        const mark = done ? "✓" : String(index + 1);
        const arrow = movement.direction === "out" ? "→" : "←";

        return `<li class="${active ? "current" : done ? "completed" : ""}">
          <span>${mark}</span>
          <span>${travelerNames(movement.ids)} <span class="trip-arrow${movement.direction === "back" ? " back" : ""}">${arrow}</span></span>
          <span class="cost">+${movement.cost}</span>
        </li>`;
      }).join("");

      return `<div class="strategy-card${chosen ? " selected" : ""}" data-strategy="${option.id}">
        <div class="strategy-heading">
          <span class="strategy-name">${title}</span>
          ${chosen ? '<span class="strategy-marker">执行</span>' : ""}
          <strong class="strategy-cost">${option.cost}</strong>
        </div>
        <div class="strategy-formula">${option.formula} = ${option.cost}</div>
        <ol class="trip-list">${lines}</ol>
      </div>`;
    }).join("");
  }

  function renderMetrics(event) {
    byId("tripCost").textContent = event.movement ? event.movement.cost : "—";
    byId("totalTime").textContent = event.total;
    byId("arrivedCount").textContent = `${model.people.length - event.leftIds.length} / ${model.people.length}`;
  }

  function renderHistory(event, index, events) {
    const trips = events.slice(0, index + 1).filter(item => item.type === "trip");
    if (trips.length === 0) {
      byId("history").innerHTML = '<tr><td colspan="6" class="empty">尚未发生过河或返回</td></tr>';
      return;
    }
    byId("history").innerHTML = trips.map(item => {
      const active = event.type === "trip" && item.tripCount === event.tripCount;
      return `<tr class="${active ? "active" : ""}">
        <td>${item.tripCount}</td><td>${travelerNames(item.movement.ids)}</td>
        <td>${item.movement.direction === "out" ? "→ 过河" : "← 返回"}</td>
        <td>${item.movement.cost}</td><td>${item.total}</td>
        <td>${item.torch === "left" ? "起点" : "对岸"}</td>
      </tr>`;
    }).join("");
  }

  const player = createStepPlayer((event, index, events) => {
    const animate = lastIndex >= 0 && index === lastIndex + 1 &&
      (event.type === "sort" || event.type === "trip") &&
      typeof Element.prototype.animate === "function" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderEvent(event);
    renderScene(event, animate);
    renderPlan(event);
    renderMetrics(event);
    renderHistory(event, index, events);
    lastIndex = index;
  });

  function load(times) {
    model = buildBridgeTimeline(times);
    personById = new Map(model.people.map(person => [person.id, person]));
    lastIndex = -1;
    player.load(model.events);
  }

  byId("inputForm").addEventListener("submit", event => {
    event.preventDefault();
    player.pause();
    try {
      load(parseBridgeTimes(byId("timesInput").value));
      byId("timesInput").removeAttribute("aria-invalid");
      byId("inputError").hidden = true;
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("timesInput").setAttribute("aria-invalid", "true");
    }
  });

  load([1, 2, 5, 10]);
}
