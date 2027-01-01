import { Board } from "./board.mjs";

const levels = [
  ["初级", 8, 9],
  ["中级", 10, 17],
  ["高级", 12, 28],
];
const select = (selector) => document.querySelector(selector);
const field = select("#field");
const mode = select("#mode");
const theme = select("#theme");
const themeKey = "web-apps.minesweeper.theme";
let board, level, started, timer, best;
let marking = false;

function read(key, value) {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    // 隐私模式下只保留本局状态。
    return null;
  }
}

function applyTheme(isOneDark) {
  document.body.classList.toggle("onedark", isOneDark);
  theme.textContent = isOneDark ? "切换至玻璃拟态" : "切换至 One Dark";
}

function format(seconds) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function updateTime() {
  const seconds = Math.floor((performance.now() - started) / 1000);
  select("time").textContent = format(seconds);
  return seconds;
}

function play(cell, flag) {
  if (board.finished) return;
  const ready = board.state === "ready";
  if (flag) board.flag(cell);
  else board.reveal(cell);
  if (ready && board.state !== "ready") {
    started = performance.now();
    timer = setInterval(updateTime, 250);
  }
  if (board.finished) {
    clearInterval(timer);
    const elapsed = updateTime();
    if (board.state === "won" && (best === null || elapsed < best)) {
      best = elapsed;
      read("minesweeper.best." + level, best);
    }
  }
  render();
}

function createTile(cell, index) {
  const tile = document.createElement("button");
  tile.className = "tile";
  tile.onclick = () => play(cell, marking);
  tile.oncontextmenu = (event) => {
    event.preventDefault();
    play(cell, true);
  };
  tile.dataset.index = index + 1;
  return tile;
}

function renderTile(cell, index) {
  const tile = field.children[index];
  const mine = board.finished && cell.mine;
  const wrong = board.finished && cell.flagged && !cell.mine;
  const flag = cell.flagged || (mine && board.state === "won");
  tile.className =
    "tile " + (wrong || (mine && cell.open) ? "danger" : flag ? "flag" : cell.open ? "open" : "");
  tile.textContent = wrong
    ? "×"
    : flag
      ? "⚑"
      : mine
        ? "✹"
        : cell.open && cell.count
          ? cell.count
          : "";
  tile.dataset.count = cell.open ? cell.count : "";
  const label = wrong
    ? "错旗"
    : flag
      ? "已插旗"
      : mine
        ? "地雷"
        : cell.open
          ? "相邻地雷 " + cell.count
          : "未翻开";
  tile.setAttribute("aria-label", tile.dataset.index + " 号格，" + label);
}

function render() {
  board.cells.forEach(renderTile);
  select("#remaining").textContent = board.state === "won" ? 0 : board.mines - board.flags;
  select("#best").textContent = best === null ? "--:--" : format(best);
  mode.disabled = board.finished;
  mode.setAttribute("aria-pressed", String(marking));
  const hints = {
    ready: "任选一格开始，首步安全",
    playing: "数字表示周围八格的雷数",
    won: "排雷成功！用时 " + select("time").textContent,
    lost: "触雷了，点击「新一局」再试一次",
  };
  select("[role=status]").textContent =
    marking && !board.finished
      ? board.flags === board.mines
        ? "旗已用完，点击旗子可撤回"
        : "点击插旗或撤旗，再按插旗模式退出"
      : hints[board.state];
}

function start(index) {
  clearInterval(timer);
  level = index;
  marking = false;
  const [, size, mines] = levels[index];
  board = new Board(size, mines);
  const saved = read("minesweeper.best." + level);
  best = saved === null ? null : Number(saved);
  select("time").textContent = "00:00";
  select("nav").childNodes.forEach((button, i) =>
    button.setAttribute("aria-pressed", String(i === index)),
  );
  field.style.setProperty("--columns", size);
  field.replaceChildren(...board.cells.map(createTile));
  render();
}

levels.forEach(([name], index) => {
  const button = document.createElement("button");
  button.textContent = name;
  button.onclick = () => start(index);
  select("nav").append(button);
});
mode.onclick = () => {
  marking = !marking;
  render();
};
select("#restart").onclick = () => start(level);
theme.onclick = () => {
  const isOneDark = !document.body.classList.contains("onedark");
  applyTheme(isOneDark);
  read(themeKey, isOneDark ? "#onedark" : "#glass");
};
const savedTheme = read(themeKey) ?? read("web-apps.home.theme");
applyTheme(["#onedark", "#neon"].includes(savedTheme));
start(0);
