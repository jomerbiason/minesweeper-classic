'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/solver.js');

const grid = (rows, cols, v) => Array.from({ length: rows }, () => new Array(cols).fill(v));
const boardFrom = (rows, cols, mines) => {
  const b = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ mine: false, count: 0 })));
  mines.forEach(([r, c]) => { b[r][c].mine = true; });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    b[r][c].count = S.neighborsOf(rows, cols, r, c).filter(([a, d]) => b[a][d].mine).length;
  }
  return b;
};

test('neighborsOf: corner, edge and interior counts', () => {
  assert.equal(S.neighborsOf(5, 5, 0, 0).length, 3);
  assert.equal(S.neighborsOf(5, 5, 0, 2).length, 5);
  assert.equal(S.neighborsOf(5, 5, 2, 2).length, 8);
});

test('deduce: finds a forced mine', () => {
  const revealed = grid(3, 3, true); revealed[0][0] = false;
  const counts = grid(3, 3, 0); counts[0][1] = counts[1][0] = counts[1][1] = 1;
  const res = S.deduce({ rows: 3, cols: 3, revealed, knownMine: grid(3, 3, false), counts });
  assert.deepEqual(res.determined, [{ r: 0, c: 0, mine: true }]);
});

test('deduce: finds a forced safe cell once the mine is known', () => {
  const revealed = grid(3, 3, true); revealed[0][0] = false; revealed[0][2] = false;
  const knownMine = grid(3, 3, false); knownMine[0][0] = true;
  const counts = grid(3, 3, 0); counts[0][1] = counts[1][0] = counts[1][1] = 1;
  const res = S.deduce({ rows: 3, cols: 3, revealed, knownMine, counts });
  assert.ok(res.determined.some(d => d.r === 0 && d.c === 2 && d.mine === false));
});

test('deduce is sound: never calls a mine safe (or a safe cell a mine) on random boards', () => {
  for (let n = 0; n < 150; n++) {
    const rows = 9, cols = 9, mines = [];
    while (mines.length < 15) {
      const m = [Math.random() * rows | 0, Math.random() * cols | 0];
      if (Math.abs(m[0] - 4) + Math.abs(m[1] - 4) > 2 && !mines.some(x => x[0] === m[0] && x[1] === m[1])) mines.push(m);
    }
    const b = boardFrom(rows, cols, mines);
    const revealed = grid(rows, cols, false), counts = grid(rows, cols, 0);
    const stack = [[4, 4]];
    while (stack.length) {
      const [r, c] = stack.pop();
      if (revealed[r][c] || b[r][c].mine) continue;
      revealed[r][c] = true; counts[r][c] = b[r][c].count;
      if (!b[r][c].count) S.neighborsOf(rows, cols, r, c).forEach(p => stack.push(p));
    }
    const res = S.deduce({ rows, cols, revealed, knownMine: grid(rows, cols, false), counts });
    for (const d of res.determined) assert.equal(b[d.r][d.c].mine, d.mine, `unsound at ${d.r},${d.c}`);
  }
});

test('simulateSolve: solves an easy board and reports a true 50/50 as unsolved', () => {
  assert.equal(S.simulateSolve(boardFrom(5, 5, [[0, 0]]), 5, 5, 4, 4).solved, true);
  const guess = S.simulateSolve(boardFrom(2, 2, [[0, 1], [1, 0]]), 2, 2, 0, 0);
  assert.equal(guess.solved, false);
});

test('brute-force frontier cap is exposed and bounded', () => {
  assert.equal(S.MAX_BRUTE_FORCE_CELLS, 22);
});

test('seeded boards: deterministic, safe opening, right mine count, different per seed', () => {
  const a = S.generateSeededBoard('classic-daily-2026-12-10', 10, 10, 15);
  const b = S.generateSeededBoard('classic-daily-2026-12-10', 10, 10, 15);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.mines, S.generateSeededBoard('classic-daily-2026-12-11', 10, 10, 15).mines);
  assert.equal(a.mines.length, 15);
  const [sr, sc] = a.start;
  assert.ok(a.mines.every(([r, c]) => Math.abs(r - sr) > 1 || Math.abs(c - sc) > 1), 'opening area must be mine-free');
});

test('seeded boards: golden value for 2026-12-10 (a change here would change a live daily board)', () => {
  const g = S.generateSeededBoard('classic-daily-2026-12-10', 10, 10, 15);
  assert.deepEqual(g.start, [7, 8]);
  assert.deepEqual(g.mines.slice(0, 5), [[0, 5], [0, 6], [1, 4], [1, 6], [2, 0]]);
});

test('seeded boards are solvable without guessing (nearly) every day of a year', () => {
  let solved = 0;
  for (let d = 0; d < 120; d++) {
    const day = new Date(Date.UTC(2026, 0, 1 + d * 3)).toISOString().slice(0, 10);
    if (S.generateSeededBoard(`classic-daily-${day}`, 10, 10, 15).solved) solved++;
  }
  assert.ok(solved >= 115, `only ${solved}/120 solvable`);
});
