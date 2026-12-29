# ui-preflight

[中文说明](README_CN.md)

![Annotated UI issues detected by ui-preflight](assets/annotated-broken.png)

**AI generated your frontend in 2 minutes. Did it break mobile overflow, button text, sticky anchors, contrast, or keyboard focus?**

`ui-preflight` is a Playwright-powered **CLI + stdio MCP Server + Agent Skill** that inspects real rendered pages across viewports, skips clipped decorative art to avoid false positives, and outputs **annotated PNG screenshots + machine-readable JSON fix hints** so coding agents can test and fix their own UI.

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
npm install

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
      "command": "node",
      "args": ["/path/to/ui-preflight/bin/ui-preflight.mjs", "mcp"]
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
