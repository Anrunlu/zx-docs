/* Move step controls into a floating dock so they stay reachable while scrolling. */
function mountPlayerDock() {
  if (document.getElementById("playerDock")) return;

  const previous = document.getElementById("btnPrev");
  const next = document.getElementById("btnNext");
  if (!previous || !next) return;

  const dock = document.createElement("div");
  dock.id = "playerDock";
  dock.className = "player-dock";
  dock.setAttribute("role", "region");
  dock.setAttribute("aria-label", "播放控制");

  const handle = document.createElement("button");
  handle.type = "button";
  handle.className = "player-dock-handle";
  handle.setAttribute("aria-label", "拖动播放控制");
  handle.title = "拖动播放控制，双击回到底部";
  handle.innerHTML = `<span class="player-dock-grip" aria-hidden="true"></span>`;

  const jump = document.querySelector(".jump-controls");
  let playback = document.querySelector(".playback");
  const seek = document.querySelector(".seek-bar");

  if (!playback) {
    playback = document.createElement("div");
    playback.className = "playback";
    [previous, next, document.getElementById("btnPlay"), document.getElementById("btnReset")]
      .forEach(button => {
        if (button) playback.appendChild(button);
      });
  }

  dock.appendChild(handle);
  if (jump) dock.appendChild(jump);
  dock.appendChild(playback);
  if (seek) dock.appendChild(seek);

  document.body.appendChild(dock);
  document.body.classList.add("has-player-dock");

  const syncSpace = () => {
    document.body.style.paddingBottom = `${dock.offsetHeight + 16}px`;
    clampDock();
  };

  function clampDock() {
    if (!dock.classList.contains("is-dragged")) return;
    const left = Number.parseFloat(dock.style.left) || 8;
    const top = Number.parseFloat(dock.style.top) || 8;
    const maxLeft = Math.max(8, window.innerWidth - dock.offsetWidth - 8);
    const maxTop = Math.max(8, window.innerHeight - dock.offsetHeight - 8);
    dock.style.left = `${Math.min(maxLeft, Math.max(8, left))}px`;
    dock.style.top = `${Math.min(maxTop, Math.max(8, top))}px`;
  }

  function resetDock() {
    dock.classList.remove("is-dragged", "is-dragging");
    dock.style.left = "";
    dock.style.top = "";
    dock.style.right = "";
    dock.style.bottom = "";
    dock.style.transform = "";
    notifyDockMoved();
  }

  function notifyDockMoved() {
    if (typeof fitSearchTreePanel === "function") fitSearchTreePanel();
  }

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let originLeft = 0;
  let originTop = 0;

  handle.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    const rect = dock.getBoundingClientRect();
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    originLeft = rect.left;
    originTop = rect.top;
    dock.classList.add("is-dragged", "is-dragging");
    dock.style.left = `${rect.left}px`;
    dock.style.top = `${rect.top}px`;
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  handle.addEventListener("pointermove", event => {
    if (!dragging) return;
    const maxLeft = Math.max(8, window.innerWidth - dock.offsetWidth - 8);
    const maxTop = Math.max(8, window.innerHeight - dock.offsetHeight - 8);
    const left = Math.min(maxLeft, Math.max(8, originLeft + event.clientX - startX));
    const top = Math.min(maxTop, Math.max(8, originTop + event.clientY - startY));
    dock.style.left = `${left}px`;
    dock.style.top = `${top}px`;
    notifyDockMoved();
  });

  function stopDrag(event) {
    if (!dragging) return;
    dragging = false;
    dock.classList.remove("is-dragging");
    if (handle.hasPointerCapture?.(event.pointerId)) {
      handle.releasePointerCapture(event.pointerId);
    }
    notifyDockMoved();
  }

  handle.addEventListener("pointerup", stopDrag);
  handle.addEventListener("pointercancel", stopDrag);
  handle.addEventListener("dblclick", resetDock);

  syncSpace();
  window.addEventListener("resize", syncSpace);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountPlayerDock);
} else {
  mountPlayerDock();
}
