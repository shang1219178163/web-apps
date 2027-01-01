'use strict';

/*
 * 1024 · 界面层
 * 负责状态、渲染、输入、动画与本地记录。
 */

const WIN_VALUE = 1024;
const SIZE_MIN = 5;
const SIZE_MAX = 10;
const STORAGE_SIZE = 'game1024.size';
const STORAGE_BEST = 'game1024.best.';

const {
  createBoard,
  computeMove,
  isGameOver,
  findEmptyCells,
  randomSpawnValue,
  maxValue,
} = window.Game1024;

const sound = window.Game1024Sound;

const els = {
  board: document.getElementById('board'),
  cells: document.getElementById('cells'),
  tiles: document.getElementById('tiles'),
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  sizeKeys: document.getElementById('sizeKeys'),
  newBtn: document.getElementById('newBtn'),
  undoBtn: document.getElementById('undoBtn'),
  soundBtn: document.getElementById('soundBtn'),
  overlay: document.getElementById('overlay'),
  live: document.getElementById('live'),
};

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const MOVE_MS = prefersReducedMotion.matches ? 0 : 110;

const state = {
  n: 5,
  board: [],
  tiles: [],
  score: 0,
  best: 0,
  won: false,
  over: false,
  animating: false,
  pending: null,
  overlayOpen: false,
  snapshot: null,
  nextId: 1,
  generation: 0,
};

const tileEls = new Map();
let geo = { pad: 12, gap: 9, cell: 60 };
let overlayTimer = 0;
let swipeStart = null;

/* =========================================================
   本地记录
   ========================================================= */

function readStored(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    /* 隐私模式等场景下忽略写入失败 */
  }
}

function loadSize() {
  const size = Number(readStored(STORAGE_SIZE, '5'));
  return Number.isInteger(size) && size >= SIZE_MIN && size <= SIZE_MAX ? size : SIZE_MIN;
}

function loadBest(n) {
  const best = Number(readStored(STORAGE_BEST + n, '0'));
  return Number.isFinite(best) && best > 0 ? best : 0;
}

function saveBest(n, best) {
  writeStored(STORAGE_BEST + n, best);
}

/* =========================================================
   初始化
   ========================================================= */

function init() {
  state.n = loadSize();
  buildSizeKeys();
  markSizeKeys();
  syncSoundButton();
  newGame();

  if ('ResizeObserver' in window) {
    new ResizeObserver(layout).observe(els.board);
  } else {
    window.addEventListener('resize', layout);
  }
}

function buildSizeKeys() {
  const fragment = document.createDocumentFragment();
  for (let size = SIZE_MIN; size <= SIZE_MAX; size++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'size-key';
    button.dataset.size = String(size);
    button.textContent = String(size);
    button.setAttribute('aria-label', size + ' × ' + size + ' 盘面');
    button.addEventListener('click', () => changeSize(size));
    fragment.appendChild(button);
  }
  els.sizeKeys.appendChild(fragment);
}

