'use strict';
// Browser tests (real Chromium via Playwright). Dev tooling only: the game ships with zero dependencies.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2' };
let server, base, browser;

before(async () => {
  server = http.createServer((req, res) => {
    let p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
});
after(async () => { await browser.close(); server.close(); });

async function open({ touch = false, width = 800, height = 900, pre, sw = false, url = 'index.html' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, serviceWorkers: sw ? 'allow' : 'block' });
  if (pre) await ctx.addInitScript(pre);
  const page = await ctx.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => { if (!r.url().startsWith(base)) external.push(r.url()); });
  await page.goto(base + url);
  await page.waitForSelector('.cell', { state: 'attached' });
  return { ctx, page, errors, external };
}
const SOLVE = `(()=>{if(firstClick)reveal(Math.floor(rows/2),Math.floor(cols/2));let g=0;while(!gameOver&&g++<3000){const r=MinesweeperSolver.deduce({rows,cols,revealed:board.map(a=>a.map(c=>c.revealed)),knownMine:board.map(a=>a.map(c=>c.flagged&&c.mine)),counts:board.map(a=>a.map(c=>c.count))});const d=r.determined[0];if(!d)break;if(d.mine)toggleFlag(d.r,d.c);else reveal(d.r,d.c)}return gameOver})()`;
const customWin = async (page, r, c, m) => {
  await page.evaluate(([r, c, m]) => { document.getElementById('difficulty').value = 'custom'; initGame({ rows: r, cols: c, mines: m }); }, [r, c, m]);
  await page.evaluate(() => { reveal(Math.floor(rows / 2), Math.floor(cols / 2)); for (let a = 0; a < rows; a++) for (let b = 0; b < cols; b++) if (!board[a][b].mine) reveal(a, b); });
  return page.evaluate(() => gameOver && safeRemaining === 0);
};

test('loads cleanly: no console errors, no third-party requests', async () => {
  const { ctx, page, errors, external } = await open();
  await page.click('#settingsBtn'); await page.keyboard.press('Escape');
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  await ctx.close();
});

test('pause keeps elapsed time (it used to reset to 0)', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => { reveal(4, 4); startTime = Date.now() - 5000; togglePause(); });
  assert.ok(await page.evaluate(() => pausedElapsed) >= 5000);
  await page.evaluate(() => togglePause());
  assert.ok(await page.evaluate(() => elapsedMs()) >= 5000);
  await ctx.close();
});

test('restart on a custom board keeps its dimensions', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => { document.getElementById('difficulty').value = 'custom'; initGame({ rows: 6, cols: 7, mines: 5 }); initGame(); });
  assert.deepEqual(await page.evaluate(() => [rows, cols, mineCount]), [6, 7, 5]);
  await ctx.close();
});

test('winning shows the score breakdown and auto-flags mines', async () => {
  const { ctx, page } = await open();
  assert.equal(await page.evaluate(SOLVE), true);
  assert.ok(await page.evaluate(() => !document.getElementById('modalScoreBreakdown').hidden && /Total score/.test(document.getElementById('modalScoreBreakdown').innerHTML)));
  assert.equal(await page.evaluate(() => flaggedCount === mineCount), true);
  await ctx.close();
});

test('a corrupt save is discarded instead of breaking the page', async () => {
  const { ctx, page } = await open({ pre: () => localStorage.setItem('ms_save_v1', JSON.stringify({ difficulty: 'medium', rows: 10, cols: 10, cells: [1] })) });
  assert.equal(await page.evaluate(() => board.length), 10);
  await ctx.close();
});

test('blocked localStorage does not stop the game from loading', async () => {
  const { ctx, page, errors } = await open({ pre: () => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }) });
  assert.equal(await page.evaluate(() => board.length), 10); assert.deepEqual(errors, []);
  await ctx.close();
});

test('restart mid-game asks first; cancel keeps the game', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => reveal(4, 4));
  await page.click('#restartBtn');
  assert.equal(await page.evaluate(() => !document.getElementById('confirmModal').hidden), true);
  await page.click('#confirmCancelBtn');
  assert.equal(await page.evaluate(() => started), true);
  await page.click('#restartBtn'); await page.click('#confirmOkBtn');
  assert.equal(await page.evaluate(() => started), false);
  await ctx.close();
});

test('hints need a first move and cost points afterwards', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => giveHint());
  assert.equal(await page.evaluate(() => hintsRemaining), 3);
  await page.evaluate(() => { reveal(4, 4); giveHint(); });
  assert.equal(await page.evaluate(() => hintsRemaining), 2);
  await ctx.close();
});

