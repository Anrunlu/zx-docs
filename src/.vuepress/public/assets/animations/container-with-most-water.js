/* The event sequence follows maxArea: measure, update best, then discard. */
function buildContainerTimeline(heights) {
  const events = [];
  let left = 0;
  let right = heights.length - 1;
  let bestArea = 0;
  let bestPair = null;
  let round = 0;

  function record(type, detail = {}) {
    events.push({
      type, left, right, round, bestArea,
      bestPair: bestPair ? [...bestPair] : null,
      ...detail
    });
  }

  record("ready");

  while (left < right) {
    round += 1;
    const leftHeight = heights[left];
    const rightHeight = heights[right];
    const width = right - left;
    const waterHeight = Math.min(leftHeight, rightHeight);
    const area = width * waterHeight;
    const previousBest = bestArea;

    // A zero-area pair is still a valid maximizer when every area is zero.
    if (bestPair === null || area > bestArea) {
      bestArea = area;
      bestPair = [left, right];
    }

    const move = leftHeight < rightHeight ? "left" : "right";
    const calculation = {
      leftHeight, rightHeight, width, waterHeight, area, previousBest,
      previousLeft: left, previousRight: right, move
    };
    record("measure", calculation);

    const discarded = move === "left" ? left : right;
    if (move === "left") {
      left += 1;
    } else {
      right -= 1;
    }
    record("move", { ...calculation, discarded });
  }

  record("done");
  return events;
}

function parseContainerHeights(raw) {
  let text = raw.trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    text = text.slice(1, -1).trim();
  }
  if (text === "") return [];

  const tokens = text.split(/[\s,，]+/);
  if (tokens.length > 16) {
    throw new Error("一次演示最多支持 16 条竖线。");
  }
  if (tokens.some(token => !/^\d+$/.test(token))) {
    throw new Error("请输入用逗号或空格分隔的非负整数。");
  }

  const heights = tokens.map(Number);
  if (heights.some(height => !Number.isSafeInteger(height) || height > 10000)) {
    throw new Error("每条竖线的高度应为 0–10000 的整数。");
  }
  return heights;
}