function markSizeKeys() {
  els.sizeKeys.querySelectorAll('.size-key').forEach(button => {
    const active = Number(button.dataset.size) === state.n;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function changeSize(size) {
  if (size === state.n) return;
  state.n = size;
  writeStored(STORAGE_SIZE, size);
  markSizeKeys();
  newGame();
  announce('已切换为 ' + size + ' × ' + size + ' 盘面，开始新的一局。');
}

/* =========================================================
   新局
   ========================================================= */

function newGame() {
  state.generation++;
  state.animating = false;
  state.pending = null;
  state.over = false;
  state.won = false;
  state.score = 0;
  state.nextId = 1;
  state.snapshot = null;
  state.best = loadBest(state.n);
  state.board = createBoard(state.n);
  state.tiles = [];

  closeOverlay();
  buildBoardDom();
  layout();

  spawnTile();
  spawnTile();

  updateHud();
  announce('新的一局开始。');
}

function buildBoardDom() {
  els.cells.replaceChildren();
  els.tiles.replaceChildren();
  tileEls.clear();

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < state.n * state.n; i++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    fragment.appendChild(cell);
  }
  els.cells.appendChild(fragment);
}

/* =========================================================
   布局与渲染
   ========================================================= */

function layout() {
  const width = els.board.clientWidth;
  if (!width) return;

  const n = state.n;
  const pad = Math.max(8, Math.min(16, Math.round(width * 0.028)));
  const gap = n >= 9 ? 4 : n >= 7 ? 6 : 9;
  const cell = (width - pad * 2 - gap * (n - 1)) / n;
  geo = { width, pad, gap, cell };

  const cellEls = els.cells.children;
  for (let i = 0; i < cellEls.length; i++) {
    placeBox(cellEls[i], Math.floor(i / n), i % n);
  }

  state.tiles.forEach(tile => {
    const el = tileEls.get(tile.id);
    if (!el) return;
    placeBox(el, tile.r, tile.c);
    fitFont(el, tile.value);
  });
}

function placeBox(el, r, c) {
  const { pad, gap, cell } = geo;
  el.style.width = cell + 'px';
  el.style.height = cell + 'px';
  el.style.left = (pad + c * (cell + gap)) + 'px';
  el.style.top = (pad + r * (cell + gap)) + 'px';
}

function fitFont(el, value) {
  const digits = String(value).length;
  const ratio = digits <= 2 ? 0.46 : digits === 3 ? 0.40 : digits === 4 ? 0.33 : 0.27;
  el.style.fontSize = Math.max(8, geo.cell * ratio) + 'px';
}

function createTile(value, r, c) {
  return { id: state.nextId++, value, r, c };
}

function makeTileEl(tile, isNew) {
  const el = document.createElement('div');
  el.className = 'tile' + (isNew ? ' tile--new' : '');
  el.dataset.value = String(tile.value);
  el.classList.toggle('tile--beyond', tile.value >= 2048);
  el.textContent = String(tile.value);

  tileEls.set(tile.id, el);
  els.tiles.appendChild(el);
  placeBox(el, tile.r, tile.c);
  fitFont(el, tile.value);

  if (isNew) {
    el.addEventListener('animationend', () => el.classList.remove('tile--new'), { once: true });
  }
  return el;
}

function spawnTile() {
  const empty = findEmptyCells(state.board, state.n);
  if (empty.length === 0) return null;

  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const tile = createTile(randomSpawnValue(), r, c);
  state.board[r][c] = tile;
  state.tiles.push(tile);
  makeTileEl(tile, true);
  return tile;
}

function updateHud() {
  els.score.textContent = String(state.score);
  els.best.textContent = String(state.best);
  updateUndo();
}

function updateUndo() {
  els.undoBtn.disabled = !state.snapshot || state.animating || state.overlayOpen;
}

function syncSoundButton() {
  els.soundBtn.setAttribute('aria-pressed', String(!sound.isMuted()));
}

function pulseScore() {
  if (prefersReducedMotion.matches) return;
  els.score.animate(
    [
      { transform: 'translateY(0)', opacity: 1 },
      { transform: 'translateY(-3px)', opacity: .72 },
      { transform: 'translateY(0)', opacity: 1 },
    ],
    { duration: 240, easing: 'ease-out' }
  );
}

function popTile(el) {
  if (prefersReducedMotion.matches) return;
  el.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.12)' },
      { transform: 'scale(1)' },
    ],
    { duration: 220, easing: 'cubic-bezier(.2, .8, .3, 1)' }
  );
}

/* =========================================================
   移动
   ========================================================= */

function requestMove(dir) {
  if (state.overlayOpen || state.over) return;
  if (state.animating) {
    state.pending = dir;
    return;
  }
  doMove(dir);
}

