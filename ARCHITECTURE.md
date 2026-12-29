# Architecture

```mermaid
flowchart LR
  Target["URL or local HTML"] --> Audits["src/audits.mjs (Chromium)"]
  Contrast["src/contrast.mjs"] --> Audits
  Audits --> Dedupe["deduplicateFindings()"]
  Audits --> Annotator["src/annotator.mjs"]
  Dedupe --> Reporter["src/reporter.mjs"]
  Annotator --> PNG["preflight-W.png"]
  Reporter --> Outputs["report.html · report.md · report.json"]
  Audits --> MCP["src/mcp-server.mjs (stdio)"]
```

## Browser audit engine

`src/audits.mjs` opens the target page in real Chromium across the configured viewports (`320,390,768,1440` by default). It runs six checks: clip-aware `horizontal-overflow`, CJK/bilingual `text-truncation`, sticky `anchor-occlusion`, WCAG AA `contrast-ratio`, accessible-name and tab-ring `keyboard-focus`, and `reduced-motion` under `prefers-reduced-motion: reduce`. Identical findings across viewports are merged by `deduplicateFindings()` so reports stay concise.

## Contrast and gradient math

`src/contrast.mjs` parses CSS colors, extracts representative colors from CSS gradients, alpha-composites translucent layers over effective backgrounds, and applies floor rounding in `formatRatio()` so a ratio just below `4.5:1` is never printed as passing.

## Annotator and reporters

`src/annotator.mjs` draws boxes and collision-avoided pill labels directly onto the inspected viewport screenshot before exporting PNGs. `src/reporter.mjs` emits terminal text, Markdown, JSON, and a self-contained offline `report.html`. `displayTarget()` converts local `file://` URLs to relative paths so shared reports do not leak home-directory prefixes.

## Stdio MCP server

`src/mcp-server.mjs` implements a zero-dependency JSON-RPC 2.0 stdio MCP server exposing `preflight_check` and `preflight_list_rules`.

## Quality boundary

All checks run locally in Chromium without sending page contents to remote services. `ui-preflight` validates DOM geometry, computed contrast, focus indicators, and reduced-motion styles; it does not replace screen-reader testing or manual visual sign-off on real devices.