function mountContainerDemo() {
  const byId = id => document.getElementById(id);
  const defaultHeights = [1, 8, 6, 2, 5, 4, 8, 3, 7];
  let heights = defaultHeights;
  let lastIndex = -1;
  let latestEvent;
  let lastChartWidth = 0;

  function setEvent(phase, tone, title, text) {
    byId("phase").textContent = phase;
    byId("phase").dataset.tone = tone;
    byId("eventTitle").textContent = title;
    byId("eventText").textContent = text;
  }

  function renderEvent(event) {
    if (event.type === "ready") {
      const title = heights.length < 2 ? "检查输入" : "从最宽的区间开始";
      const text = heights.length < 2
        ? "少于两条竖线，无法构成容器。下一步将直接返回 0。"
        : `令 L = 0，R = ${event.right}，历史最大面积为 0。下一步计算这对端点的面积。`;
      setEvent("初始化", "", title, text);
      return;
    }

    if (event.type === "measure") {
      const pairText = `A(${event.left}, ${event.right}) = (${event.right} − ${event.left}) × min(${event.leftHeight}, ${event.rightHeight}) = ${event.area}。`;
      const bestText = `max(${event.previousBest}, ${event.area}) = ${event.bestArea}。`;
      const reason = event.leftHeight === event.rightHeight
        ? "两边等高，按代码在下一步移动右指针。"
        : `${event.move === "left" ? "左" : "右"}边较短，下一步排除这条线。`;
      setEvent("计算面积", "success", `第 ${event.round} 轮 · 比较当前面积与最大值`,
        pairText + bestText + reason);
      return;
    }

    if (event.type === "move") {
      const direction = event.move === "left" ? "L 向右" : "R 向左";
      const text = `固定下标 ${event.discarded} 时，所有剩余搭配的面积都至多为刚计算的 ${event.area}。排除它，当前范围变为 [${event.left}, ${event.right}]，历史最大面积为 ${event.bestArea}。`;
      setEvent("移动指针", "amber", `第 ${event.round} 轮 · ${direction}移动一格`, text);
      return;
    }

    const result = event.bestPair
      ? `最大水量为 ${event.bestArea}，由下标 ${event.bestPair[0]} 和 ${event.bestPair[1]} 取得。绿色边界及水面标出了此前记录的最优容器。`
      : "少于两条竖线，最大水量为 0。";
    setEvent("完成", "success", heights.length >= 2 ? "指针相遇，返回历史最大值" : "返回 0", result);
  }

  function renderChart(event, animate) {
    const chart = byId("chart");
    const count = heights.length;
    const availableWidth = Math.floor(chart.clientWidth);
    lastChartWidth = availableWidth;
    if (count === 0) {
      chart.innerHTML = '<div class="no-lines">空数组，没有竖线</div>';
      byId("chartCaption").textContent = "";
      return;
    }

    const maximum = Math.max(1, ...heights);
    const compact = availableWidth > 0 && availableWidth < 520;
    const labelLength = Math.max(String(maximum).length, String(maximum / 2).length);
    const padding = Math.max(compact ? 27 : 46, labelLength * 7 + 13);
    const spacing = Math.max(compact ? 32 : 46, String(maximum).length * 8 + 10);
    const width = Math.max(availableWidth || 620, 2 * padding + (count - 1) * spacing);
    const viewHeight = compact ? 248 : 300;
    const axisY = viewHeight - 72;
    const plotHeight = axisY - 42;
    const x = i => count === 1
      ? width / 2
      : padding + i * (width - padding * 2) / (count - 1);
    const y = value => axisY - value / maximum * plotHeight;
    const completed = event.type === "done";
    const drawnPair = event.type === "measure" ? [event.left, event.right] : completed ? event.bestPair : null;

    const items = [];

    if (!completed && event.left < event.right) {
      items.push(`<rect x="${x(event.left) - 8}" y="34" width="${x(event.right) - x(event.left) + 16}"
        height="${axisY - 34}" rx="6" fill="#f3f8f5"/>`);
    }

    // The dashed horizontal guides represent physical heights, not additional bars.
    for (const value of [maximum / 2, maximum]) {
      items.push(`<line x1="${padding - 10}" y1="${y(value)}" x2="${width - padding + 10}" y2="${y(value)}"
        stroke="#dce7e3" stroke-width="1" stroke-dasharray="4 5"/>`);
      items.push(`<text class="axis-label" x="${padding - 17}" y="${y(value) + 4}" text-anchor="end">${value}</text>`);
    }

    if (drawnPair) {
      const [a, b] = drawnPair;
      const waterHeight = Math.min(heights[a], heights[b]);
      const waterWidth = x(b) - x(a);
      const fillHeight = axisY - y(waterHeight);
      const area = (b - a) * waterHeight;

      items.push(`<rect class="water-area${animate ? " entering" : ""}" x="${x(a)}" y="${y(waterHeight)}"
        width="${waterWidth}" height="${fillHeight}" rx="1"/>`);
      const labelGap = Math.floor((a + b - 1) / 2);
      const gapWidth = x(labelGap + 1) - x(labelGap);
      if (gapWidth > 43 + String(area).length * 9 && fillHeight > 32) {
        items.push(`<text class="water-label" x="${(x(labelGap) + x(labelGap + 1)) / 2}" y="${y(waterHeight) + fillHeight / 2 + 5}">水量 ${area}</text>`);
      }
    }

    for (let i = 0; i < count; i += 1) {
      const excluded = i < event.left || i > event.right;
      const optimal = completed && drawnPair && drawnPair.includes(i);
      let lineClass = "height-line";

      if (optimal) {
        lineClass += " line-best";
      } else if (!completed && event.type === "move" && i === event.discarded) {
        lineClass += " line-removed";
      } else if (excluded || completed) {
        lineClass += " line-excluded";
      } else if (i === event.left) {
        lineClass += " line-left";
      } else if (i === event.right) {
        lineClass += " line-right";
      }

      items.push(`<line class="${lineClass}" x1="${x(i)}" y1="${axisY}" x2="${x(i)}" y2="${y(heights[i])}"/>`);
      items.push(`<text class="chart-label${(excluded || completed) && !optimal ? " excluded" : ""}"
        x="${x(i)}" y="${y(heights[i]) - 11}" font-size="${compact ? 12 : 15}">${heights[i]}</text>`);
      items.push(`<text class="axis-label" x="${x(i)}" y="${axisY + 20}" text-anchor="middle">${i}</text>`);
    }

    items.push(`<line x1="${padding - 10}" y1="${axisY}" x2="${width - padding + 10}" y2="${axisY}" stroke="#77918a" stroke-width="1.4"/>`);
    items.push(`<text x="${padding - 16}" y="${axisY + 4}" class="axis-label" text-anchor="end">0</text>`);

    function pointer(index, label, color, fromIndex) {
      const tagWidth = label.length > 3 ? (compact ? 52 : 64) : (compact ? 28 : 42);
      const canSlide = animate && fromIndex !== undefined &&
        fromIndex !== index && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const slide = canSlide
        ? `<animateTransform attributeName="transform" type="translate" from="${x(fromIndex)} 0" to="${x(index)} 0" dur=".28s" fill="freeze"/>`
        : "";
      return `<g transform="translate(${x(index)},0)">
        ${slide}
        <path d="M-5 ${axisY + 33} L0 ${axisY + 27} L5 ${axisY + 33}Z" fill="${color}"/>
        <rect x="${-tagWidth / 2}" y="${axisY + 32}" width="${tagWidth}" height="25" rx="6" fill="${color}"/>
        <text x="0" y="${axisY + 49}" class="pointer-tag">${label}</text>
      </g>`;
    }

    if (event.left === event.right) {
      items.push(pointer(event.left, "L = R", "#536b65"));
    } else if (!completed) {
      items.push(pointer(event.left, "L", "#176c5d",
        event.type === "move" && event.move === "left" ? event.previousLeft : undefined));
      items.push(pointer(event.right, "R", "#b56b23",
        event.type === "move" && event.move === "right" ? event.previousRight : undefined));
    }

    chart.innerHTML = `<svg viewBox="0 0 ${width} ${viewHeight}" style="width:${width}px"
      role="img" aria-label="容器竖线图，高度为${heights.join("、")}，左右指针为${event.left}和${event.right}。">${items.join("")}</svg>`;
    const caption = completed && drawnPair
      ? "绿色边界为历史最优端点，L = R 为搜索结束的位置。"
      : "图中数字为高度，底部数字为数组下标。";
    byId("chartCaption").textContent = availableWidth && width > availableWidth
      ? caption + " 可横向滑动查看全部竖线。"
      : caption;
  }

  function renderMetrics(event) {
    const hasCalculation = event.type === "measure" || event.type === "move";
    const justMoved = event.type === "move";
    byId("currentPair").textContent = heights.length
      ? `(${event.left}, ${event.right})` : "—";
    byId("dimensionsLabel").textContent = justMoved ? "移动前宽度 × 水面高" : "本轮宽度 × 水面高";
    byId("areaLabel").textContent = justMoved ? "移动前面积" : "本轮面积";
    byId("dimensions").textContent = hasCalculation
      ? `${event.width} × ${event.waterHeight}` : "—";
    byId("currentArea").textContent = hasCalculation
      ? String(event.area) : "—";
    byId("bestArea").textContent = event.bestArea;
    byId("bestPair").textContent = event.bestPair
      ? `最优下标 ${event.bestPair[0]}、${event.bestPair[1]}`
      : "尚无有效端点对";
  }

  function renderHistory(event, index, events) {
    const records = events.slice(0, index + 1).filter(item => item.type === "measure");
    if (!records.length) {
      byId("history").innerHTML = event.type === "done"
        ? '<tr><td colspan="6" class="empty">没有可计算的端点对</td></tr>'
        : '<tr><td colspan="6" class="empty">等待第一次面积计算</td></tr>';
      return;
    }

    byId("history").innerHTML = records.map(item => {
      const active = event.type === "done"
        ? event.bestPair && item.left === event.bestPair[0] && item.right === event.bestPair[1]
        : item.round === event.round;
      return `<tr class="${active ? "active" : ""}">
        <td>${item.round}</td><td>(${item.left}, ${item.right})</td>
        <td>${item.leftHeight}, ${item.rightHeight}</td><td>${item.area}</td>
        <td>${item.bestArea}</td><td>${item.move === "left" ? "L →" : "← R"}</td>
      </tr>`;
    }).join("");
  }

  const player = createStepPlayer((event, index, events) => {
    const animate = lastIndex >= 0 && index === lastIndex + 1;
    latestEvent = event;
    renderEvent(event);
    renderChart(event, animate);
    renderMetrics(event);
    renderHistory(event, index, events);
    lastIndex = index;
  });

  function resizeChart() {
    if (latestEvent && Math.floor(byId("chart").clientWidth) !== lastChartWidth) {
      renderChart(latestEvent, false);
    }
  }

  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(resizeChart);
    observer.observe(byId("chart"));
  } else {
    window.addEventListener("resize", resizeChart);
  }

  byId("inputForm").addEventListener("submit", event => {
    event.preventDefault();
    player.pause();
    try {
      const values = parseContainerHeights(byId("heightInput").value);
      heights = values;
      lastIndex = -1;
      byId("inputError").hidden = true;
      byId("heightInput").removeAttribute("aria-invalid");
      player.load(buildContainerTimeline(heights));
    } catch (error) {
      byId("inputError").textContent = error.message;
      byId("inputError").hidden = false;
      byId("heightInput").setAttribute("aria-invalid", "true");
    }
  });

  player.load(buildContainerTimeline(heights));
}
