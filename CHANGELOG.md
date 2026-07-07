# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]
### Fixed
- Pause overlay had no `[hidden]` CSS rule, so it rendered on top of the board at all times regardless of pause state (the `display: flex` declaration always won over the attribute). Added `.pause-overlay[hidden] { display: none; }`.
- Resuming a paused game deleted the save from `localStorage` immediately (via `initGame()`'s unconditional `clearSavedGame()`) without ever re-persisting it, so a resumed-then-abandoned game could vanish permanently instead of staying resumable. `restoreGameState()` now re-persists state right after marking the game paused.
- Cells rebuilt during a resume kept their default "hidden tile" `aria-label` regardless of actual state, since `restoreGameState()` never called `updateCellA11y()` the way `reveal()` and `toggleFlag()` do. Screen readers now report the correct label for every cell after a resume.
- Resuming a paused game announced "New game started" via the shared `liveStatus` region, misleading screen-reader users into thinking their progress was reset. Resume now announces an accurate "Resumed paused..." message; starting an actual new game is unaffected.
- Custom board sizes all shared a single `custom` best-time/stats bucket, so a 6×6 and a 30×30 custom board reported the same best time and win/loss record. Custom games are now keyed by `custom_{rows}x{cols}_{mineCount}`; non-custom difficulties are unchanged.
- Chording a revealed numbered cell had no touch equivalent (only wired to `dblclick`), despite touch being treated as first-class input elsewhere (tap to reveal, long-press to flag). Added a double-tap gesture on revealed, count>0 cells and updated the help text accordingly.

### Added
- Real gameplay screenshots and a gameplay GIF in the README (mid-game, win, loss, settings, mobile).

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
