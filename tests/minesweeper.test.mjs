import test from "node:test";
import assert from "node:assert/strict";
import { Board } from "../public/minesweeper/board.mjs";

for (const [columns, rows, mines] of [
  [10, 10, 15],
  [13, 13, 34],
  [18, 17, 77],
]) {
  test(`${columns} × ${rows} 棋盘的每个首步都安全，布雷和数字正确`, () => {
    const count = columns * rows;
    for (let i = 0; i < count; i++) {
      const board = new Board({ columns, rows, mines });
      const first = board.cells[i];
      assert.equal(board.cells.length, count);
      assert.equal(board.cells[0].neighbors.length, 3);
      assert.equal(board.cells[1].neighbors.length, 5);
      assert.equal(board.cells[columns + 1].neighbors.length, 8);
      assert.ok(board.cells[0].neighbors.includes(board.cells[columns + 1]));
      board.reveal(first);
      assert.equal(first.count, 0);
      assert.ok([first, ...first.neighbors].every((cell) => cell.open && !cell.mine));
      assert.equal(board.cells.filter((cell) => cell.mine).length, mines);
      for (const cell of board.cells) {
        assert.equal(cell.count, cell.neighbors.filter((item) => item.mine).length);
      }
    }
  });
}

test("插旗不会启动计时，旗子数量有上限，撤旗后可翻开", () => {
  const board = new Board({ columns: 10, rows: 10, mines: 15 });
  board.cells.slice(0, 16).forEach((cell) => board.flag(cell));
  assert.equal(board.flags, 15);
  const first = board.cells[0];
  board.reveal(first);
  assert.equal(board.state, "ready");
  board.flag(first);
  board.reveal(first);
  assert.ok(first.open);
  assert.ok(!board.cells[1].open);
});

test("翻开所有安全格后获胜，不能再触雷", () => {
  const board = new Board({ columns: 10, rows: 10, mines: 15 });
  board.reveal(board.cells[0]);
  for (const cell of board.cells) if (!cell.mine) board.reveal(cell);
  assert.equal(board.state, "won");
  const mine = board.cells.find((cell) => cell.mine);
  board.reveal(mine);
  assert.ok(!mine.open);
});

test("快速展开时插错旗触雷，结束后不能再操作", () => {
  const board = new Board({ columns: 10, rows: 10, mines: 15 });
  // 固定一个局部局面，避免测试依赖随机布雷。
  const first = board.cells[0];
  const [mine, safe] = first.neighbors;
  board.state = "playing";
  first.open = true;
  first.count = 1;
  mine.mine = true;
  board.reveal(first);
  assert.equal(board.state, "playing");
  board.flag(safe);
  board.reveal(first);
  assert.equal(board.state, "lost");
  board.flag(safe);
  assert.ok(safe.flagged);
});
