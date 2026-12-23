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

  if (jump) dock.appendChild(jump);
  dock.appendChild(playback);
  if (seek) dock.appendChild(seek);

  document.body.appendChild(dock);
  document.body.classList.add("has-player-dock");

  const syncSpace = () => {
    document.body.style.paddingBottom = `${dock.offsetHeight + 20}px`;
  };
  syncSpace();
  window.addEventListener("resize", syncSpace);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountPlayerDock);
} else {
  mountPlayerDock();
}
