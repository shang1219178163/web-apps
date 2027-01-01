/*
 * 1024 · 游戏规则层（纯函数，无 DOM 依赖）
 * 浏览器中挂到 window.Game1024，Node 中可 require 用于测试。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Game1024 = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIRECTIONS = ['left', 'right', 'up', 'down'];

  /** 生成 n×n 的空棋盘 */
  function createBoard(n) {
    return Array.from({ length: n }, () => Array(n).fill(null));
  }

  /**
   * 计算一次移动的结果，不修改原棋盘。
   * 返回：next 棋盘、每个方块的落点、被吞并的方块、合并记录、得分增量、是否发生移动。
   */
  function computeMove(board, n, dir) {
    if (!DIRECTIONS.includes(dir)) {
      throw new Error('未知方向：' + dir);
    }

    const next = createBoard(n);
    const moves = [];
    const merges = [];
    const consumed = [];
    let gained = 0;
    let moved = false;

    for (let line = 0; line < n; line++) {
      // 生成这一行/列从目标边开始的坐标顺序
      const slots = [];
      for (let k = 0; k < n; k++) {
        if (dir === 'left') slots.push([line, k]);
        else if (dir === 'right') slots.push([line, n - 1 - k]);
        else if (dir === 'up') slots.push([k, line]);
        else slots.push([n - 1 - k, line]);
      }

      const tiles = [];
      for (const [r, c] of slots) {
        const tile = board[r][c];
        if (tile) tiles.push({ tile, fromR: r, fromC: c });
      }

      let slotIndex = 0;
      let last = null; // { tile, value, slot, merged } 最近落下的方块

      for (const entry of tiles) {
        const tile = entry.tile;

        if (last && !last.merged && last.value === tile.value) {
          // 与最近的方块合并；同一步内每个方块最多合并一次
          const [r, c] = last.slot;
          const value = last.value * 2;
          const mergedTile = { ...last.tile, value, r, c };

          last.merged = true;
          last.tile = mergedTile;
          next[r][c] = mergedTile;

          gained += value;
          merges.push({ tile: mergedTile, value });
          consumed.push(tile);
          moves.push({ tile, r, c });
          moved = true;
        } else {
          if (slotIndex >= n) break;
          const slot = slots[slotIndex++];
          const [r, c] = slot;
          const placedTile = { ...tile, r, c };
          next[r][c] = placedTile;
          moves.push({ tile, r, c });
          if (entry.fromR !== r || entry.fromC !== c) moved = true;
          last = { tile: placedTile, value: tile.value, slot, merged: false };
        }
      }
    }

    return { board: next, moves, merges, consumed, gained, moved };
  }

  /** 是否已无路可走：没有空格，也没有相邻的相同数字 */
  function isGameOver(board, n) {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const tile = board[r][c];
        if (!tile) return false;
        if (c + 1 < n && board[r][c + 1] && board[r][c + 1].value === tile.value) {
          return false;
        }
        if (r + 1 < n && board[r + 1][c] && board[r + 1][c].value === tile.value) {
          return false;
        }
      }
    }
    return true;
  }

  /** 收集所有空格坐标 */
  function findEmptyCells(board, n) {
    const cells = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!board[r][c]) cells.push([r, c]);
      }
    }
    return cells;
  }

  /** 新方块数值：1 占 45%，2 占 45%，4 占 10% */
  function randomSpawnValue(rand) {
    const roll = (typeof rand === 'function' ? rand() : Math.random()) * 100;
    if (roll < 45) return 1;
    if (roll < 90) return 2;
    return 4;
  }

  /** 盘面上的最大数字 */
  function maxValue(board, n) {
    let max = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const tile = board[r][c];
        if (tile && tile.value > max) max = tile.value;
      }
    }
    return max;
  }

  return {
    createBoard,
    computeMove,
    isGameOver,
    findEmptyCells,
    randomSpawnValue,
    maxValue,
  };
});