function doMove(dir) {
  const plan = computeMove(state.board, state.n, dir);
  if (!plan.moved) return;

  const snapshot = captureSnapshot();
  const generation = state.generation;

  state.animating = true;
  updateUndo();

  plan.moves.forEach(({ tile, r, c }) => {
    const el = tileEls.get(tile.id);
    if (!el) return;
    el.style.left = (geo.pad + c * (geo.cell + geo.gap)) + 'px';
    el.style.top = (geo.pad + r * (geo.cell + geo.gap)) + 'px';
  });

  window.setTimeout(() => finishMove(plan, snapshot, generation), MOVE_MS);
}

function finishMove(plan, snapshot, generation) {
  if (generation !== state.generation) return;

  // 被合并掉的方块先离场
  plan.consumed.forEach(tile => {
    const el = tileEls.get(tile.id);
    if (el) el.remove();
    tileEls.delete(tile.id);
  });

  // 幸存的方块翻倍
  plan.merges.forEach(({ tile, value }) => {
    tile.value = value;
    const el = tileEls.get(tile.id);
    if (!el) return;
    el.dataset.value = String(value);
    el.textContent = String(value);
    el.classList.toggle('tile--beyond', value >= 2048);
    fitFont(el, value);
    popTile(el);
  });

  commitBoard(plan.board);

  if (plan.merges.length > 0) {
    sound.playMerge(plan.merges.map(merge => merge.value));
  }

  state.score += plan.gained;
  if (state.score > state.best) {
    state.best = state.score;
    saveBest(state.n, state.best);
  }
  state.snapshot = snapshot;

  layout();
  spawnTile();

  const reachedWin = !state.won && maxValue(state.board, state.n) >= WIN_VALUE;
  if (reachedWin) state.won = true;

  const gameOver = isGameOver(state.board, state.n);
  state.over = gameOver;
  state.animating = false;

  if (plan.gained > 0) pulseScore();

  if (reachedWin) {
    state.overlayOpen = true;
    state.pending = null;
    scheduleOverlay('win');
    announce('你合成了 1024，取得胜利。');
  } else if (gameOver) {
    state.overlayOpen = true;
    state.pending = null;
    scheduleOverlay('lose');
    announce('没有可走的步数了，本局结束。');
  } else if (state.pending) {
    const nextDir = state.pending;
    state.pending = null;
    updateHud();
    requestMove(nextDir);
    return;
  }

  updateHud();
}

function commitBoard(board) {
  const n = state.n;
  state.board = board;
  state.tiles = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const tile = board[r][c];
      if (!tile) continue;
      tile.r = r;
      tile.c = c;
      state.tiles.push(tile);
    }
  }
}

function captureSnapshot() {
  return {
    values: state.board.map(row => row.map(tile => (tile ? tile.value : 0))),
    score: state.score,
    won: state.won,
  };
}

/* =========================================================
   撤销
   ========================================================= */

function undo() {
  if (!state.snapshot || state.animating) return;

  const snapshot = state.snapshot;
  state.snapshot = null;
  state.generation++;
  state.animating = false;
  state.pending = null;
  state.over = false;
  state.won = snapshot.won;
  state.score = snapshot.score;

  closeOverlay();

  state.nextId = 1;
  state.tiles = [];
  state.board = createBoard(state.n);

  for (let r = 0; r < state.n; r++) {
    for (let c = 0; c < state.n; c++) {
      const value = snapshot.values[r][c];
      if (!value) continue;
      const tile = createTile(value, r, c);
      state.board[r][c] = tile;
      state.tiles.push(tile);
    }
  }

  els.tiles.replaceChildren();
  tileEls.clear();
  layout();
  state.tiles.forEach(tile => makeTileEl(tile, false));

  updateHud();
  announce('已撤销上一步。');
}

/* =========================================================
   结算浮层
   ========================================================= */

function scheduleOverlay(kind) {
  clearOverlayTimer();
  overlayTimer = window.setTimeout(() => showOverlay(kind), 320);
}

function clearOverlayTimer() {
  if (overlayTimer) {
    window.clearTimeout(overlayTimer);
    overlayTimer = 0;
  }
}

