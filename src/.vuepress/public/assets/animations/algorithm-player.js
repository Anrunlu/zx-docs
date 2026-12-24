/* Shared timeline controls for the classroom animations. */
function scrollHotCodeIntoPanel(panel) {
  if (!panel) return;
  const firstHot = panel.querySelector(".code-line.hot");
  if (!firstHot) return;

  // Keep highlighting inside the code panel. scrollIntoView would also move
  // the iframe or page and hide the search tree while stepping.
  const top = firstHot.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
  const bottom = top + firstHot.offsetHeight;
  if (top < panel.scrollTop) {
    panel.scrollTop = Math.max(0, top - 8);
  } else if (bottom > panel.scrollTop + panel.clientHeight) {
    panel.scrollTop = bottom - panel.clientHeight + 8;
  }
}

function searchTreePanel() {
  const scroller = document.getElementById("searchTree");
  return scroller ? scroller.closest(".tree-panel") || scroller : null;
}

function dockCoverTop(targetRect) {
  const dock = document.getElementById("playerDock");
  if (!dock) return window.innerHeight;
  const dockRect = dock.getBoundingClientRect();
  const overlaps = dockRect.left < targetRect.right && dockRect.right > targetRect.left &&
    dockRect.top < targetRect.bottom && dockRect.bottom > targetRect.top;
  if (!overlaps) return window.innerHeight;
  return Math.min(window.innerHeight, dockRect.top);
}

function fitSearchTreePanel() {
  const scroller = document.getElementById("searchTree");
  const panel = searchTreePanel();
  if (!scroller || !panel) return;

  const scrollerTop = scroller.getBoundingClientRect().top;
  const code = document.getElementById("codePanel");
  const codeInPanel = Boolean(code && panel.contains(code));
  const reserved = codeInPanel
    ? Math.min(210, Math.max(148, code.offsetHeight || 168)) + 42
    : panel.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
  const coverTop = dockCoverTop(scroller.getBoundingClientRect());
  const available = Math.floor(coverTop - scrollerTop - reserved - 8);
  const maxHeight = codeInPanel ? 240 : 420;
  scroller.style.maxHeight = Math.max(140, Math.min(maxHeight, available)) + "px";
}

function keepSearchTreeVisible() {
  const panel = searchTreePanel();
  const scroller = document.getElementById("searchTree");
  if (!panel || !scroller) return;

  const panelRect = panel.getBoundingClientRect();
  const scrollerRect = scroller.getBoundingClientRect();
  const coverTop = dockCoverTop(scrollerRect);
  const visibleTree = Math.min(scrollerRect.bottom, coverTop) - Math.max(scrollerRect.top, 0);
  if (panelRect.top >= 0 && visibleTree >= Math.min(140, scrollerRect.height)) return;

  window.scrollTo(0, Math.max(0, window.scrollY + panelRect.top - 8));
}

function syncSearchTreeViewport() {
  if (!document.getElementById("searchTree")) return;
  fitSearchTreePanel();
  keepSearchTreeVisible();
  fitSearchTreePanel();
}

if (document.getElementById("searchTree")) {
  window.addEventListener("resize", fitSearchTreePanel);
}

function createStepPlayer(renderStep) {
  if (typeof mountPlayerDock === "function") mountPlayerDock();

  const previous = document.getElementById("btnPrev");
  const next = document.getElementById("btnNext");
  const play = document.getElementById("btnPlay");
  const reset = document.getElementById("btnReset");
  const speed = document.getElementById("playSpeed");
  const seek = document.getElementById("seekStep");
  const label = document.getElementById("stepLabel");

  let events = [];
  let index = 0;
  let playing = false;
  let timer = null;

  function syncControls() {
    const last = Math.max(0, events.length - 1);
    previous.disabled = index === 0;
    next.disabled = index === last;
    reset.disabled = index === 0 && !playing;
    play.disabled = last === 0;
    play.textContent = playing ? "暂停" : index === last ? "重新播放" : "自动播放";
    play.setAttribute("aria-pressed", String(playing));

    seek.max = String(last);
    seek.value = String(index);
    seek.disabled = last === 0;
    seek.setAttribute("aria-valuetext", "第 " + index + " 步，共 " + last + " 步");
    label.textContent = index + " / " + last + " 步";
  }

  function render() {
    if (events.length) {
      renderStep(events[index], index, events);
    }
    syncControls();
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function stop() {
    clearTimer();
    playing = false;
  }

  function pause() {
    stop();
    syncControls();
  }

  function goTo(position) {
    if (!events.length) return;
    stop();
    index = Math.min(events.length - 1, Math.max(0, position));
    render();
  }

  function schedule() {
    clearTimer();
    if (!playing) return;

    timer = setTimeout(() => {
      timer = null;
      if (!playing) return;
      index += 1;

      if (index >= events.length - 1) {
        stop();
      }
      render();
      schedule();
    }, Number(speed.value));
  }

  function togglePlay() {
    if (playing) {
      pause();
      return;
    }
    if (events.length <= 1) return;

    if (index === events.length - 1) {
      index = 0;
      render();
    }
    playing = true;
    syncControls();
    schedule();
  }

  previous.addEventListener("click", () => goTo(index - 1));
  next.addEventListener("click", () => goTo(index + 1));
  play.addEventListener("click", togglePlay);
  reset.addEventListener("click", () => goTo(0));
  seek.addEventListener("input", () => goTo(Number(seek.value)));
  speed.addEventListener("change", schedule);

  document.addEventListener("keydown", event => {
    const target = event.target;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (target instanceof Element &&
          target.closest("input, select, textarea, [contenteditable=true]"))) {
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(index + 1);
    } else if (event.key === " " && !event.repeat &&
        !(target instanceof Element && target.closest("button, a"))) {
      event.preventDefault();
      togglePlay();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  window.addEventListener("pagehide", pause);

  return {
    load(newEvents) {
      stop();
      events = newEvents;
      index = 0;
      render();
    },
    goTo,
    pause,
    get index() {
      return index;
    }
  };
}