test('keyboard: arrows move, F flags, P pauses and resumes', async () => {
  const { ctx, page } = await open();
  await page.focus('.cell[tabindex="0"]');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown');
  assert.deepEqual(await page.evaluate(() => [focusedCell.r, focusedCell.c]), [1, 1]);
  await page.keyboard.press('f'); assert.equal(await page.evaluate(() => board[1][1].flagged), true);
  await page.keyboard.press('Enter'); await page.keyboard.press('f'); // F on revealed is a no-op
  await page.evaluate(() => reveal(5, 5));
  await page.keyboard.press('p'); assert.equal(await page.evaluate(() => paused), true);
  await page.keyboard.press('p'); assert.equal(await page.evaluate(() => paused), false);
  await ctx.close();
});

test('touch: long-press flags at the threshold and release does not undo it', async () => {
  const { ctx, page } = await open({ touch: true, width: 390, height: 844 });
  const cdp = await ctx.newCDPSession(page);
  const b = await page.locator('.cell[data-r="3"][data-c="3"]').boundingBox();
  const pt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => board[3][3].flagged), true);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => board[3][3].flagged), true);
  await ctx.close();
});

test('custom board dialog rejects bad input', async () => {
  const { ctx, page } = await open();
  await page.selectOption('#difficulty', 'custom');
  for (const [r, c, m] of [[4, 10, 5], [10, 10, 92], [10, 10, 0], [10, 10, '5.5']]) {
    await page.fill('#customRows', String(r)); await page.fill('#customCols', String(c)); await page.fill('#customMines', String(m));
    await page.click('#customStartBtn');
    assert.equal(await page.evaluate(() => !document.getElementById('customModal').hidden), true, `${r}x${c} m=${m}`);
  }
  await ctx.close();
});

test('trivial custom boards do not unlock Flawless / Cartographer; real ones do', async () => {
  const { ctx, page } = await open();
  assert.equal(await customWin(page, 5, 5, 1), true);
  let u = await page.evaluate(() => Object.keys(unlockedAchievements));
  assert.ok(!u.includes('flawless') && !u.includes('custom_win'));
  await page.keyboard.press('Escape');
  assert.equal(await customWin(page, 8, 8, 10), true);
  u = await page.evaluate(() => Object.keys(unlockedAchievements));
  assert.ok(u.includes('flawless') && u.includes('custom_win'));
  await ctx.close();
});

test('no horizontal page overflow on a 320px phone, even on Expert', async () => {
  const { ctx, page } = await open({ width: 320, height: 640 });
  await page.selectOption('#difficulty', 'expert');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 320);
  await ctx.close();
});

test('works offline, including with a query string on the URL', async () => {
  const { ctx, page } = await open({ sw: true });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.goto(base + 'index.html?utm_source=cv');
  await page.waitForSelector('.cell', { state: 'attached' });
  assert.equal(await page.evaluate(() => document.fonts.check('600 14px Inter')), true);
  await ctx.close();
});

test('remembers the last difficulty (preset and custom) across reloads', async () => {
  const { ctx, page } = await open();
  await page.selectOption('#difficulty', 'hard');
  await page.reload(); await page.waitForSelector('.cell', { state: 'attached' });
  assert.equal(await page.evaluate(() => document.getElementById('difficulty').value), 'hard');
  await page.evaluate(() => { document.getElementById('difficulty').value = 'custom'; initGame({ rows: 6, cols: 7, mines: 5 }); });
  await page.reload(); await page.waitForSelector('.cell', { state: 'attached' });
  assert.deepEqual(await page.evaluate(() => [document.getElementById('difficulty').value, rows, cols, mineCount]), ['custom', 6, 7, 5]);
  await ctx.close();
});

test('? opens the help dialog and Esc closes it', async () => {
  const { ctx, page } = await open();
  await page.keyboard.press('?');
  assert.equal(await page.evaluate(() => !document.getElementById('helpModal').hidden && /Arrow keys/.test(document.getElementById('helpModal').textContent)), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.getElementById('helpModal').hidden), true);
  await page.click('#helpBtn');
  assert.equal(await page.evaluate(() => !document.getElementById('helpModal').hidden), true);
  await ctx.close();
});

test('colorblind-friendly numbers change the palette and persist', async () => {
  const { ctx, page } = await open();
  const n1 = () => page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--n1').trim());
  const before = await n1();
  await page.click('#settingsBtn'); await page.click('#cbBtn');
  assert.notEqual(await n1(), before);
  await page.reload(); await page.waitForSelector('.cell', { state: 'attached' });
  assert.equal(await page.evaluate(() => document.body.classList.contains('cb')), true);
  await ctx.close();
});