function showOverlay(kind) {
  overlayTimer = 0;
  if (!state.overlayOpen) return;

  const isWin = kind === 'win';
  const canUndo = Boolean(state.snapshot);
  const secondary = isWin
    ? '<button class="btn btn--card-ghost" type="button" data-action="restart">重新开始</button>'
    : canUndo
      ? '<button class="btn btn--card-ghost" type="button" data-action="undo">撤销一步</button>'
      : '';

  els.overlay.innerHTML =
    '<div class="overlay-card" role="dialog" aria-modal="true" aria-labelledby="overlayTitle">' +
      '<span class="overlay-seal" aria-hidden="true">' + (isWin ? '胜' : '终') + '</span>' +
      '<h2 class="overlay-title" id="overlayTitle">' + (isWin ? '合成了 1024' : '无路可走') + '</h2>' +
      '<p class="overlay-text">' + (isWin ? '盘面已成，继续挑战更高的数字。' : '盘面已满，也没有可合并的相邻数字。') + '</p>' +
      '<div class="overlay-actions">' +
        '<button class="btn btn--card-solid" type="button" data-action="' + (isWin ? 'continue' : 'restart') + '">' +
          (isWin ? '继续挑战' : '再来一局') +
        '</button>' +
        secondary +
      '</div>' +
    '</div>';

  els.overlay.hidden = false;
  updateUndo();

  const primary = els.overlay.querySelector('.overlay-actions .btn');
  if (primary) primary.focus();
}

function closeOverlay() {
  clearOverlayTimer();
  state.overlayOpen = false;
  els.overlay.hidden = true;
  els.overlay.replaceChildren();
  updateUndo();
}

function handleOverlayAction(action) {
  if (action === 'continue') {
    closeOverlay();
    els.board.focus();

    if (isGameOver(state.board, state.n)) {
      state.over = true;
      state.overlayOpen = true;
      updateUndo();
      scheduleOverlay('lose');
      announce('盘面已满，没有可走的步数了。');
    } else {
      announce('继续挑战。');
    }
  } else if (action === 'restart') {
    newGame();
    els.board.focus();
  } else if (action === 'undo') {
    undo();
    els.board.focus();
  }
}

/* =========================================================
   输入
   ========================================================= */

const KEY_DIRS = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right',
  w: 'up',
  W: 'up',
  s: 'down',
  S: 'down',
};

function bindInput() {
  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input, textarea, select')) return;

    const dir = KEY_DIRS[event.key];
    if (!dir) return;

    sound.unlock();
    event.preventDefault();
    requestMove(dir);
  });

  els.board.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (state.overlayOpen) return;
    sound.unlock();
    swipeStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  });

  window.addEventListener('pointerup', event => {
    if (!swipeStart || swipeStart.id !== event.pointerId) return;

    const { x, y } = swipeStart;
    swipeStart = null;

    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      requestMove(dx > 0 ? 'right' : 'left');
    } else {
      requestMove(dy > 0 ? 'down' : 'up');
    }
  });

  window.addEventListener('pointercancel', event => {
    if (swipeStart && swipeStart.id === event.pointerId) swipeStart = null;
  });

  els.newBtn.addEventListener('click', newGame);
  els.undoBtn.addEventListener('click', undo);
  els.soundBtn.addEventListener('click', () => {
    sound.toggleMuted();
    syncSoundButton();
  });

  els.overlay.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    handleOverlayAction(button.dataset.action);
  });

  // 浮层打开时把 Tab 焦点限制在卡片内
  els.overlay.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;

    const buttons = Array.from(els.overlay.querySelectorAll('button'));
    if (buttons.length === 0) return;

    const first = buttons[0];
    const last = buttons[buttons.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

/* =========================================================
   辅助
   ========================================================= */

function announce(message) {
  els.live.textContent = '';
  window.setTimeout(() => {
    els.live.textContent = message;
  }, 40);
}

/* =========================================================
   启动
   ========================================================= */

bindInput();
init();
