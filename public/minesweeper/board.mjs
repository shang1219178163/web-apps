const directions = [
  [-1, -1],
  [1, 1],
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];

export class Board {
  cells = [];
  state = "ready";
  flags = 0;

  constructor(size, mines) {
    this.size = size;
    this.mines = mines;
    const positions = new Map();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cell = { x, y, open: false, flagged: false, mine: false, count: 0 };
        positions.set([x, y].join(), cell);
        this.cells.push(cell);
      }
    }
    for (const cell of this.cells) {
      cell.neighbors = directions
        .map(([x, y]) => positions.get([cell.x + x, cell.y + y].join()))
        .filter(Boolean);
    }
  }

  get finished() {
    return this.state === "won" || this.state === "lost";
  }

  #plant(first) {
    const safe = new Set([first, ...first.neighbors]);
    const pool = this.cells.filter((cell) => !safe.has(cell));
    for (let i = 0; i < this.mines; i++) {
      const [mine] = pool.splice(Math.floor(Math.random() * pool.length), 1);
      mine.mine = true;
      for (const neighbor of mine.neighbors) neighbor.count++;
    }
    this.state = "playing";
  }

  flag(cell) {
    if (this.finished || cell.open || (!cell.flagged && this.flags === this.mines)) return;
    cell.flagged = !cell.flagged;
    this.flags += cell.flagged ? 1 : -1;
  }

  reveal(cell) {
    if (this.finished || cell.flagged) return;
    if (this.state === "ready") this.#plant(cell);
    // 数字周围的旗数相符时可快速展开，错旗仍会触雷。
    if (cell.open && cell.neighbors.filter((item) => item.flagged).length !== cell.count) return;
    const queue = cell.open ? [...cell.neighbors] : [cell];
    for (const item of queue) {
      if (item.open || item.flagged) continue;
      item.open = true;
      if (item.mine) {
        this.state = "lost";
        return;
      }
      if (!item.count) queue.push(...item.neighbors);
    }
    if (this.cells.every((item) => item.open || item.mine)) this.state = "won";
  }
}
