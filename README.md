# ui-preflight

[中文说明](README_CN.md) · [Quick Start](#quick-start) · [MCP Setup](#use-as-an-mcp-server-claude-code--codex--cursor--opencode) · [Agent Skill](SKILL.md) · [![CI](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) ![Node 22+](https://img.shields.io/badge/Node-%3E%3D22-339933.svg)

![Annotated UI issues detected by ui-preflight](assets/annotated-broken.png)

```text
FAIL  ui-preflight · examples/broken.html
Viewports: 390 px · 6 errors · 2 warnings · 888 ms

#1 [ERROR] (390px) horizontal-overflow — button
    Element extends 122px past viewport right edge.
    Fix: Set min-width: 0 on flex/grid children, add flex-wrap: wrap on button rows, or clip decorative shapes.
#2 [WARN] (390px) text-truncation — button.clipped-btn
    Control label "立即导出完整报表 Export" is clipped (161x34 inside 94x34).
    Fix: Avoid fixed widths/heights on action labels; prefer padding and min-width so CJK and bilingual text fits.
#3 [ERROR] (390px) anchor-occlusion — #pricing
    Sticky element "header" covers top 60px of anchor #pricing.
    Fix: Add scroll-margin-top: 72px; on #pricing.
#4 [ERROR] (390px) contrast-ratio — p.low-contrast
    Text "Muted subtitle with insufficient" contrast is 2.37:1 (WCAG AA requires 4.5:1).
```

Notice the blue decorative hero glow (`overflow: hidden`) was **NOT** flagged — zero false positives!

**AI generated your frontend in 2 minutes. Did it break mobile overflow, button text, sticky anchors, contrast, or keyboard focus?**

`ui-preflight` is a Playwright-powered **CLI + stdio MCP Server + Agent Skill** that inspects real rendered pages across viewports, skips clipped decorative art to avoid false positives, and outputs **annotated PNG screenshots + machine-readable JSON fix hints** so coding agents can test and fix their own UI.

## Why not Lighthouse, ESLint, or manual DevTools?

| Capability | ESLint / static scan | Lighthouse | Manual DevTools | **ui-preflight** |
| --- | :---: | :---: | :---: | :---: |
| Real rendered layout at `320/390/768/1440px` | No | Single viewport | Slow / manual | **Multi-viewport pass** |
| Ignores clipped decorative shapes | No | Partial | Manual | **Ancestor overflow check** |
| CJK / bilingual button truncation | No | No | Manual | **Real `scrollWidth` vs `clientWidth`** |
| Sticky-header `#anchor` occlusion | No | No | Manual | **Scrolls & measures overlap px** |
| Annotated PNG + JSON fix hints via MCP | No | Heavy HTML report | No | **Built-in stdio MCP + `SKILL.md`** |

## What it catches

| Rule | Severity | Why AI UIs fail here |
| --- | --- | --- |
| `horizontal-overflow` | error | Unwrapped bilingual button rows pushing past `320px`/`390px` (while ignoring intentionally clipped hero art). |
| `text-truncation` | warn | Fixed-width buttons slicing off CJK or translated labels. |
| `anchor-occlusion` | error | Sticky navbars hiding `#pricing` / `#docs` headings when jumping to anchors. |
| `contrast-ratio` | error | Muted gray text failing WCAG 2.1 AA (`4.5:1` normal / `3.0:1` large) against effective composited backgrounds. |
| `keyboard-focus` | error | Icon-only buttons missing `aria-label` or `outline: none` with no `:focus-visible` replacement. |
| `reduced-motion` | warn | Looping animations still running under `prefers-reduced-motion: reduce`. |

## Quick Start

```bash
git clone https://github.com/qiaoxun08/ui-preflight.git
cd ui-preflight
npm install
npx playwright install chromium

# Run the built-in broken sample and generate annotated screenshots
node bin/ui-preflight.mjs demo --out ./out

# Check any local HTML file or dev server URL
node bin/ui-preflight.mjs check http://127.0.0.1:4173 --viewports 320,390,768,1440 --out ./preflight --annotate --strict
```

Exit codes: `0` pass · `1` findings failed gate · `2` invalid usage/target.

## Use as an MCP Server (Claude Code / Codex / Cursor / OpenCode)

```json
{
  "mcpServers": {
    "ui-preflight": {
      "command": "npx",
      "args": ["-y", "github:qiaoxun08/ui-preflight", "mcp"]
    }
  }
}
```

Tools exposed:
- `preflight_check` — inspects URL or local HTML file across viewports and returns Markdown + JSON + screenshot paths.
- `preflight_list_rules` — lists all checks and recommended CSS/HTML fixes.

See [SKILL.md](SKILL.md) for the agent fix-verify loop.

## Verify the fixture pair

```bash
npm test
```

- `examples/broken.html` triggers all 6 rule families and never false-positives on `.decorative-glow`.
- `examples/clean.html` keeps the exact same clipped decorative art and passes with **0 errors and 0 warnings**.

## License

MIT © 2026 qiaoxun08
