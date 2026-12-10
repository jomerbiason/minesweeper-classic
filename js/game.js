'use strict';

/* ============================================================
   Minesweeper Classic — Game Engine
   Vanilla JS, no build step, no dependencies.
   Sections: Config → State → Persistence → Audio → FX →
             Board/Render → Game Logic → Scoring → Achievements →
             Modals/UI → Event wiring → Init
   ============================================================ */

// ---------- Config ----------
const SITE_URL = 'https://jomerbiason.github.io/minesweeper-classic/';

const LEVELS = {
  easy:   { rows: 8,  cols: 8,  mines: 10 },
  medium: { rows: 10, cols: 10, mines: 15 },
  hard:   { rows: 16, cols: 16, mines: 40 },
  expert: { rows: 16, cols: 30, mines: 99 },
  daily:  { rows: 10, cols: 10, mines: 15 }, // same seeded board for everyone each UTC day
};

const ACHIEVEMENTS = [
  { id: 'daily_win',    name: 'Daily Driver',     desc: 'Win a daily challenge.',                  icon: '📅', check: s => s.dailyWins >= 1 },
  { id: 'daily_3',      name: 'Creature of Habit', desc: 'Win the daily challenge 3 days in a row.', icon: '🔥', check: s => s.dailyBestStreak >= 3 },
  { id: 'first_win',    name: 'First Blood',     desc: 'Win your first game.',                    icon: '🏆', check: s => s.totalWins >= 1 },
  { id: 'speed_30',     name: 'Speed Demon',      desc: 'Win any game in under 30 seconds.',       icon: '⚡', check: s => s.fastestWinMs !== null && s.fastestWinMs < 30000 },
  { id: 'flawless',     name: 'Flawless',         desc: 'Win without placing a single flag (custom boards: 8×8+ with 12%+ mines).',      icon: '✨', check: s => s.lastGameFlawless },
  { id: 'hard_win',     name: 'Veteran',          desc: 'Win on Hard difficulty.',                 icon: '🎖', check: s => s.wonOnHard },
  { id: 'expert_win',   name: 'Field Marshal',    desc: 'Win on Expert difficulty.',                icon: '👑', check: s => s.wonOnExpert },
  { id: 'ten_games',    name: 'Regular',          desc: 'Play 10 games.',                          icon: '🔟', check: s => s.totalGames >= 10 },
  { id: 'streak_3',     name: 'On a Roll',        desc: 'Win 3 games in a row.',                    icon: '🔥', check: s => s.bestStreak >= 3 },
  { id: 'custom_win',   name: 'Cartographer',     desc: 'Win a custom board of 8×8 or larger with 12%+ mines.',                 icon: '🗺', check: s => s.wonCustom },
];

// ---------- State ----------
let board = [];
let rows = 10, cols = 10, mineCount = 15;
let currentDifficulty = 'medium';
let gameOver = false;
let paused = false;
let started = false;
let firstClick = true;
let startTime = 0;
let pausedElapsed = 0;
let timerInterval = null;
let score = 0;
let flaggedCount = 0;
let safeRemaining = 0;
let hintsRemaining = 3;
let usedAnyFlag = false;
let audioCtx = null;
let soundOn = true;
let focusedCell = { r: 0, c: 0 };
let lastActiveElementBeforeModal = null;
let openModalStack = [];
let lastCustomDims = null;
let customConfirmed = false;
let hintPenalty = 0;
let pendingAction = null;
let dailyDate = null;          // UTC date (YYYY-MM-DD) of the daily board in play
let dailyDateOverride = null;  // set while restoring a saved daily from an earlier day
let confirmAccepted = false;

// ---------- DOM refs ----------
const $ = id => document.getElementById(id);
const boardEl = $('board');
const timerEl = $('timer');
const scoreEl = $('scoreEl');
const minesLeftEl = $('minesLeft');
const bestTimeEl = $('bestTime');
const bestTimeChip = $('bestTimeChip');
const streakEl = $('streakEl');
const difficultySelect = $('difficulty');
const liveStatusEl = $('liveStatus');
const toastRegion = $('toastRegion');
const fxCanvas = $('fxCanvas');

// ============================================================
// Persistence
// ============================================================
const LS_KEYS = {
  theme: 'ms_theme',
  colorTheme: 'ms_color_theme',
  sound: 'ms_sound',
  stats: 'ms_stats_v2',
  achievements: 'ms_achievements_v1',
  save: 'ms_save_v1',
  history: 'ms_history_v1',
  difficulty: 'ms_difficulty_v1',
  custom: 'ms_custom_v1',
  cb: 'ms_colorblind_v1',
  daily: 'ms_daily_v1',
  best: diff => `ms_best_${diff}`,
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage may be full/unavailable */ }
}

function defaultStats() {
  return {
    totalGames: 0, totalWins: 0, totalLosses: 0,
    currentStreak: 0, bestStreak: 0,
    fastestWinMs: null, totalTimePlayedMs: 0,
    wonOnHard: false, wonOnExpert: false, wonCustom: false,
    dailyWins: 0, dailyBestStreak: 0,
    lastGameFlawless: false,
    perDifficulty: {},
  };
}
let stats = Object.assign(defaultStats(), loadJSON(LS_KEYS.stats, {}) || {});
if (!stats.perDifficulty || typeof stats.perDifficulty !== 'object') stats.perDifficulty = {};
let unlockedAchievements = loadJSON(LS_KEYS.achievements, {}) || {};

// Direct localStorage calls throw when storage is blocked (private modes,
// in-app browsers); these never do, so the game still loads.
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
function lsRemove(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }

function persistStats() { saveJSON(LS_KEYS.stats, stats); }
function persistAchievements() { saveJSON(LS_KEYS.achievements, unlockedAchievements); }

// ============================================================
// Audio (WebAudio, no external files — keeps repo dependency-free)
// ============================================================
function playTone(freq, duration, type = 'square') {
  if (!soundOn) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = freq;
    osc.type = type;
    osc.start();
    gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) { /* audio unsupported / blocked — fail silently */ }
}

function setColorblind(on) {
  document.body.classList.toggle('cb', !!on);
  saveJSON(LS_KEYS.cb, !!on);
  const btn = $('cbBtn');
  btn.textContent = on ? '🎨 On' : '🎨 Off';
  btn.setAttribute('aria-pressed', String(!!on));
}

