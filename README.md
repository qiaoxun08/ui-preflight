# ui-preflight

Check a rendered page in real Chromium before shipping. It flags mobile overflow (ignoring clipped background art), clipped CJK/bilingual labels, sticky headers covering `#anchor` targets, failing WCAG contrast, missing accessible names or focus rings, and animations running under `prefers-reduced-motion: reduce`.

[Sample report](docs/sample-report.md) · [简体中文](README_CN.md) · [MCP setup](#use-as-an-mcp-server) · [Agent Skill](SKILL.md) · [![CI](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

![Annotated UI issues detected by ui-preflight](assets/annotated-broken.png)

In the fixture above, `examples/broken.html` triggers every check while leaving the clipped blue hero glow untouched. `examples/clean.html` keeps the exact same glow and exits `0`.

| Fixture | Errors | Warnings | Exit code |
| --- | ---: | ---: | ---: |
| [examples/broken.html](examples/broken.html) | 6 | 2 | `1` |
| [examples/clean.html](examples/clean.html) | 0 | 0 | `0` |

## Run it locally

```bash
git clone https://github.com/qiaoxun08/ui-preflight.git
cd ui-preflight
npm install
npx playwright install chromium

node bin/ui-preflight.mjs demo --out ./preflight
node bin/ui-preflight.mjs check http://127.0.0.1:4173 --viewports 320,390,768,1440 --out ./preflight --annotate --strict
```

When `--out` is passed, `ui-preflight` writes `report.html` (visual side-by-side report), `report.md`, `report.json`, and annotated PNGs. Duplicate findings across viewports are merged into a single entry with all affected widths.

## Use as an MCP server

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

Exposes `preflight_check` (returns Markdown, JSON, and screenshot paths) and `preflight_list_rules`. See [SKILL.md](SKILL.md) for the fix-and-recheck loop.

[Audit rules](src/audits.mjs) · [Contrast math](src/contrast.mjs) · [Label annotator](src/annotator.mjs) · [MCP server](src/mcp-server.mjs) · [Tests](tests/preflight.test.mjs)

Run `npm test` to verify all checks, gradient/rounding contrast edge cases, and the stdio MCP handshake.

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT](LICENSE)
