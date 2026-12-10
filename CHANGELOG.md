# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]
### Changed
- README developer section updated: freelance software engineer, BS Computer Science graduate, and an upfront note that the project is built with AI coding agents.

### Added
- **Daily challenge** (📅 in the difficulty menu): a seeded 10×10 board per UTC day, the same for every player on every device. The opening area is pre-revealed (the clock starts on your first move), the layout is solvable without guessing, and a replay uses the same board. Daily wins, current/best day streak (in Stats), two achievements (Daily Driver, Creature of Habit), a date banner, a `Daily <date>` share text, and resume-after-reload that keeps the board's own date. Daily wins don't count toward the global fastest win. Generation lives in `solver.js` (`generateSeededBoard`) with determinism, safe-opening, solvability and golden-value unit tests.
- Remembers the last difficulty across visits, including the size of a custom board (an in-progress game still resumes first).
- Help dialog (button or `?` key) listing every mouse, touch and keyboard control.
- Colorblind-friendly number palette (Okabe-Ito based, tuned for dark and light themes) as a Settings toggle; the choice persists.
- Share result button on the win dialog: native share sheet where available, clipboard copy otherwise, with a fallback for locked-down webviews.
- Four more browser tests covering the above (18 in total).
- Automated tests (`npm test`): solver soundness and deduction unit tests, a path-integrity check, and 14 Chromium end-to-end tests covering the bugs fixed in 2.1.0 (verified to fail when those bugs are reintroduced). Dev-only; the game still ships with zero dependencies.
- GitHub Actions workflow (`.github/workflows/ci.yml`) running lint, unit and e2e tests on every push and pull request, with a CI badge in the README.
- `.gitignore` (`node_modules/`) and a `package-lock.json` for reproducible CI installs.

### Changed
- Fonts (Rajdhani, Inter, JetBrains Mono) are now self-hosted in `assets/fonts/` (Latin subset, ~150KB, OFL licenses included) instead of loaded from Google Fonts. The game makes no third-party requests, renders identically offline from the first visit, and the three most important fonts are preloaded. The service worker precaches them and no longer special-cases Google hosts. Cache bumped to `minesweeper-classic-v12`.


