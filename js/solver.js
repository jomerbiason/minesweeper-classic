'use strict';

/* ============================================================
   Minesweeper Classic — Solver
   Pure constraint-propagation solver used to bias board generation
   toward logically-solvable layouts. No DOM access, no dependency on
   game.js's globals — every function takes plain arrays/objects in
   and returns plain data out, so it can be loaded and tested in
   isolation (including in plain Node, outside a browser).

   Exposes a single global: MinesweeperSolver.
   ============================================================ */

const MinesweeperSolver = (function () {
  // Brute-force fallback is only attempted on frontiers up to this size;
  // beyond it we report "cannot fully verify" instead of risking an
  // exponential stall (2^n candidate assignments in the worst case).
  const MAX_BRUTE_FORCE_CELLS = 22;
  // Node budget so a loosely-constrained frontier can't stall the page.
  const MAX_BRUTE_FORCE_NODES = 150000;

  function neighborsOf(rows, cols, r, c) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push([nr, nc]);
      }
    }
    return out;
  }

  const key = (r, c) => r + ',' + c;
  const unkey = (k) => k.split(',').map(Number);

  /**
   * One deduction pass over the current frontier.
   * state: { rows, cols, revealed: bool[][], knownMine: bool[][], counts: int[][] }
   * counts[r][c] is only meaningful where revealed[r][c] is true.
   * Returns { determined: [{r,c,mine}], stuck, frontierSize, verified, bruteForce }.
   */
  function deduce(state) {
    const { rows, cols, revealed, knownMine, counts } = state;
    const determinedSafe = new Set();
    const determinedMine = new Set();
    const constraints = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!revealed[r][c]) continue;
        const cnt = counts[r][c];
        if (!cnt) continue; // a revealed 0 has no hidden neighbors worth constraining

        const hiddenUnknown = [];
        let knownMineNeighbors = 0;
        for (const [nr, nc] of neighborsOf(rows, cols, r, c)) {
          if (revealed[nr][nc]) continue;
          if (knownMine[nr][nc]) { knownMineNeighbors++; continue; }
          hiddenUnknown.push(key(nr, nc));
        }
        if (!hiddenUnknown.length) continue;

        const remaining = cnt - knownMineNeighbors;
        if (remaining <= 0) {
          hiddenUnknown.forEach((k) => determinedSafe.add(k));
        } else if (remaining === hiddenUnknown.length) {
          hiddenUnknown.forEach((k) => determinedMine.add(k));
        } else {
          constraints.push({ cells: hiddenUnknown, remaining });
        }
      }
    }

    if (determinedSafe.size || determinedMine.size) {
      return finalize(determinedSafe, determinedMine, false);
    }

    // Subset rule: if constraint A's cells are a proper subset of B's cells,
    // the cells in (B - A) must account for exactly (B.remaining - A.remaining) mines.
    for (let i = 0; i < constraints.length; i++) {
      for (let j = 0; j < constraints.length; j++) {
        if (i === j) continue;
        const a = constraints[i], b = constraints[j];
        if (a.cells.length >= b.cells.length) continue;
        const setA = new Set(a.cells);
        if (!a.cells.every((c) => b.cells.includes(c))) continue;
        const diffCells = b.cells.filter((c) => !setA.has(c));
        const diffMines = b.remaining - a.remaining;
        if (diffMines === 0) {
          diffCells.forEach((c) => determinedSafe.add(c));
        } else if (diffMines === diffCells.length) {
          diffCells.forEach((c) => determinedMine.add(c));
        }
      }
    }

    if (determinedSafe.size || determinedMine.size) {
      return finalize(determinedSafe, determinedMine, false);
    }

    // Brute-force fallback over the frontier cells still implicated by
    // unresolved constraints — enumerate valid mine/safe assignments and
    // check which cells are constant across every valid assignment.
    if (constraints.length) {
      const frontierSet = new Set();
      constraints.forEach((cst) => cst.cells.forEach((c) => frontierSet.add(c)));
      const frontier = [...frontierSet];
      if (frontier.length > MAX_BRUTE_FORCE_CELLS) {
        return { determined: [], stuck: true, frontierSize: frontier.length, verified: false, bruteForce: false };
      }
      const result = bruteForce(frontier, constraints);
      if (result && (result.safe.size || result.mine.size)) return finalize(result.safe, result.mine, true);
      return { determined: [], stuck: true, frontierSize: frontier.length, verified: true, bruteForce: true };
    }

    return { determined: [], stuck: true, frontierSize: 0, verified: true, bruteForce: false };
  }

  function finalize(safeSet, mineSet, viaBruteForce) {
    const determined = [];
    safeSet.forEach((k) => { const [r, c] = unkey(k); determined.push({ r, c, mine: false }); });
    mineSet.forEach((k) => { const [r, c] = unkey(k); determined.push({ r, c, mine: true }); });
    return { determined, stuck: determined.length === 0, bruteForce: !!viaBruteForce, verified: true };
  }

  // Backtracking search over the frontier (pruned against constraints as
  // it goes) rather than a blind 2^n enumeration — much faster in practice
  // for the frontier sizes Minesweeper actually produces.
  function bruteForce(frontier, constraints) {
    const n = frontier.length;
    const indexOf = new Map(frontier.map((cell, i) => [cell, i]));
    const cellConstraints = constraints.map((cst) => ({
      idxs: cst.cells.map((c) => indexOf.get(c)),
      remaining: cst.remaining,
    }));
    const assignment = new Array(n).fill(null); // null = unresolved, true = mine, false = safe
    const canMine = new Array(n).fill(0); // per-cell: in how many valid assignments is it a mine?
    let total = 0, nodes = 0, aborted = false;

    function isConsistentPartial() {
      for (const cst of cellConstraints) {
        let assignedMines = 0, unknownCount = 0;
        for (const idx of cst.idxs) {
          if (assignment[idx] === true) assignedMines++;
          else if (assignment[idx] === null) unknownCount++;
        }
        if (assignedMines > cst.remaining) return false;
        if (assignedMines + unknownCount < cst.remaining) return false;
      }
      return true;
    }

    function isFullyConsistent() {
      for (const cst of cellConstraints) {
        let mines = 0;
        for (const idx of cst.idxs) if (assignment[idx] === true) mines++;
        if (mines !== cst.remaining) return false;
      }
      return true;
    }

    function backtrack(i) {
      if (aborted) return;
      if (++nodes > MAX_BRUTE_FORCE_NODES) { aborted = true; return; }
      if (i === n) {
        if (isFullyConsistent()) { total++; for (let k = 0; k < n; k++) if (assignment[k]) canMine[k]++; }
        return;
      }
      assignment[i] = true;
      if (isConsistentPartial()) backtrack(i + 1);
      assignment[i] = false;
      if (isConsistentPartial()) backtrack(i + 1);
      assignment[i] = null;
    }
    backtrack(0);

    if (aborted || !total) return null; // budget hit, or inconsistent state
    const safe = new Set(), mine = new Set();
    for (let i = 0; i < n; i++) {
      if (canMine[i] === 0) safe.add(frontier[i]);
      else if (canMine[i] === total) mine.add(frontier[i]);
    }
    return { safe, mine };
  }

  /**
   * Simulate a perfect logical player solving `trueBoard` (the actual,
   * already-placed mine layout) starting from (startR, startC). This is a
   * generation-time helper: it knows the true mine layout (so it can tell
   * what a reveal uncovers), but the deduction logic it drives only ever
   * looks at revealed counts / inferred mines, never at the hidden truth
   * directly — the same information a real player would have.
   *
   * trueBoard: rows x cols array of { mine: bool, count: int }.
   * Returns { solved, revealedCount, totalSafe, stuckFrontier?, verified? }.
   */
  function simulateSolve(trueBoard, rows, cols, startR, startC) {
    const revealed = Array.from({ length: rows }, () => new Array(cols).fill(false));
    const knownMine = Array.from({ length: rows }, () => new Array(cols).fill(false));
    const counts = Array.from({ length: rows }, () => new Array(cols).fill(0));
    let revealedCount = 0;
    let mineTotal = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (trueBoard[r][c].mine) mineTotal++;
    const totalSafe = rows * cols - mineTotal;

    function revealCell(r, c) {
      if (revealed[r][c] || trueBoard[r][c].mine) return;
      const stack = [[r, c]];
      while (stack.length) {
        const [cr, cc] = stack.pop();
        if (revealed[cr][cc] || trueBoard[cr][cc].mine) continue;
        revealed[cr][cc] = true;
        counts[cr][cc] = trueBoard[cr][cc].count;
        revealedCount++;
        if (trueBoard[cr][cc].count === 0) {
          for (const [nr, nc] of neighborsOf(rows, cols, cr, cc)) {
            if (!revealed[nr][nc] && !trueBoard[nr][nc].mine) stack.push([nr, nc]);
          }
        }
      }
    }

    revealCell(startR, startC);

    const maxSteps = rows * cols * 4 + 10; // safety bound, not expected to be hit
    let steps = 0;
    while (revealedCount < totalSafe && steps < maxSteps) {
      steps++;
      const result = deduce({ rows, cols, revealed, knownMine, counts });
      if (!result.determined.length) {
        return {
          solved: false,
          revealedCount,
          totalSafe,
          stuckFrontier: result.frontierSize || 0,
          verified: result.verified !== false,
        };
      }
      for (const { r, c, mine } of result.determined) {
        if (mine) knownMine[r][c] = true;
        else revealCell(r, c);
      }
    }
    return { solved: revealedCount >= totalSafe, revealedCount, totalSafe };
  }

  // ---- Seeded generation (daily challenge) -------------------------------
  // Deterministic: the same seed string yields the same board on every device,
  // so it uses no Math.random() and no time budget. Don't change the algorithm
  // casually, it would change today's board for players on different versions.
  function seededRandom(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    let a = (h ^ (h >>> 16)) >>> 0; // mulberry32 state
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Returns { mines: [[r,c]...], start: [r,c], solved, attempts }. `start` is an
   * interior cell whose 3x3 neighborhood is mine-free (a guaranteed opening),
   * and the layout is logically solvable from it whenever one is found within
   * maxAttempts (deterministic cap).
   */
  function generateSeededBoard(seed, rows, cols, mineCount, maxAttempts) {
    const rand = seededRandom(seed);
    const cap = maxAttempts || 300;
    const sr = 1 + Math.floor(rand() * (rows - 2));
    const sc = 1 + Math.floor(rand() * (cols - 2));
    const candidates = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (Math.abs(r - sr) > 1 || Math.abs(c - sc) > 1) candidates.push([r, c]);
    }
    let mines = [], solved = false, attempts = 0;
    while (attempts < cap && !solved) {
      attempts++;
      for (let i = candidates.length - 1; i > 0; i--) { // Fisher-Yates
        const j = Math.floor(rand() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      mines = candidates.slice(0, mineCount).map(m => m.slice()).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      const board = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ mine: false, count: 0 })));
      mines.forEach(([r, c]) => { board[r][c].mine = true; });
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        board[r][c].count = neighborsOf(rows, cols, r, c).filter(([a, b]) => board[a][b].mine).length;
      }
      solved = simulateSolve(board, rows, cols, sr, sc).solved;
    }
    return { mines, start: [sr, sc], solved, attempts };
  }

  return { neighborsOf, deduce, simulateSolve, seededRandom, generateSeededBoard, MAX_BRUTE_FORCE_CELLS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MinesweeperSolver;
