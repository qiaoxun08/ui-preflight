# Changelog

## 0.1.1 - 2026-12-30

- Always created the `--out` directory even when `--annotate` is not set.
- Rejected empty or invalid viewport lists and added per-viewport navigation and audit timeouts.
- Removed hard finding caps and switched to stable DOM path selectors so repeated defects are reported completely.
- Expanded CSS color parsing (`rgb(%)`, `hsl()`, `color()`, named colors) and selected the worst-contrast gradient stop relative to foreground text.
- Improved accessible-name checks (validating `aria-labelledby` targets, SVG `<title>`, input values, `role="button"`/`tab`), full focus traversal, and `prefers-reduced-motion` detection for transitions and running Web Animations.
- Escaped Markdown report table cells (`|`, backticks, backslashes, newlines).

## 0.1.0 - 2026-12-29

- Initial release with Playwright CLI, zero-dependency stdio MCP server, and `SKILL.md`.
- Implemented 6 real-browser checks: horizontal overflow (clip-aware), text truncation, anchor occlusion, WCAG 2.1 AA contrast, keyboard focus/accessible names, and reduced motion.
- Added annotated PNG screenshot overlays, JSON/Markdown reports, and clean/broken fixture pages.