function setSound(on) {
  soundOn = on;
  saveJSON(LS_KEYS.sound, on);
  const btn = $('soundBtn');
  btn.textContent = on ? '🔊 On' : '🔇 Off';
  btn.setAttribute('aria-pressed', String(on));
}

// ============================================================
// Visual FX — confetti + explosion particles on <canvas>, respects
// prefers-reduced-motion by skipping animation entirely.
// ============================================================
const reduceMotionMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const fxCtx = fxCanvas.getContext('2d');
function resizeFxCanvas() {
  fxCanvas.width = window.innerWidth;
  fxCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeFxCanvas);
resizeFxCanvas();

function runParticles(particles, onDone, maxFrames = 90) {
  if (reduceMotionMQ.matches) { onDone && onDone(); return; }
  let frame = 0;
  function tick() {
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    let alive = false;
    for (const p of particles) {
      if (p.life <= 0) continue;
      alive = true;
      p.x += p.vx; p.y += p.vy; p.vy += p.gravity || 0.12; p.life--;
      fxCtx.globalAlpha = Math.max(0, p.life / p.maxLife);
      fxCtx.fillStyle = p.color;
      if (p.shape === 'rect') {
        fxCtx.save();
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate((p.rotation || 0) + frame * 0.05);
        fxCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        fxCtx.restore();
      } else {
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fxCtx.fill();
      }
    }
    fxCtx.globalAlpha = 1;
    frame++;
    if (alive && frame < maxFrames) {
      requestAnimationFrame(tick);
    } else {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      onDone && onDone();
    }
  }
  requestAnimationFrame(tick);
}

function launchConfetti() {
  const colors = ['#ffb020', '#37d0ff', '#34d399', '#ff5d5d', '#b28dff'];
  const particles = [];
  const cx = fxCanvas.width / 2;
  for (let i = 0; i < 140; i++) {
    particles.push({
      x: cx + (Math.random() - 0.5) * 200,
      y: -20 - Math.random() * 100,
      vx: (Math.random() - 0.5) * 6,
      vy: Math.random() * 3 + 2,
      gravity: 0.08,
      size: 4 + Math.random() * 5,
      color: colors[i % colors.length],
      shape: 'rect',
      rotation: Math.random() * Math.PI,
      life: 140 + Math.random() * 40,
      maxLife: 180,
    });
  }
  // Confetti particles live ~180 frames; the default 90-frame cap cut them off mid-air.
  runParticles(particles, null, 200);
}

function explosionParticles(cellEl) {
  const rect = cellEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const particles = [];
  for (let i = 0; i < 26; i++) {
    const angle = (Math.PI * 2 * i) / 26 + Math.random() * 0.3;
    const speed = 2 + Math.random() * 4;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 0.15,
      size: 2 + Math.random() * 3,
      color: i % 2 === 0 ? '#ff5d5d' : '#ffb020',
      shape: 'circle',
      life: 40 + Math.random() * 20,
      maxLife: 60,
    });
  }
  runParticles(particles);
}

// ============================================================
// Toasts
// ============================================================
function showToast(text, icon = '🏅') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = `${icon} ${text}`;
  toastRegion.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

// ============================================================
// Timer
// ============================================================
function formatTime(ms) {
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const msPart = Math.floor(ms % 1000);
  return `${m}:${sec.toString().padStart(2, '0')}.${msPart.toString().padStart(3, '0')}`;
}
function elapsedMs() {
  if (!started) return 0;
  if (paused) return pausedElapsed;
  return Date.now() - startTime;
}
function startTimer() {
  clearInterval(timerInterval);
  startTime = Date.now() - pausedElapsed;
  timerInterval = setInterval(() => { timerEl.textContent = formatTime(elapsedMs()); }, 47);
}
function stopTimer() { clearInterval(timerInterval); }

// ============================================================
// HUD
// ============================================================
function updateHUD() {
  scoreEl.textContent = score;
  minesLeftEl.textContent = Math.max(0, mineCount - flaggedCount);
  $('hintCount').textContent = hintsRemaining;
  $('hintBtn').disabled = hintsRemaining <= 0;
  streakEl.textContent = stats.currentStreak;
}
// Custom boards vary in size, so a bare 'custom' key would lump every
// custom board's stats/best-time together — key by actual dimensions instead.
function statsDifficultyKey() {
  return currentDifficulty === 'custom' ? `custom_${rows}x${cols}_${mineCount}` : currentDifficulty;
}
const DIFF_NAMES = { easy: 'Easy 8×8', medium: 'Medium 10×10', hard: 'Hard 16×16', expert: 'Expert 16×30', daily: 'Daily 10×10' };
function diffLabel(key) {
  const m = /^custom_(\d+)x(\d+)_(\d+)$/.exec(key);
  return DIFF_NAMES[key] || (m ? `Custom ${m[1]}×${m[2]} (${m[3]} mines)` : 'Custom');
}
function bestKey() { return LS_KEYS.best(statsDifficultyKey()); }
function loadBestTime() {
  const best = lsGet(bestKey());
  bestTimeEl.textContent = best ? formatTime(parseInt(best, 10)) : '--';
  bestTimeChip.classList.remove('new-best');
}
function saveBestTime(t) {
  const cur = lsGet(bestKey());
  const isNewBest = !cur || t < parseInt(cur, 10);
  if (isNewBest) lsSet(bestKey(), String(t));
  return isNewBest;
}

// ============================================================
// Theme
// ============================================================
function initTheme() {
  const saved = lsGet(LS_KEYS.theme);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  setDark(saved ? saved === 'dark' : prefersDark);
  setColorTheme(lsGet(LS_KEYS.colorTheme) || 'blueprint');
  setSound(loadJSON(LS_KEYS.sound, true));
  setColorblind(loadJSON(LS_KEYS.cb, false) === true);
}
function setDark(isDark) {
  document.body.classList.toggle('light', !isDark);
  $('darkBtn').setAttribute('aria-pressed', String(isDark));
  // Native controls (select popups, number inputs) follow color-scheme, not our body class.
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  lsSet(LS_KEYS.theme, isDark ? 'dark' : 'light');
}
function toggleDark() { setDark(document.body.classList.contains('light')); }
function setColorTheme(name) {
  document.body.classList.remove('theme-contrast');
  if (name === 'contrast') document.body.classList.add('theme-contrast');
  $('themeSelect').value = name;
  lsSet(LS_KEYS.colorTheme, name);
}