## [2.1.0] — 2026-12-10
### Fixed
- Starting a custom board from the Custom dialog silently discarded a game in progress, bypassing the new abandon confirmation. It now asks first (cancelling restores the dropdown).
- Custom board inputs used `parseInt`, so `5.5` and `5abc` were accepted as `5`. Only whole numbers are accepted now.
- The game was only saved on `visibilitychange`, which mobile Safari can skip when a tab is closed; it also saves on `pagehide`.
- The service worker was cache-first, so a forgotten `CACHE_NAME` bump left players on stale files indefinitely. It is now stale-while-revalidate: instant and offline-capable, but refreshed in the background so the next load is current. Offline launch with a query string and an offline fallback to the cached page are covered by a browser test.
- **Pausing reset the timer.** `togglePause()` flipped `paused` before reading `elapsedMs()`, which then returned the stale `pausedElapsed` (0 on the first pause), so every pause/resume wiped the elapsed time — and let players post fake best times. Elapsed time is now captured before the flip, and the HUD shows the frozen time while paused.
- **Win score breakdown never appeared.** `checkWin()` unhid the breakdown and then `showModal()` hid it again. The breakdown is now passed into `showModal()`, and it matches the scoring rules (tile points, cascade bonus, speed bonus, hint penalty, total) instead of showing a tile count.
- **Restart on a custom board rebuilt a 10×10 board** stored under the custom stats key (`resolveDifficultyDims` had no custom dims on restart). The last custom dimensions are now reused. Cancelling the Custom dialog (Esc/backdrop) also reverts the dropdown instead of leaving it on "Custom…".
- **A bad save or blocked storage could leave a blank page.** A malformed/outdated save threw during init on every load, and direct `localStorage` calls threw where storage is blocked (private modes, in-app browsers). Saves are validated (invalid ones are discarded), storage access goes through safe helpers, and stats/achievements are merged with defaults.
- Hints used before the first click pointed at a layout that is re-rolled on that click, and were silently announced to nobody. Hints now require a first move, prefer a provably safe cell from the solver (random safe cell as fallback), announce the cell through the live region, and the Hint button disables at 0.
- Chording had no keyboard path, despite the "every action is keyboard-reachable" claim. Enter/Space on a revealed number now chords. `P` now pauses from anywhere on the page (not only with a cell focused); focus moves to Resume on pause and back to the board on resume.
- Android fired `contextmenu` on long-press in addition to the custom long-press, so holding past ~500ms flagged then unflagged the cell. `contextmenu` is now ignored during/just after touches, and `touchcancel` resets touch state.
- Confetti was cut off mid-air after 90 frames although particles live ~180; the frame cap is now per-effect. `prefers-reduced-motion` is also read live instead of once at load, and a suspended AudioContext is resumed.
- Light theme failed contrast: number colors (the `7` was near-white on white), the accent title, footer links, form errors and the focus ring were ~1.5–3:1. Light-theme tokens now pass AA. Native controls follow the chosen theme via `color-scheme`.
- Pause now hides the board itself (visibility), so scrolling a wide board sideways no longer exposes it and screen readers can't browse it while paused.
- The board used `role="grid"` with cells directly inside it; rows (`role="row"`) are now present. Roving `tabindex` follows focus/click. Incorrect flags are labelled after a loss.
- Modals were cut off on short landscape screens (now scrollable), `touch-action` blocked pinch-zoom on the board, and notched phones lacked safe-area padding. The board width calculation ignored body/wrapper padding and overflowed ~320px screens.
- Custom 5×5-style boards could set the global "Fastest win" and trivially unlock Speed Demon; custom wins no longer update the global fastest time.
- Solver: brute-force fallback stored every valid assignment (unbounded memory) and had no work cap. It now keeps per-cell counters and a node budget; board generation also has a 600ms time budget so the first click can't freeze large boards.
- Pause overlay had no `[hidden]` CSS rule, so it rendered on top of the board at all times regardless of pause state (the `display: flex` declaration always won over the attribute). Added `.pause-overlay[hidden] { display: none; }`.
- Resuming a paused game deleted the save from `localStorage` immediately (via `initGame()`'s unconditional `clearSavedGame()`) without ever re-persisting it, so a resumed-then-abandoned game could vanish permanently instead of staying resumable. `restoreGameState()` now re-persists state right after marking the game paused.
- Cells rebuilt during a resume kept their default "hidden tile" `aria-label` regardless of actual state, since `restoreGameState()` never called `updateCellA11y()` the way `reveal()` and `toggleFlag()` do. Screen readers now report the correct label for every cell after a resume.
- Resuming a paused game announced "New game started" via the shared `liveStatus` region, misleading screen-reader users into thinking their progress was reset. Resume now announces an accurate "Resumed paused..." message; starting an actual new game is unaffected.
- Custom board sizes all shared a single `custom` best-time/stats bucket, so a 6×6 and a 30×30 custom board reported the same best time and win/loss record. Custom games are now keyed by `custom_{rows}x{cols}_{mineCount}`; non-custom difficulties are unchanged.
- Chording a revealed numbered cell had no touch equivalent (only wired to `dblclick`), despite touch being treated as first-class input elsewhere (tap to reveal, long-press to flag). Added a double-tap gesture on revealed, count>0 cells and updated the help text accordingly.

- Service worker never bumped `CACHE_NAME` despite shell changes, so returning players and installed PWAs could stay on stale files. Bumped to `minesweeper-classic-v9`.
- Offline launch failed when the page was opened with a query string (e.g. `?utm_source=cv` from a portfolio link) because the cache lookup was exact-match. Navigations now ignore the query string and fall back to the cached `index.html` when offline.
- PWA icons were not precached, and Google Fonts were never cached, so an offline install lost its icon and fonts. Icons are now precached (tolerantly) and font responses are cached at runtime.
- `manifest.json` locked the app to `portrait-primary`, which squeezed the 30-column Expert board on phones. Orientation is now `any`. Icon `purpose` was also split into separate `any` and `maskable` entries instead of the combined `"any maskable"` value.
- Open Graph image used a relative path, which social crawlers can't resolve, so shared links (including the CV link) had no preview image. Now an absolute URL, with `og:url`, a Twitter card, and a canonical link.
- Footer "More projects" link pointed at one unrelated repository instead of a project list. It now links to the GitHub repositories page.
- Streak chip reused the same icon as the Mines chip. It now has its own icon.
- Meta description claimed "no tracking" while the page loads Google Fonts. Reworded to "no ads, no accounts, no analytics".
- `lint:js` only checked `js/game.js`. It now also checks `js/solver.js`, and a `lint:sw` script covers `sw.js`.
- README inaccuracies: touch chord (double-tap) was missing from Controls and Gameplay, the font count said two instead of three, and `js/solver.js` was missing from the project structure.

### Added
- Game history: the last 10 games (result, board, time, score) are listed under Recent games in the Stats panel.
- Per-difficulty stats: wins/games and best time for every preset and each custom board size.
- Confirmation dialog before Restart or a difficulty change discards a game in progress (Esc/backdrop cancels and restores the dropdown).
- Auto-flag of remaining mines on win, exact final time on the HUD at win/loss, custom dialog pre-filled with the last custom board and submittable with Enter.
- Real gameplay screenshots and a gameplay GIF in the README (mid-game, win, loss, settings, mobile).
- `<noscript>` fallback message, `inputmode="numeric"` on the custom board inputs, and `aria-describedby` linking them to the validation error so screen readers announce it.

### Changed
- Minimum cell size raised from 18px to 24px (WCAG 2.5.8 target size). Hard and Expert boards on phones now scroll sideways instead of shrinking the tiles.
- Long-press flags at the 300ms threshold with a short vibration where supported, instead of waiting for the finger to lift. The touch release no longer toggles the flag a second time.
- Flawless and Cartographer now require a real board: custom boards must be at least 8×8 with 12%+ mines (a 5×5 with 1 mine used to unlock both). Achievements already unlocked are kept.
- Renamed the project from "Minesweeper Ultimate" to **Minesweeper Classic**: page title and header, Open Graph/canonical metadata, web app manifest, README, CONTRIBUTING, package name, service-worker cache name, and source file headers. The expected repository slug and Pages URL are now `minesweeper-classic`.
- Regenerated every asset from the current build: PWA icons (new mine mark, padded for maskable use), all README GIFs (gameplay, speedrun, cascade, win with the score breakdown, loss, achievement toast), the settings and mobile screenshots, a new Stats screenshot, and the 1200×630 social preview.
- Streak chip icon, footer link target, and meta description wording (see Fixed).

## [2.0.0] — 2026-07-02
### Added
- Project restructured from a single `index.html` into `index.html` / `css/styles.css` / `js/game.js`.
- Custom difficulty mode with validated rows/columns/mine count.
- Expert difficulty preset (16×30, 99 mines).
- Pause / resume, including full state persistence across page reloads.
- Statistics panel: games played, win rate, streaks, fastest win, total time played.
- Achievement system with 8 unlockable achievements and toast notifications.
- Confetti animation on win and particle explosion on mine hit (canvas-based, skipped under `prefers-reduced-motion`).
- Speed-bonus scoring model with a visible score breakdown on win.
- Settings panel: dark/light toggle, high-contrast theme, sound on/off (persisted).
- PWA support: web app manifest + offline-capable service worker.
- New "Blueprint" visual identity (tactical schematic theme) replacing the default gray palette.

### Changed
- Hint system now costs points, turning it into a risk/reward decision instead of a free action.
- HUD redesigned with labeled, iconography-driven stat chips.

### Fixed
- Nothing carried over as broken from v1 — this release builds on an already-hardened base (see below).

## [1.x] — prior iterations (single-file version)
### Fixed
- Score counter no longer incremented on the cell that triggered a mine hit.
- Multi-touch race condition from a shared long-press timer (moved to per-cell closures).
- Accessibility violations: removed `user-scalable=no` and blocking `touch-action: none`.
- Mismatched `<title>` and `<h1>` text.
- Recursive flood-fill replaced with an iterative, stack-based version to remove stack-overflow risk on large open areas.

### Added
- Full keyboard navigation, ARIA roles, and live regions.
- Responsive cell sizing and persistent dark mode (defaults to OS preference).
- Best-time tracking per difficulty via `localStorage`.