test('share result copies a summary after a win, and is hidden after a loss', async () => {
  const { ctx, page } = await open();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.slice(0, -1) });
  assert.equal(await page.evaluate(SOLVE), true);
  assert.equal(await page.evaluate(() => !document.getElementById('shareBtn').hidden), true);
  await page.click('#shareBtn');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^💣 Minesweeper Classic · Medium 10×10 · \d+:\d{2}\.\d{3} · \d+ pts · https:\/\/jomerbiason\.github\.io\/minesweeper-classic\/$/);
  await page.evaluate(() => { document.getElementById('modalOkBtn').click(); initGame(); reveal(4, 4); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (board[r][c].mine) { reveal(r, c); return; } });
  assert.equal(await page.evaluate(() => gameOver && document.getElementById('shareBtn').hidden), true);
  await ctx.close();
});

test('daily challenge: same board each time, opening pre-revealed, clock starts on first move', async () => {
  const { ctx, page } = await open();
  await page.selectOption('#difficulty', 'daily');
  const snap = () => page.evaluate(() => JSON.stringify(board.map(r => r.map(c => c.mine ? 1 : 0))));
  const first = await snap();
  await page.click('#restartBtn');
  assert.equal(await snap(), first);
  assert.deepEqual(await page.evaluate(() => [rows, cols, mineCount, started, safeRemaining < 85]), [10, 10, 15, false, true]);
  assert.match(await page.evaluate(() => document.getElementById('dailyBanner').textContent), /Daily challenge · \d{4}-\d{2}-\d{2} \(UTC\)/);
  await page.evaluate(() => { const c = board.flat().find(x => !x.revealed && !x.mine); c.el.click(); });
  assert.equal(await page.evaluate(() => started), true);
  await ctx.close();
});

test('daily challenge: a win is recorded, unlocks achievements and counts toward the streak', async () => {
  const { ctx, page } = await open();
  await page.selectOption('#difficulty', 'daily');
  assert.equal(await page.evaluate(SOLVE), true);
  const out = await page.evaluate(() => ({ wins: stats.dailyWins, saved: Object.keys(loadJSON(LS_KEYS.daily, {}).results), ach: Object.keys(unlockedAchievements), fastest: stats.fastestWinMs, share: document.getElementById('shareBtn').dataset.share }));
  assert.equal(out.wins, 1); assert.equal(out.saved.length, 1); assert.ok(out.ach.includes('daily_win'));
  assert.equal(out.fastest, null, 'daily wins must not set the global fastest win');
  assert.match(out.share, /Daily \d{4}-\d{2}-\d{2}/);
  await ctx.close();
});

test('daily streak math: consecutive UTC days, survives until a day is missed', async () => {
  const { ctx, page } = await open();
  const f = (d, t) => page.evaluate(([d, t]) => dailyStreaks(Object.fromEntries(d.map(x => [x, {}])), t), [d, t]);
  assert.deepEqual(await f(['2026-12-08', '2026-12-09', '2026-12-10'], '2026-12-10'), { current: 3, best: 3 });
  assert.deepEqual(await f(['2026-12-08', '2026-12-09'], '2026-12-10'), { current: 2, best: 2 }); // yesterday still counts
  assert.deepEqual(await f(['2026-12-06', '2026-12-07'], '2026-12-10'), { current: 0, best: 2 });  // streak broken
  assert.deepEqual(await f([], '2026-12-10'), { current: 0, best: 0 });
  await ctx.close();
});

test('daily game resumes after a reload, keeping the date it was started on', async () => {
  const { ctx, page } = await open();
  await page.selectOption('#difficulty', 'daily');
  await page.evaluate(() => board.flat().find(x => !x.revealed && !x.mine).el.click());
  const before = await page.evaluate(() => [dailyDate, board.flat().filter(c => c.revealed).length]);
  await page.reload(); await page.waitForSelector('.cell', { state: 'attached' });
  assert.deepEqual(await page.evaluate(() => [dailyDate, board.flat().filter(c => c.revealed).length, paused]), [...before, true]);
  // Simulate a save left over from an earlier day (edited in a fresh context: pagehide re-saves the live game).
  const old = await page.evaluate(() => Object.assign(JSON.parse(localStorage.getItem('ms_save_v1')), { dailyDate: '2026-01-01' }));
  await ctx.close();
  const again = await open({ pre: `localStorage.setItem('ms_save_v1', ${JSON.stringify(JSON.stringify(old))});` });
  assert.equal(await again.page.evaluate(() => dailyDate), '2026-01-01');
  assert.match(await again.page.evaluate(() => document.getElementById('dailyBanner').textContent), /2026-01-01/);
  await again.ctx.close();
});