// ============================================================
// Board helpers
// ============================================================
function getNeighbors(r, c) {
  const out = [];
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      if (i === 0 && j === 0) continue;
      const nr = r + i, nc = c + j;
      if (nr >= 0 && nc >= 0 && nr < rows && nc < cols) out.push({ r: nr, c: nc });
    }
  }
  return out;
}
function responsiveCellSize() {
  const available = Math.min(window.innerWidth - 76, 900);
  const raw = Math.floor((available - (cols - 1) * 2) / cols);
  return Math.max(24, Math.min(32, raw)); // 24px = WCAG 2.5.8 minimum target; wide boards scroll sideways instead
}
function cellLabel(cell) {
  if (cell.wrongFlag) return 'incorrectly flagged, no mine here';
  if (cell.flagged) return 'flagged, hidden tile';
  if (!cell.revealed) return 'hidden tile';
  if (cell.mine) return 'mine';
  if (cell.count > 0) return `revealed, ${cell.count} adjacent mine${cell.count === 1 ? '' : 's'}`;
  return 'revealed, empty';
}
function updateCellA11y(cell, r, c) {
  cell.el.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}, ${cellLabel(cell)}`);
}

// ============================================================
// Game lifecycle
// ============================================================
function resolveDifficultyDims(diff, customDims) {
  if (diff === 'custom' && customDims) return customDims;
  const l = LEVELS[diff] || LEVELS.medium;
  return { rows: l.rows, cols: l.cols, mines: l.mines };
}

function setPausedUI(p) {
  $('pauseOverlay').hidden = !p;
  $('pauseBtn').setAttribute('aria-pressed', String(p));
  // Hiding the board (not just overlaying it) also hides it from screen readers
  // and from the pause-to-peek trick when a wide board is scrolled sideways.
  boardEl.style.visibility = p ? 'hidden' : '';
}

function initGame(customDims) {
  clearSavedGame();
  // Restart on a custom board used to rebuild a default 10x10 under the 'custom' key.
  if (difficultySelect.value === 'custom' && !customDims) {
    if (lastCustomDims) customDims = lastCustomDims;
    else difficultySelect.value = 'medium';
  }
  currentDifficulty = difficultySelect.value;
  const dims = resolveDifficultyDims(currentDifficulty, customDims);
  if (currentDifficulty === 'custom') lastCustomDims = { rows: dims.rows, cols: dims.cols, mines: dims.mines };
  lsSet(LS_KEYS.difficulty, currentDifficulty); // remembered for the next visit
  if (currentDifficulty === 'custom') saveJSON(LS_KEYS.custom, lastCustomDims);
  rows = dims.rows; cols = dims.cols; mineCount = dims.mines;

  board = [];
  gameOver = false; paused = false; started = false; firstClick = true;
  score = 0; flaggedCount = 0; hintsRemaining = 3; usedAnyFlag = false; hintPenalty = 0;
  focusedCell = { r: 0, c: 0 };
  safeRemaining = rows * cols - mineCount;
  pausedElapsed = 0;
  stopTimer();
  timerEl.textContent = '0:00.000';
  setPausedUI(false);
  boardEl.innerHTML = '';

  const cellSize = responsiveCellSize();
  boardEl.style.setProperty('--cell-size', cellSize + 'px');
  boardEl.style.gridTemplateColumns = `repeat(${cols}, var(--cell-size, 32px))`;

  loadBestTime();
  updateHUD();
  liveStatusEl.textContent = `New ${currentDifficulty} game started. ${rows} by ${cols} grid, ${mineCount} mines.`;

  for (let r = 0; r < rows; r++) {
    board[r] = [];
    const rowEl = document.createElement('div');
    rowEl.className = 'board-row'; rowEl.setAttribute('role', 'row'); // grid > row > gridcell
    boardEl.appendChild(rowEl);
    for (let c = 0; c < cols; c++) {
      const el = document.createElement('div');
      el.className = 'cell';
      el.setAttribute('role', 'gridcell');
      el.setAttribute('tabindex', r === 0 && c === 0 ? '0' : '-1');
      el.dataset.r = r; el.dataset.c = c;

      // Per-cell closures avoid shared-timer race conditions between
      // simultaneous touches on different tiles.
      let longPressTriggered = false;
      let touchStartX = 0, touchStartY = 0, touchActive = false, longPressTimer = null;
      let lastTapTime = 0, lastTouchEnd = 0;

      el.addEventListener('click', e => {
        if (e.defaultPrevented || paused) return;
        focusedCell = { r, c };
        reveal(r, c);
      });
      el.addEventListener('dblclick', () => { if (!paused) chord(r, c); });
      // Android also fires contextmenu on a long press, which double-toggled the flag.
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (paused || touchActive || longPressTriggered || Date.now() - lastTouchEnd < 800) return;
        toggleFlag(r, c);
      });
      el.addEventListener('focus', () => {
        const prev = board[focusedCell.r]?.[focusedCell.c];
        if (prev) prev.el.setAttribute('tabindex', '-1');
        el.setAttribute('tabindex', '0');
        focusedCell = { r, c };
      });
      el.addEventListener('keydown', e => handleCellKeydown(e, r, c));
      el.addEventListener('touchstart', e => {
        if (paused) return;
        longPressTriggered = false; touchActive = true;
        touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY;
        longPressTimer = setTimeout(() => {
          if (touchActive) {
            longPressTriggered = true;
            toggleFlag(r, c); playTone(250, 0.05);
            if (navigator.vibrate) navigator.vibrate(25); // haptic confirmation where supported
          }
        }, 300);
      }, { passive: true });
      el.addEventListener('touchmove', e => {
        const mx = e.touches[0].clientX, my = e.touches[0].clientY;
        if (Math.abs(mx - touchStartX) > 10 || Math.abs(my - touchStartY) > 10) {
          clearTimeout(longPressTimer); longPressTriggered = false; touchActive = false;
        }
      }, { passive: true });
      el.addEventListener('touchcancel', () => { clearTimeout(longPressTimer); touchActive = false; longPressTriggered = false; }, { passive: true });
      el.addEventListener('touchend', e => {
        clearTimeout(longPressTimer); touchActive = false; lastTouchEnd = Date.now();
        if (paused) return;
        if (longPressTriggered) {
          e.preventDefault(); // flag was already placed when the 300ms threshold hit
        } else {
          const mx = e.changedTouches[0].clientX, my = e.changedTouches[0].clientY;
          if (Math.abs(mx - touchStartX) <= 10 && Math.abs(my - touchStartY) <= 10) {
            e.preventDefault();
            const cell = board[r][c];
            const now = Date.now();
            if (cell.revealed && cell.count > 0 && now - lastTapTime < 300) {
              lastTapTime = 0;
              chord(r, c);
            } else {
              lastTapTime = now;
              focusedCell = { r, c }; reveal(r, c);
            }
          }
        }
        longPressTriggered = false;
      }, { passive: false });

      board[r][c] = { mine: false, revealed: false, flagged: false, count: 0, el };
      updateCellA11y(board[r][c], r, c);
      rowEl.appendChild(el);
    }
  }
  placeMines();
  calcCounts();
  const banner = $('dailyBanner');
  banner.hidden = currentDifficulty !== 'daily';
  if (currentDifficulty === 'daily') {
    setupDailyBoard();
    banner.textContent = `📅 Daily challenge · ${dailyDate} (UTC) · the same board for everyone today`;
  }
  updateHUD();
}

function handleCellKeydown(e, r, c) {
  if (paused && e.key !== 'p' && e.key !== 'P') return;
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (moves[e.key]) {
    e.preventDefault();
    const [dr, dc] = moves[e.key];
    focusCellAt(Math.min(rows - 1, Math.max(0, r + dr)), Math.min(cols - 1, Math.max(0, c + dc)));
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    const cur = board[r][c];
    if (cur.revealed && cur.count > 0) chord(r, c); // keyboard chord
    else reveal(r, c);
  } else if (e.key === 'f' || e.key === 'F') {
    e.preventDefault(); toggleFlag(r, c);
  } else if (e.key === 'p' || e.key === 'P') {
    e.preventDefault(); togglePause();
  }
}
function focusCellAt(r, c) {
  const prev = board[focusedCell.r]?.[focusedCell.c]?.el;
  if (prev) prev.setAttribute('tabindex', '-1');
  const next = board[r][c].el;
  next.setAttribute('tabindex', '0'); next.focus();
  focusedCell = { r, c };
}

const todayUTC = () => new Date().toISOString().slice(0, 10);

// Consecutive-UTC-day win streaks from { 'YYYY-MM-DD': {...} }. The current
// streak survives until a day is actually missed (yesterday still counts).
function dailyStreaks(results, today) {
  const days = Object.keys(results || {}).sort();
  const dayNum = d => Math.round(Date.parse(d + 'T00:00:00Z') / 86400000);
  let best = 0, run = 0, prev = null;
  for (const d of days) { run = prev !== null && dayNum(d) === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = dayNum(d); }
  const alive = prev !== null && prev >= dayNum(today) - 1;
  return { current: alive ? run : 0, best };
}

function recordDailyWin(ms) {
  const data = loadJSON(LS_KEYS.daily, null) || {};
  data.results = data.results || {};
  const prev = data.results[dailyDate];
  if (!prev || ms < prev.ms) data.results[dailyDate] = { ms, score };
  saveJSON(LS_KEYS.daily, data);
  stats.dailyWins = Object.keys(data.results).length;
  stats.dailyBestStreak = dailyStreaks(data.results, todayUTC()).best;
}

// The daily board is seeded by the date, so it can't depend on the first click.
// The opening area is revealed for the player; the clock starts on their first move.
function setupDailyBoard() {
  dailyDate = dailyDateOverride || todayUTC();
  if (typeof MinesweeperSolver === 'undefined') return; // solver failed to load: keep a random board
  const g = MinesweeperSolver.generateSeededBoard(`classic-daily-${dailyDate}`, rows, cols, mineCount);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) board[r][c].mine = false;
  g.mines.forEach(([r, c]) => { board[r][c].mine = true; });
  calcCounts();
  firstClick = false;
  reveal(g.start[0], g.start[1]);
  stopTimer(); started = false; pausedElapsed = 0;
  timerEl.textContent = formatTime(0);
  clearSavedGame();
}

function placeMines() {
  let placed = 0;
  while (placed < mineCount) {
    const r = Math.random() * rows | 0, c = Math.random() * cols | 0;
    if (!board[r][c].mine) { board[r][c].mine = true; placed++; }
  }
}
function calcCounts() {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].mine) continue;
      let cnt = 0;
      for (const n of getNeighbors(r, c)) if (board[n.r][n.c].mine) cnt++;
      board[r][c].count = cnt;
    }
  }
}
function ensureSafeZone(r, c) {
  const zone = [{ r, c }, ...getNeighbors(r, c)];
  for (const space of zone) {
    if (board[space.r][space.c].mine) {
      board[space.r][space.c].mine = false;
      while (true) {
        const rr = Math.random() * rows | 0, cc = Math.random() * cols | 0;
        const inZone = zone.some(z => z.r === rr && z.c === cc);
        if (!board[rr][cc].mine && !inZone) { board[rr][cc].mine = true; break; }
      }
    }
  }
  calcCounts();
}

// ============================================================
// No-guess board generation (best-effort, retry-bounded)
//
// Naive random placement can produce genuine 50/50 situations that no
// amount of logic can resolve. After the first click's safe zone is
// carved out, run a full simulated solve (MinesweeperSolver) from that
// click; if it stalls with hidden cells remaining, reshuffle the mines
// and try again, up to a retry cap. If the cap is hit, the last attempt
// is used as-is — this is a best-effort reduction in forced guessing,
// not a guarantee (see the help text wording).
// ============================================================
const SOLVER_RETRY_CAPS = { easy: 100, medium: 150, hard: 200, expert: 250 };
function solverRetryCap() {
  if (currentDifficulty === 'custom') return Math.min(400, 100 + 2 * rows * cols);
  return SOLVER_RETRY_CAPS[currentDifficulty] ?? 150;
}
function resetMinePlacement() {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) board[r][c].mine = false;
  placeMines();
}
function snapshotTrueBoard() {
  const snap = [];
  for (let r = 0; r < rows; r++) {
    snap[r] = [];
    for (let c = 0; c < cols; c++) snap[r][c] = { mine: board[r][c].mine, count: board[r][c].count };
  }
  return snap;
}
function generateSolvableFirstClick(r, c) {
  ensureSafeZone(r, c);
  if (typeof MinesweeperSolver === 'undefined') return; // solver script failed to load — degrade to random placement
  const cap = solverRetryCap();
  const deadline = performance.now() + 600; // never freeze the first click on big boards
  let attempts = 0;
  let solved = MinesweeperSolver.simulateSolve(snapshotTrueBoard(), rows, cols, r, c).solved;
  while (!solved && attempts < cap && performance.now() < deadline) {
    attempts++;
    resetMinePlacement();
    ensureSafeZone(r, c);
    solved = MinesweeperSolver.simulateSolve(snapshotTrueBoard(), rows, cols, r, c).solved;
  }
}

// Iterative flood fill (stack-based) — safe for large empty regions.
function reveal(r, c) {
  if (gameOver || paused) return;
  const startCell = board[r][c];
  if (startCell.revealed || startCell.flagged) return;

  if (firstClick) { firstClick = false; generateSolvableFirstClick(r, c); }
  if (!started) { started = true; startTimer(); }

  const stack = [{ r, c }];
  let hitMine = false;
  let cascadeCount = 0;
  while (stack.length) {
    const { r: cr, c: cc } = stack.pop();
    const cell = board[cr][cc];
    if (cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    cell.el.classList.add('revealed');
    if (cell.mine) { hitMine = true; updateCellA11y(cell, cr, cc); explode(cell); break; }

    cascadeCount++;
    safeRemaining--;
    updateCellA11y(cell, cr, cc);
    if (cell.count > 0) {
      cell.el.textContent = cell.count;
      cell.el.classList.add(`n${cell.count}`);
    } else {
      for (const n of getNeighbors(cr, cc)) {
        const nb = board[n.r][n.c];
        if (!nb.revealed && !nb.flagged) stack.push(n);
      }
    }
  }
  if (!hitMine) {
    // Base points per tile, plus a small cascade bonus for chain reveals —
    // rewards finding open areas over single blind clicks.
    score += cascadeCount * 10 + (cascadeCount > 1 ? (cascadeCount - 1) * 2 : 0);
    playTone(400, 0.03);
    checkWin();
    updateHUD();
    persistGameState();
  }
}

function explode(cell) {
  gameOver = true;
  stopTimer();
  timerEl.textContent = formatTime(elapsedMs());
  playTone(100, 0.3, 'sawtooth');
  cell.el.classList.add('mine');
  cell.el.textContent = '💥';
  explosionParticles(cell.el);
  revealAll();
  updateHUD();
  liveStatusEl.textContent = 'Game over. You stepped on a mine.';
  recordGameEnd(false);
  clearSavedGame();
  showModal('Game Over', `You stepped on a mine. Final score: ${score}.`);
}

function toggleFlag(r, c) {
  if (gameOver || paused) return;
  const cell = board[r][c];
  if (cell.revealed) return;
  cell.flagged = !cell.flagged;
  usedAnyFlag = usedAnyFlag || cell.flagged;
  if (cell.flagged) { cell.el.textContent = '🚩'; cell.el.classList.add('flag'); flaggedCount++; }
  else { cell.el.textContent = ''; cell.el.classList.remove('flag'); flaggedCount--; }
  updateCellA11y(cell, r, c);
  updateHUD();
  persistGameState();
}

function revealAll() {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = board[r][c];
      if (cell.mine && !cell.revealed) {
        cell.el.classList.add('mine', 'revealed');
        cell.el.textContent = '💣';
        updateCellA11y(cell, r, c);
      }
      if (cell.flagged && !cell.mine) { cell.wrongFlag = true; cell.el.classList.add('wrong'); cell.el.textContent = '❌'; updateCellA11y(cell, r, c); }
    }
  }
}

function chord(r, c) {
  if (paused) return;
  const cell = board[r][c];
  if (!cell.revealed || cell.count === 0) return;
  const neighbors = getNeighbors(r, c);
  const flags = neighbors.filter(n => board[n.r][n.c].flagged).length;
  if (flags === cell.count) {
    for (const n of neighbors) if (!board[n.r][n.c].flagged) reveal(n.r, n.c);
  }
}

function giveHint() {
  if (gameOver || paused || hintsRemaining <= 0) return;
  // Before the first click the mines are re-rolled, so a hint would point at a stale layout.
  if (!started) { liveStatusEl.textContent = 'Make your first move before using a hint.'; showToast('Make your first move before using a hint.', '💡'); return; }
  let pick = null;
  if (typeof MinesweeperSolver !== 'undefined') { // prefer a cell that is provably safe
    const res = MinesweeperSolver.deduce({
      rows, cols,
      revealed: board.map(row => row.map(x => x.revealed)),
      knownMine: board.map(row => row.map(() => false)),
      counts: board.map(row => row.map(x => x.count)),
    });
    const safe = res.determined.filter(d => !d.mine && !board[d.r][d.c].flagged);
    if (safe.length) pick = safe[Math.random() * safe.length | 0];
  }
  if (!pick) {
    const candidates = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cell = board[r][c];
      if (!cell.revealed && !cell.mine && !cell.flagged) candidates.push({ r, c });
    }
    if (!candidates.length) return;
    pick = candidates[Math.random() * candidates.length | 0];
  }
  hintsRemaining--;
  const before = score;
  score = Math.max(0, score - 15); // hint costs points — risk/reward
  hintPenalty += before - score;
  const cell = board[pick.r][pick.c];
  cell.el.classList.add('hint');
  setTimeout(() => cell.el.classList.remove('hint'), 1200);
  liveStatusEl.textContent = `Hint: row ${pick.r + 1}, column ${pick.c + 1} is safe. ${hintsRemaining} hints left.`;
  updateHUD();
  persistGameState();
}

// ============================================================
// Scoring / Win / Loss
// ============================================================
function speedBonus(ms) {
  // Thresholds scale with board size so bigger boards get fairer bonuses.
  const totalCells = rows * cols;
  const parSeconds = totalCells * 1.1;
  const actualSeconds = ms / 1000;
  const ratio = Math.max(0, (parSeconds - actualSeconds) / parSeconds);
  return Math.round(ratio * 500);
}
function checkWin() {
  if (safeRemaining !== 0) return;
  gameOver = true;
  stopTimer();
  const t = elapsedMs();
  timerEl.textContent = formatTime(t);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { // classic auto-flag on win
    const cell = board[r][c];
    if (cell.mine && !cell.flagged) { cell.flagged = true; cell.el.textContent = '🚩'; cell.el.classList.add('flag'); updateCellA11y(cell, r, c); }
  }
  flaggedCount = mineCount;
  const bonus = speedBonus(t);
  score += bonus;
  const isNewBest = saveBestTime(t);
  loadBestTime();
  if (isNewBest) bestTimeChip.classList.add('new-best');
  playTone(900, 0.2, 'sine');
  liveStatusEl.textContent = `You win! Finished in ${formatTime(t)}.${isNewBest ? ' New best time!' : ''}`;

  launchConfetti();
  recordGameEnd(true, t);
  clearSavedGame();

  // The old code set breakdown.hidden = false and then showModal() hid it again,
  // so the breakdown never appeared. It's now passed to showModal directly.
  const tileScore = (rows * cols - mineCount) * 10;
  const cascadeBonus = Math.max(0, score - bonus - tileScore + hintPenalty);
  const breakdownHTML = `
    <div><span>Tile points</span><span>${tileScore}</span></div>
    <div><span>Cascade bonus</span><span>+${cascadeBonus}</span></div>
    <div><span>Speed bonus</span><span>+${bonus}</span></div>
    <div><span>Hint penalty (${3 - hintsRemaining} used)</span><span>-${hintPenalty}</span></div>
    <div><span><strong>Total score</strong></span><span><strong>${score}</strong></span></div>
  `;
  const boardLabel = currentDifficulty === 'daily' ? `Daily ${dailyDate}` : diffLabel(statsDifficultyKey());
  const shareText = `💣 Minesweeper Classic · ${boardLabel} · ${formatTime(t)} · ${score} pts · ${SITE_URL}`;
  showModal('You Win! 🎉', `Finished in ${formatTime(t)}${isNewBest ? ' — 🏆 New Best Time!' : ''}`, breakdownHTML, shareText);
}

// A 5x5 board with 1 mine isn't a real win. Custom boards only count toward
// Flawless / Cartographer when they're at least 8x8 with 12%+ mines.
function isQualifyingBoard() {
  return currentDifficulty !== 'custom' || (rows * cols >= 64 && mineCount / (rows * cols) >= 0.12);
}

function recordGameEnd(won, timeMs) {
  stats.totalGames++;
  stats.totalTimePlayedMs += elapsedMs();
  stats.lastGameFlawless = won && !usedAnyFlag && isQualifyingBoard();
  if (won) {
    stats.totalWins++;
    stats.currentStreak++;
    stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
    // Custom boards (e.g. 5x5 with 1 mine) have their own best times; keep them out of the global record.
    if (currentDifficulty !== 'custom' && currentDifficulty !== 'daily' && (stats.fastestWinMs === null || timeMs < stats.fastestWinMs)) stats.fastestWinMs = timeMs;
    if (currentDifficulty === 'hard') stats.wonOnHard = true;
    if (currentDifficulty === 'expert') stats.wonOnExpert = true;
    if (currentDifficulty === 'custom' && isQualifyingBoard()) stats.wonCustom = true;
  } else {
    stats.totalLosses++;
    stats.currentStreak = 0;
  }
  const key = statsDifficultyKey();
  stats.perDifficulty[key] = stats.perDifficulty[key] || { games: 0, wins: 0 };
  stats.perDifficulty[key].games++;
  if (won) stats.perDifficulty[key].wins++;

  if (won && currentDifficulty === 'daily') recordDailyWin(timeMs);
  const hist = loadJSON(LS_KEYS.history, []);
  const recent = Array.isArray(hist) ? hist : [];
  recent.unshift({ at: Date.now(), key, won, ms: won ? timeMs : elapsedMs(), score });
  saveJSON(LS_KEYS.history, recent.slice(0, 10));
  persistStats();
  checkAchievements();
  updateHUD();
}

// ============================================================
// Achievements
// ============================================================
function checkAchievements() {
  for (const a of ACHIEVEMENTS) {
    if (!unlockedAchievements[a.id] && a.check(stats)) {
      unlockedAchievements[a.id] = Date.now();
      showToast(`Achievement unlocked: ${a.name}`, a.icon);
      playTone(700, 0.08, 'triangle');
    }
  }
  persistAchievements();
}
function renderAchievements() {
  const list = $('achievementsList');
  list.innerHTML = '';
  for (const a of ACHIEVEMENTS) {
    const unlocked = !!unlockedAchievements[a.id];
    const li = document.createElement('li');
    li.className = unlocked ? 'unlocked' : '';
    li.innerHTML = `<span class="ach-icon">${a.icon}</span>
      <span><span class="ach-name">${a.name}</span><span class="ach-desc">${unlocked ? a.desc : '🔒 ' + a.desc}</span></span>`;
    list.appendChild(li);
  }
}

// ============================================================
// Stats panel
// ============================================================
function renderStats() {
  const list = $('statsList');
  const winRate = stats.totalGames ? Math.round((stats.totalWins / stats.totalGames) * 100) : 0;
  const rows_ = [
    ['Games played', stats.totalGames],
    ['Wins', stats.totalWins],
    ['Losses', stats.totalLosses],
    ['Win rate', `${winRate}%`],
    ['Current streak', stats.currentStreak],
    ['Best streak', stats.bestStreak],
    ['Fastest win', stats.fastestWinMs !== null ? formatTime(stats.fastestWinMs) : '--'],
    ['Total time played', formatTime(stats.totalTimePlayedMs)],
    ['Daily wins', stats.dailyWins || 0],
    ['Daily streak (best)', `${dailyStreaks((loadJSON(LS_KEYS.daily, null) || {}).results, todayUTC()).current} (${stats.dailyBestStreak || 0})`],
  ];
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  list.innerHTML = rows_.map(([k, v]) => row(k, v)).join('');

  const keys = Object.keys(DIFF_NAMES).concat(Object.keys(stats.perDifficulty).filter(k => k.startsWith('custom_')));
  $('statsByDiff').innerHTML = keys.map(k => {
    const pd = stats.perDifficulty[k], best = lsGet(LS_KEYS.best(k));
    if (!pd && !best) return '';
    const wins = pd ? `${pd.wins}/${pd.games} wins` : '0 games';
    return row(diffLabel(k), `${wins} · best ${best ? formatTime(parseInt(best, 10)) : '--'}`);
  }).join('') || row('No games yet', '');

  const hist = loadJSON(LS_KEYS.history, []);
  $('statsHistory').innerHTML = (Array.isArray(hist) && hist.length)
    ? hist.map(h => `<li><span>${h.won ? '✔ Win' : '✖ Loss'} · ${diffLabel(h.key)}</span><span>${formatTime(h.ms)} · ${h.score} pts</span></li>`).join('')
    : '<li>No games yet.</li>';
}

// ============================================================
// Save / Resume (persists an in-progress game across reloads)
// ============================================================
function persistGameState() {
  if (gameOver || !started) return;
  const flatCells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cell = board[r][c];
    flatCells.push([cell.mine ? 1 : 0, cell.revealed ? 1 : 0, cell.flagged ? 1 : 0, cell.count]);
  }
  saveJSON(LS_KEYS.save, {
    difficulty: currentDifficulty, rows, cols, mineCount,
    elapsed: elapsedMs(), score, hintPenalty, flaggedCount, hintsRemaining, safeRemaining, usedAnyFlag,
    dailyDate: currentDifficulty === 'daily' ? dailyDate : undefined,
    cells: flatCells,
  });
}
function clearSavedGame() { lsRemove(LS_KEYS.save); }
function restoreGameState(saved) {
  difficultySelect.value = saved.difficulty;
  dailyDateOverride = saved.difficulty === 'daily' ? (saved.dailyDate || null) : null;
  initGame(saved.difficulty === 'custom' ? { rows: saved.rows, cols: saved.cols, mines: saved.mineCount } : undefined);
  dailyDateOverride = null;
  let i = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const [mine, revealed, flagged, count] = saved.cells[i++];
    const cell = board[r][c];
    cell.mine = !!mine; cell.count = count;
    if (flagged) { cell.flagged = true; cell.el.textContent = '🚩'; cell.el.classList.add('flag'); }
    if (revealed) {
      cell.revealed = true; cell.el.classList.add('revealed');
      if (cell.count > 0) { cell.el.textContent = cell.count; cell.el.classList.add(`n${cell.count}`); }
    }
    updateCellA11y(cell, r, c);
  }
  firstClick = false; started = true;
  score = saved.score; flaggedCount = saved.flaggedCount;
  hintsRemaining = saved.hintsRemaining; hintPenalty = saved.hintPenalty ?? (3 - saved.hintsRemaining) * 15; safeRemaining = saved.safeRemaining; usedAnyFlag = saved.usedAnyFlag;
  pausedElapsed = saved.elapsed;
  paused = true;
  setPausedUI(true);
  timerEl.textContent = formatTime(pausedElapsed);
  updateHUD();
  // initGame() (called above) clears the save; rewrite it immediately so a
  // resumed-then-abandoned game (no click, no visibilitychange) stays resumable.
  persistGameState();
  // Overwrite initGame()'s "New game started" announcement — this is a resume,
  // not a fresh game, and screen-reader users should hear the correct one.
  liveStatusEl.textContent = `Resumed paused ${currentDifficulty} game. ${rows} by ${cols} grid, ${Math.max(0, mineCount - flaggedCount)} mines remaining unflagged.`;
}

// ============================================================
// Pause
// ============================================================
function togglePause() {
  if (gameOver || !started) return;
  // Capture elapsed time BEFORE flipping `paused`: elapsedMs() returns the stale
  // pausedElapsed once paused is true, which reset the clock on every pause.
  if (!paused) { pausedElapsed = elapsedMs(); paused = true; stopTimer(); timerEl.textContent = formatTime(pausedElapsed); persistGameState(); }
  else { paused = false; startTimer(); }
  setPausedUI(paused);
  if (paused) $('resumeBtn').focus();
  else board[focusedCell.r]?.[focusedCell.c]?.el.focus();
}

// ============================================================
// Modals (shared focus-trap dialog helper)
// ============================================================
function showModal(titleOrId, text, breakdownHTML, shareText) {
  let el, titleEl, textEl;
  if (text === undefined) {
    el = $(titleOrId);
  } else {
    el = $('modal'); titleEl = $('modalTitle'); textEl = $('modalText');
    titleEl.textContent = titleOrId; textEl.textContent = text;
    const bd = $('modalScoreBreakdown');
    bd.hidden = !breakdownHTML; bd.innerHTML = breakdownHTML || '';
    const sb = $('shareBtn');
    sb.hidden = !shareText; sb.dataset.share = shareText || '';
  }
  lastActiveElementBeforeModal = document.activeElement;
  el.hidden = false;
  openModalStack.push(el);
  const focusable = el.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  (focusable || el).focus();
  document.addEventListener('keydown', modalKeydownHandler);
}
function closeModal(el) {
  const target = el || openModalStack[openModalStack.length - 1];
  if (!target) return;
  target.hidden = true;
  // Cancelling the custom dialog must not leave the dropdown on 'Custom…' for a different board.
  if (target.id === 'customModal' && !customConfirmed) difficultySelect.value = currentDifficulty;
  if (target.id === 'confirmModal' && !confirmAccepted) { difficultySelect.value = currentDifficulty; pendingAction = null; }
  openModalStack = openModalStack.filter(m => m !== target);
  if (!openModalStack.length) document.removeEventListener('keydown', modalKeydownHandler);
  if (lastActiveElementBeforeModal) lastActiveElementBeforeModal.focus();
}
function modalKeydownHandler(e) {
  const top = openModalStack[openModalStack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') { closeModal(top); return; }
  if (e.key === 'Tab') {
    const focusables = top.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

// ============================================================
// Custom difficulty
// ============================================================
// Restart / difficulty change used to silently discard a game in progress.
function confirmAbandon(action) {
  if (!started || gameOver) { action(); return; }
  pendingAction = action;
  showModal('confirmModal');
}

function openCustomModal() {
  $('customError').textContent = '';
  if (lastCustomDims) { $('customRows').value = lastCustomDims.rows; $('customCols').value = lastCustomDims.cols; $('customMines').value = lastCustomDims.mines; }
  showModal('customModal');
}
function startCustomGame() {
  const num = id => { const v = $(id).value.trim(); return /^\d+$/.test(v) ? Number(v) : NaN; }; // parseInt accepted "5.5" and "5abc"
  const r = num('customRows'), c = num('customCols'), m = num('customMines');
  const errEl = $('customError');
  if (!Number.isFinite(r) || !Number.isFinite(c) || !Number.isFinite(m)) {
    errEl.textContent = 'Please enter whole numbers.'; return;
  }
  if (r < 5 || r > 30 || c < 5 || c > 30) {
    errEl.textContent = 'Rows and columns must be between 5 and 30.'; return;
  }
  const maxMines = r * c - 9; // leave room for a safe opening zone
  if (m < 1 || m > maxMines) {
    errEl.textContent = `Mines must be between 1 and ${maxMines} for a ${r}×${c} board.`; return;
  }
  errEl.textContent = '';
  customConfirmed = true;
  closeModal($('customModal'));
  customConfirmed = false;
  confirmAbandon(() => initGame({ rows: r, cols: c, mines: m }));
}

// ============================================================
// Resize handling (debounced)
// ============================================================
let resizeTimeout;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(() => {
    boardEl.style.setProperty('--cell-size', responsiveCellSize() + 'px');
  }, 150);
});

// P pauses from anywhere (cell handler already covers a focused cell).
document.addEventListener('keydown', e => {
  if ((e.key !== 'p' && e.key !== 'P') || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (openModalStack.length || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  e.preventDefault(); togglePause();
});

// Persist an in-progress game if the tab is closed / backgrounded.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) persistGameState();
});
window.addEventListener('pagehide', persistGameState);

// ============================================================
// Event wiring
// ============================================================
difficultySelect.addEventListener('change', () => {
  if (difficultySelect.value === 'custom') openCustomModal();
  else confirmAbandon(() => initGame());
});
$('restartBtn').addEventListener('click', () => confirmAbandon(() => initGame()));
$('confirmCancelBtn').addEventListener('click', () => closeModal($('confirmModal')));
$('confirmOkBtn').addEventListener('click', () => {
  confirmAccepted = true; closeModal($('confirmModal')); confirmAccepted = false;
  const action = pendingAction; pendingAction = null;
  if (action) action();
});
$('hintBtn').addEventListener('click', giveHint);
$('pauseBtn').addEventListener('click', togglePause);
$('resumeBtn').addEventListener('click', togglePause);
$('darkBtn').addEventListener('click', toggleDark);
$('themeSelect').addEventListener('change', e => setColorTheme(e.target.value));
$('soundBtn').addEventListener('click', () => setSound(!soundOn));
$('modalOkBtn').addEventListener('click', () => closeModal($('modal')));

// Share sheet on phones, clipboard elsewhere, with a legacy fallback for locked-down webviews.
async function shareResult(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    showToast('Result copied to clipboard', '📋');
  } catch (e) {
    if (e && e.name === 'AbortError') return; // player closed the share sheet
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { /* ignore */ }
    ta.remove();
    showToast(ok ? 'Result copied to clipboard' : 'Copy this: ' + text, '📋');
  }
}
$('shareBtn').addEventListener('click', () => shareResult($('shareBtn').dataset.share));
$('cbBtn').addEventListener('click', () => setColorblind(!document.body.classList.contains('cb')));
$('helpBtn').addEventListener('click', () => showModal('helpModal'));
$('helpCloseBtn').addEventListener('click', () => closeModal($('helpModal')));
document.addEventListener('keydown', e => { // "?" opens the shortcut list
  if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || openModalStack.length) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  e.preventDefault(); showModal('helpModal');
});

$('settingsBtn').addEventListener('click', () => showModal('settingsModal'));
$('settingsCloseBtn').addEventListener('click', () => closeModal($('settingsModal')));

$('statsBtn').addEventListener('click', () => { renderStats(); showModal('statsModal'); });
$('statsCloseBtn').addEventListener('click', () => closeModal($('statsModal')));

$('achievementsBtn').addEventListener('click', () => { renderAchievements(); showModal('achievementsModal'); });
$('achievementsCloseBtn').addEventListener('click', () => closeModal($('achievementsModal')));

$('customStartBtn').addEventListener('click', startCustomGame);
['customRows', 'customCols', 'customMines'].forEach(id =>
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') startCustomGame(); }));

// Backdrop click closes topmost modal
document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(backdrop); });
});

// ============================================================
// PWA — register service worker if available (progressive: app still
// works perfectly with zero offline support in unsupported browsers)
// ============================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  });
}

// ============================================================
// Init
// ============================================================
// A malformed or outdated save used to throw during init and leave a blank page on every load.
function isValidSave(s) {
  if (!s || !Array.isArray(s.cells) || !Number.isInteger(s.rows) || !Number.isInteger(s.cols)) return false;
  const lvl = LEVELS[s.difficulty];
  if (s.difficulty === 'custom') { if (s.rows < 5 || s.cols < 5 || s.rows > 30 || s.cols > 30) return false; }
  else if (!lvl || lvl.rows !== s.rows || lvl.cols !== s.cols) return false;
  return s.cells.length === s.rows * s.cols && s.cells.every(x => Array.isArray(x) && x.length === 4);
}

initTheme();
let restored = false;
const savedGame = loadJSON(LS_KEYS.save, null);
if (isValidSave(savedGame)) {
  try { restoreGameState(savedGame); restored = true; } catch (e) { clearSavedGame(); }
} else if (savedGame) {
  clearSavedGame();
}
if (!restored) {
  const lastDiff = lsGet(LS_KEYS.difficulty);
  if (lastDiff && LEVELS[lastDiff]) {
    difficultySelect.value = lastDiff;
  } else if (lastDiff === 'custom') {
    const cd = loadJSON(LS_KEYS.custom, null);
    if (cd && [cd.rows, cd.cols, cd.mines].every(Number.isInteger) && cd.rows >= 5 && cd.rows <= 30 &&
        cd.cols >= 5 && cd.cols <= 30 && cd.mines >= 1 && cd.mines <= cd.rows * cd.cols - 9) {
      lastCustomDims = cd; difficultySelect.value = 'custom';
    }
  }
  initGame();
}
