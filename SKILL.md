---
name: ui-preflight
description: >-
  Run real-browser Playwright UI checks on a URL or local HTML file via CLI or
  stdio MCP server. Use after generating or editing frontend pages to catch
  mobile overflow, truncated CJK/bilingual labels, sticky-header anchor occlusion,
  contrast failures, missing focus indicators, and reduced-motion issues.
---

# ui-preflight

Never declare a frontend page "done" based on static code reading alone. Run a
real browser pass and fix every reported issue before shipping.

## CLI usage

```bash
npx github:qiaoxun08/ui-preflight check http://localhost:3000 --viewports 320,390,768,1440 --out ./preflight --annotate
```

## MCP server configuration

Add to your coding agent's MCP config:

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

## Loop

1. Call `preflight_check` with your dev URL or built HTML file and `annotate: true`.
2. Inspect the structured `findings` list (and annotated PNGs if present).
3. Fix the root CSS/HTML issue using each finding's `fixHint` (do not just hide overflow on `body`).
4. Re-run until `summary.errors === 0` and `summary.warnings === 0`.
