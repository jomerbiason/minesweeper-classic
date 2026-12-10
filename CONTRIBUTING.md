# Contributing to Minesweeper Classic

Thanks for considering a contribution! This project intentionally has **zero build step and zero dependencies** — that's a feature, not an oversight. Please keep that in mind when proposing changes.

## Ground rules

- **No frameworks, no bundlers, no npm dependencies for the runtime app.** The game must keep working by opening `index.html` in a browser with no build step. `package.json` exists only for optional dev tooling (linting, local server, tests), never for shipped code.
- **Accessibility is not optional.** Any new interactive element needs a keyboard path, an accessible name, and to respect `prefers-reduced-motion`.
- **Match the existing code style.** Vanilla ES2017+, `camelCase`, 2-space indentation, small focused functions, comments that explain *why* rather than *what*.

## Getting started

```bash
git clone https://github.com/jomerbiason/minesweeper-classic.git
cd minesweeper-classic
# Any static server works — for example:
npx serve .
# or simply open index.html directly in a browser
```

## Workflow

1. Fork the repo and create a branch: `git checkout -b feature/short-description`.
2. Make your change. Keep commits small and focused.
3. Test manually across:
   - Keyboard-only navigation (Tab, arrows, Enter/Space, F, P, Esc)
   - A screen reader if possible (VoiceOver/NVDA)
   - Mobile touch (tap to reveal, long-press to flag)
   - Both dark and light themes, and the high-contrast theme
   - `prefers-reduced-motion: reduce` (browser dev tools can emulate this)
4. Run `npm install` (then `npx playwright install chromium` the first time) and `npm test`. When you fix a bug, add a test that fails without the fix.
5. Update `CHANGELOG.md` under `[Unreleased]`.
6. If your change touches `index.html`, `css/styles.css`, or any `js/*.js` file (the PWA app shell), bump `CACHE_NAME` in `sw.js`. The service worker refreshes files in the background (stale-while-revalidate), so a missed bump only delays an update by one reload, but bumping still clears old caches immediately.
7. Open a pull request describing **what** changed and **why**, with before/after screenshots or a short clip for anything visual.

## Reporting bugs

Open an issue with:
- Steps to reproduce
- Expected vs. actual behavior
- Browser/OS and whether you were on desktop or mobile
- Screenshot or screen recording if it's visual

## Suggesting features

Check the [Roadmap](README.md#roadmap) first — it may already be planned. Otherwise, open an issue describing the problem the feature solves, not just the feature itself.

## Code of conduct

Be respectful, assume good intent, and keep feedback constructive. Harassment or discrimination of any kind isn't tolerated.
