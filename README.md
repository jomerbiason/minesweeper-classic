<div align="center">

# 💣 Minesweeper Classic

**A fast, accessible, installable Minesweeper - built with nothing but HTML, CSS, and vanilla JavaScript.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Made with Vanilla JS](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?logo=javascript&logoColor=000)](js/game.js)
[![No dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#technologies-used)
[![PWA Ready](https://img.shields.io/badge/PWA-ready-5A0FC8?logo=pwa&logoColor=white)](#technologies-used)
[![Deploy: GitHub Pages](https://img.shields.io/badge/deploy-GitHub%20Pages-222?logo=github)](https://jomerbiason.github.io/minesweeper-classic/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-blueviolet.svg)](CONTRIBUTING.md)
[![CI](https://github.com/jomerbiason/minesweeper-classic/actions/workflows/ci.yml/badge.svg)](https://github.com/jomerbiason/minesweeper-classic/actions/workflows/ci.yml)

[**▶ Play Online**](https://jomerbiason.github.io/minesweeper-classic/) · [Report a Bug](../../issues) · [Request a Feature](../../issues)

</div>

---

## 🎮 Gameplay Preview

<div align="center">

![Minesweeper Classic gameplay - cascade reveal, flagging, and a confetti win](assets/demo/gameplay.gif)

*Cascade reveal → flag suspected mines → clear the board → win.*

</div>

<table align="center">
<tr>
<td align="center" width="50%"><img src="assets/demo/speedrun.gif" alt="Full playthrough animation from the first click to the win screen with confetti" /><br/><sub><b>Speedrun</b> - first click to win</sub></td>
<td align="center" width="50%"><img src="assets/demo/achievement.gif" alt="Achievement toast notification animating in after a win, then auto-dismissing" /><br/><sub><b>Achievement unlocked</b> - toast notification</sub></td>
</tr>
</table>

<table align="center">
<tr>
<td align="center" width="33%"><img src="assets/demo/cascade.gif" alt="Animated cascade reveal opening a large empty region of the board" /><br/><sub><b>Mid-game</b> - cascade + flags</sub></td>
<td align="center" width="33%"><img src="assets/demo/win.gif" alt="Animated win screen with confetti falling, score breakdown, and achievement toasts" /><br/><sub><b>Win</b> - confetti + achievements</sub></td>
<td align="center" width="33%"><img src="assets/demo/loss.gif" alt="Animated loss screen with mine explosion particles and revealed board" /><br/><sub><b>Loss</b> - mine explosion</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="assets/screenshots/menu.png" alt="Settings panel with dark mode, color theme, and sound toggle" /><br/><sub><b>Settings</b> - theme + sound</sub></td>
<td align="center" width="33%"><img src="assets/screenshots/stats.png" alt="Statistics panel with per-difficulty results and recent games history" height="320" /><br/><sub><b>Stats</b> - history + per-difficulty</sub></td>
<td align="center" width="33%"><img src="assets/screenshots/mobile.png" alt="Responsive mobile layout on a narrow viewport" height="320" /><br/><sub><b>Mobile</b> - responsive layout</sub></td>
</tr>
</table>

## 📖 About

Minesweeper Classic rebuilds the 1990s logic puzzle as a small, self-contained, production-quality web game. There's no framework, no bundler, no backend, and no tracking - just a single static site you can open, fork, or deploy in minutes.

The project doubles as a reference implementation for building an **accessible, keyboard-operable, mobile-friendly game entirely in vanilla JavaScript**: iterative flood-fill instead of recursion, per-cell touch handling instead of shared timers, ARIA live regions instead of silent state changes, and a persistence layer that survives page reloads without a server.

## 🚧 Project Timeline

| Phase | What shipped |
|---|---|
| **v1.x - single file** | Original single-`index.html` build: iterative flood-fill, full keyboard/ARIA support, per-difficulty best times, multi-touch race-condition fix. |
| **v2.0.0 - restructure** | Split into `index.html` / `css/styles.css` / `js/game.js`; added custom difficulty, Expert preset, pause/resume with full state persistence, statistics panel, 8 achievements, confetti/explosion FX, scoring model, settings panel, PWA support, and the Blueprint visual theme. |
| **v2.1.0 - maintenance pass** | Timer-reset-on-pause fix, win breakdown fix, custom restart fix, hardened save/restore, light-theme contrast, keyboard chord, solver time/memory caps. Service worker fixes (cache bump, offline launch from links with query strings, precached icons, offline font caching), absolute Open Graph image URL for link previews, manifest no longer locks the Expert board to portrait, corrected footer link, README accuracy fixes. |
| **v2.1.0 - hardening pass** | Fixed a resume-path data-loss bug (save deleted before being re-persisted), stale ARIA labels and a misleading screen-reader announcement on resume, a stats bucket collision across differently-sized custom boards, and added a touch double-tap chord gesture. Refreshed all README media with real, captured gameplay GIFs (cascade, win, loss, full speedrun, achievement unlock). |

See [CHANGELOG.md](CHANGELOG.md) for the complete, itemized history.

<a id="features"></a>
## ✨ Features

**Core gameplay**
- Classic reveal / flag / chord mechanics with a guaranteed-safe first click
- Five board sizes: Easy, Medium, Hard, Expert, and a fully validated **Custom** board (5–30 rows/columns)
- **Daily challenge**: one seeded 10×10 board per UTC day, identical for everyone, with a pre-revealed opening and a layout the solver can finish without guessing. Tracks daily wins and a day streak, and two achievements. No backend: the date is the seed.
- Iterative flood-fill - no stack-overflow risk on large open areas

**Progression & feedback**
- Scoring system with a cascade bonus and a time-based speed bonus, shown as a full breakdown on win
- 8 unlockable **achievements** with toast notifications
- Persistent **statistics**: games played, win rate, current/best streaks, fastest win, total time played
- Best-time tracking per difficulty, per-difficulty win rates, and a recent-games history in the Stats panel
- Confirmation before a game in progress is discarded by Restart or a difficulty change

**Polish**
- Confetti on win, particle explosion on a mine hit - both skipped automatically under `prefers-reduced-motion`
- Pause / resume, including full board-state persistence across reloads (close the tab mid-game, come back later)
- 3 hints per game (after your first move) - each hint points at a provably safe tile when one exists, and costs points, turning it into a real risk/reward choice
- Dark mode (defaults to OS preference), plus a High Contrast theme and a colorblind-friendly number palette
- Remembers your last difficulty, including custom board sizes
- **Share result** after a win: native share sheet on phones, clipboard copy elsewhere
- In-game **Help** dialog listing every mouse, touch and keyboard control
- Sound effects via the Web Audio API, no audio files shipped, with a persistent mute toggle

**Accessibility**
- Full keyboard control: arrow keys to move, Enter/Space to reveal, F to flag, P to pause
- ARIA grid roles, per-cell accessible names that update live, and an `aria-live` status region for screen readers
- Visible focus states, a skip-to-board link, and WCAG-conscious color contrast in every theme

**Platform**
- Installable **PWA** with an offline-capable service worker
- Responsive from small phones to ultra-wide monitors
- Zero dependencies, zero build step - open `index.html` and it runs

## 🕹️ Gameplay

Minesweeper is a logic puzzle played on a grid of hidden tiles, some of which conceal mines.

- **Objective**: reveal every tile that is *not* a mine.
- **Numbers**: a revealed tile shows how many mines are hiding in its up-to-8 neighboring tiles. Use these numbers to deduce which neighbors are safe.
- **Flagging**: mark a tile you believe is a mine with a flag so you don't click it by accident. Flags also let you **chord** - double-click (or double-tap on touch) a revealed number when you've flagged exactly that many neighbors to reveal the rest at once.
- **Winning**: reveal every non-mine tile. The very first tile you click is always guaranteed safe, along with its immediate neighbors, so you never lose on the opening move.
- **Losing**: reveal a tile hiding a mine and the round ends immediately; the full board is shown, including any flags placed on tiles that turned out *not* to be mines.
- **Difficulty**: bigger boards and a higher mine density make deduction harder and increase the odds you'll eventually face an ambiguous 50/50 guess. See the table below.

| Difficulty | Grid | Mines | Mine density |
|---|---|---|---|
| Easy | 8 × 8 | 10 | 15.6% |
| Medium | 10 × 10 | 15 | 15.0% |
| Hard | 16 × 16 | 40 | 15.6% |
| Expert | 16 × 30 | 99 | 20.6% |
| Custom | 5–30 × 5–30 | you choose | you choose |

<a id="controls"></a>
## ⌨️ Controls

**Desktop**
| Action | Input |
|---|---|
| Reveal tile | Left click |
| Chord via keyboard | Enter / Space on a revealed number |
| Flag / unflag tile | Right click |
| Chord (auto-reveal neighbors) | Double-click a revealed number |
| Move focus | Arrow keys |
| Reveal focused tile | Enter or Space |
| Flag focused tile | F |
| Pause / resume | P (works from anywhere on the page) |
| Close a dialog | Esc |
| Open the help dialog | ? (or the ❔ Help button) |

**Touch**
| Action | Input |
|---|---|
| Reveal tile | Tap |
| Flag / unflag tile | Long-press (~300ms, with a short vibration where supported) |
| Chord (auto-reveal neighbors) | Double-tap a revealed number |

**Accessibility**: every action above is reachable by keyboard alone; screen readers announce each tile's row, column, and state as you move focus, plus win/loss/hint events via a live region.

## 🎓 Tutorials

**Beginner** - Start with Easy. Click anywhere in the middle of the board first; the opening is always safe and usually clears a large area. Read every number as "this many mines are touching me," not "this many mines are near me somewhere" - only the up-to-8 adjacent tiles count.

**Intermediate** - Look for a `1` touching exactly one hidden tile: that hidden tile is a mine - flag it. Look for a `1` that already has one flagged neighbor: every other hidden neighbor of that `1` is safe. Chain this logic outward from the edges of revealed regions, which usually have fewer hidden neighbors and are easier to solve first.

**Advanced strategies**
- **Subset logic**: if a `2` and a `3` share the same set of hidden neighbors plus one extra tile, the extra tile is a mine and the shared tiles can be reasoned about as a group.
- **Flag before you chord**: chording only reveals a number's *unflagged* neighbors, so an incorrect flag will detonate a mine on chord. Double-check counts before chording on Hard or Expert.
- **Corners and edges first**: tiles on the border have fewer neighbors, which usually means fewer unknowns and faster deductions.
- **50/50 guesses**: on Expert especially, you will occasionally face a true coin-flip. When no further deduction is possible, use a hint (at the cost of 15 points) rather than guessing blind if preserving your streak matters more than the point cost.

## 🏆 Scoring

Score is built from three components, all shown in a breakdown dialog when you win (tile points, cascade bonus, speed bonus, hint penalty, total):

1. **Tile points** - each safely revealed tile is worth 10 points.
2. **Cascade bonus** - revealing an open (zero-adjacent-mines) region chains outward and reveals many tiles at once; each tile beyond the first in a single cascade adds a small +2 bonus, rewarding finding open pockets over blind single clicks.
3. **Speed bonus** - on a win, a time-based bonus (up to 500 points) is added based on how far under a size-scaled "par time" you finished. Larger boards get a proportionally larger par time, so the bonus stays fair across difficulties.

**Hints cost 15 points each** (3 available per game) - a deliberate risk/reward lever rather than a free action.

**Achievements, streaks, and best times** are tracked separately from score and persist locally across sessions (see [Statistics](#features) above).

<a id="technologies-used"></a>
## 🛠️ Technologies Used

- **HTML5** - semantic structure, ARIA grid pattern
- **CSS3** - custom properties for theming, CSS Grid for the board, `prefers-reduced-motion` and `prefers-color-scheme` media queries
- **JavaScript (ES2017+)** - no framework, no transpiler, no bundler
- **Web Audio API** - synthesized sound effects, zero shipped audio files
- **Canvas 2D** - confetti and explosion particle effects
- **localStorage** - best times, statistics, achievements, settings, and full mid-game save/resume
- **Service Worker + Web App Manifest** - installable, offline-capable PWA

## 📦 Installation

No build step. Pick any of the following:

```bash
# Clone and open directly
git clone https://github.com/jomerbiason/minesweeper-classic.git
cd minesweeper-classic
open index.html          # macOS
# or just double-click index.html in your file explorer
```

```bash
# Or serve it locally (recommended, since service workers require http/https)
npx serve .
# then visit the printed localhost URL
```

### Deploy your own copy to GitHub Pages
1. Fork or push this repo to your own GitHub account.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`, branch `main`, folder `/ (root)`.
4. Save. Your game will be live at `https://<your-username>.github.io/<repo-name>/` within a minute or two.

## 🗂️ Project Structure

```
minesweeper-classic/
├── index.html              # Page structure only - no inline styles or scripts
├── css/
│   └── styles.css          # Design tokens (CSS custom properties), layout, themes
├── js/
│   ├── solver.js           # Board solvability checker used during board generation
│   └── game.js             # Game engine: state, rendering, persistence, FX
├── manifest.json           # PWA metadata (name, icons, theme color)
├── sw.js                   # Service worker - offline app-shell caching
├── assets/
│   ├── icons/              # PWA / favicon icons (192px, 512px)
│   ├── fonts/              # Self-hosted woff2 fonts + OFL license files
│   ├── demo/               # README gameplay GIFs
│   └── screenshots/        # README screenshots and social preview image
├── tests/                  # Unit (solver), path-integrity and Chromium e2e tests
├── .github/
│   └── workflows/          # CI: lint + unit + e2e on every push and PR
├── README.md
├── LICENSE                 # MIT
├── CONTRIBUTING.md
└── CHANGELOG.md
```

**Why this layout?** Separating HTML/CSS/JS makes each file independently readable and lintable, lets the browser cache `styles.css` and `game.js` separately from the page, and matches what any contributor opening the repo for the first time would expect. `assets/` groups everything binary so the code directories stay text-only and diff-friendly. Root-level `LICENSE`, `CONTRIBUTING.md`, and `CHANGELOG.md` are GitHub-recognized filenames that power the repo's automatic "About" links and community-standards checklist.

## ⚡ Performance

- **Iterative flood-fill** (explicit stack) instead of recursion - no call-stack depth limits on large open regions, regardless of board size.
- **Per-cell event closures** instead of one shared long-press timer - eliminates a multi-touch race condition where flagging one tile could misfire on another.
- **Debounced resize handling** (150ms) - the board only recalculates cell size after the user finishes resizing, not on every intermediate frame.
- **Targeted DOM writes** - only the cells that change state are touched; the rest of the grid is left untouched on every reveal/flag operation.
- **`requestAnimationFrame`-driven canvas effects**, capped at a fixed frame budget, so confetti/explosions never block input or block the timer.
- **No dependencies** - nothing to download, parse, or execute beyond the page's own ~40KB of HTML/CSS/JS and three self-hosted fonts (~150KB, Latin subset).

## ♿ Accessibility

Built to be usable without a mouse and without sight:

- Board uses the ARIA `grid`/`gridcell` pattern; every cell has a live, descriptive `aria-label` ("Row 3, column 5, revealed, 2 adjacent mines") that updates as the game state changes.
- A dedicated `aria-live="polite"` status region announces new games, wins, losses, and hints without stealing focus.
- Full keyboard operability: arrow-key grid navigation, Enter/Space to reveal, F to flag, P to pause, Esc to close dialogs - see [Controls](#controls).
- All custom dialogs (win/lose, settings, stats, achievements, custom board) are proper `role="dialog"` elements with a focus trap and return focus to the triggering element on close.
- `prefers-reduced-motion: reduce` disables the reveal pop animation, confetti, and explosion particles entirely rather than just shortening them.
- A High Contrast theme is available in Settings for users who need stronger color separation than the default theme provides.
- A skip link lets keyboard users jump straight to the board, bypassing repeated header controls.

This project targets **WCAG 2.1 AA** for color contrast, focus visibility, and keyboard operability. If you find a gap, please [open an issue](../../issues) - accessibility regressions are treated as bugs, not polish items.

## 🌐 Browser Support

Latest two versions of Chrome, Firefox, Safari, and Edge, on both desktop and mobile. The game degrades gracefully in older browsers: if the Web Audio API or service workers aren't available, the board still plays perfectly - you simply lose sound effects or offline support, silently and without errors.

## 🧪 Testing

The game itself has zero dependencies and no build step. The test tooling is dev-only (see `package.json`) and never ships.

```bash
npm install
npx playwright install chromium   # first time only
npm test                          # lint + unit + browser tests
```

- `tests/solver.test.js` - solver soundness (it must never call a mine "safe"), forced-move deduction, true 50/50 detection.
- `tests/paths.test.js` - every file referenced by the page, manifest, service worker, CSS and README exists.
- `tests/e2e.test.js` - real Chromium: pause keeps the clock, win breakdown, custom restart, corrupt/blocked storage, abandon confirmation, hints, keyboard, touch long-press, achievements rules, 320px layout, offline launch, no third-party requests.

GitHub Actions runs the same suite on every push and pull request (`.github/workflows/ci.yml`). Each bug fixed in the changelog has a test guarding against its return.

## 🗺️ Roadmap

- [x] Daily challenge mode (seeded board, shared globally for the day)
- [ ] Endless mode with escalating mine density
- [ ] Tile skin picker (beyond the two built-in themes)
- [ ] Local player profiles for shared/family devices
- [x] Game history log (last 10 games with time/score/result)
- [ ] Undo / safe-click power-up as an optional difficulty modifier
- [ ] Cloud save sync (account-optional, likely via a lightweight backend or GitHub Gist storage)
- [ ] Localization (i18n) for UI strings

See [CHANGELOG.md](CHANGELOG.md) for what's already shipped.

## 🤝 Contributing

Contributions are welcome - see [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding standards, and the PR checklist. Please open an issue before starting large changes so we can align on approach first.

## 👨‍💻 Developer

**Jomer Antoniego Biason**
Freelance Software Engineer · BS Computer Science graduate · AI-assisted development

Minesweeper Classic is a case study in building software with AI coding agents (Claude) responsibly. I used it to go beyond a basic clone and explore what a small, dependency-free vanilla JS codebase looks like when it's held to production-quality standards: accessible by default, resilient on mobile, covered by automated tests and CI, and honest about its own limitations, including how it was built.

- GitHub: [@jomerbiason](https://github.com/jomerbiason)

## 📄 License

Released under the [MIT License](LICENSE) - free to use, modify, and distribute, with attribution.

## 🙏 Acknowledgements

- Inspired by the original Microsoft Minesweeper (1990) and the countless open-source clones that followed
- Fonts: [Rajdhani](https://fonts.google.com/specimen/Rajdhani), [Inter](https://fonts.google.com/specimen/Inter), and [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono), self-hosted under the SIL Open Font License (see `assets/fonts/`)
- Thanks to everyone who files issues, tests on a device I don't own, or opens a PR

---

<div align="center">

**Repository topics:** `minesweeper` `javascript` `vanilla-js` `game` `pwa` `accessibility` `html5` `css3` `open-source` `github-pages`

</div>
