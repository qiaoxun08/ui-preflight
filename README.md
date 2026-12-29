[![ui-preflight — Real-browser UI QA CLI and stdio MCP server](assets/cover.png)](https://demo.xunqiao.xyz/ui-preflight/?lang=en)

[Interactive inspector](https://demo.xunqiao.xyz/ui-preflight/?lang=en) ([GitHub Pages overseas backup](https://qiaoxun08.github.io/ui-preflight/)) · [Run it locally](#run-it-locally) · [MCP setup](#use-as-an-mcp-server) · [Sample report](docs/sample-report.md) · [Agent Skill](SKILL.md) · [All projects](https://xunqiao.xyz/projects) · [简体中文](README_CN.md)

Check a rendered page in real Chromium before shipping. It flags mobile overflow (ignoring clipped background art), clipped CJK/bilingual labels, sticky headers covering `#anchor` targets, failing WCAG contrast, missing accessible names or focus rings, and animations running under `prefers-reduced-motion: reduce`.

| Before · [examples/broken.html](examples/broken.html) (`6` errors, `2` warnings, exit `1`) | After · [examples/clean.html](examples/clean.html) (`0` errors, `0` warnings, exit `0`) |
| :---: | :---: |
| <img src="assets/annotated-broken.png" width="320" alt="Annotated broken fixture showing six UI defects detected at 390px"> | <img src="assets/clean-preview.png" width="320" alt="Clean fixture keeping the same clipped blue hero glow with zero issues"> |

*Both fixtures keep the exact same clipped blue hero glow. `ui-preflight` skips it instead of filing false-positive overflow bugs.*

## Run it locally

Requires **Node.js 22+** and Chromium via Playwright.

```bash
git clone https://github.com/qiaoxun08/ui-preflight.git
cd ui-preflight
npm install
npx playwright install chromium

# Reproduce the annotated failure above
node bin/ui-preflight.mjs demo --out ./preflight

# Check your own page across four viewports and emit report.html, report.md, report.json, and PNGs
node bin/ui-preflight.mjs check http://127.0.0.1:4173 \
  --viewports 320,390,768,1440 \
  --out ./preflight \
  --annotate \
  --strict
```

1. Open `./preflight/report.html` offline to inspect the annotated screenshot beside the full findings table.
2. Run `node bin/ui-preflight.mjs check examples/clean.html --viewports 390` to confirm exit code `0`.
3. Duplicate findings across viewports are automatically merged into a single row listing all affected widths.

## Use as an MCP server

```json
{
  "mcpServers": {
    "ui-preflight": {
      "command": "npx",
      "args": ["-y", "ui-preflight", "mcp"]
    }
  }
}
```

Exposes `preflight_check` (returns Markdown, JSON, and screenshot paths) and `preflight_list_rules`.

Example prompt:

> Run `preflight_check` on `dist/index.html` at `320,390,768,1440`. Fix each error without removing decorative clipped backgrounds, then re-run until `ok` is `true`.

See [SKILL.md](SKILL.md) for the complete fix-and-recheck loop.

<details>
<summary>Preview the offline HTML report</summary>

<p align="center">
  <img src="assets/report-preview.png" width="760" alt="Offline report.html rendered by ui-preflight showing annotated screenshot and 8-row findings table">
</p>

See the full Markdown version in [docs/sample-report.md](docs/sample-report.md). Local `file://` URLs are converted to relative paths before writing reports.

</details>

<details>
<summary>Rules, CLI flags, and exit codes</summary>

| Rule ID | Default level | What it checks |
| --- | :---: | --- |
| `horizontal-overflow` | `error` | Elements extending past viewport edges while skipping clipped ancestors |
| `text-truncation` | `warn` | Clipped button/link/tab labels (`scrollWidth > clientWidth` or `scrollHeight > clientHeight`) |
| `anchor-occlusion` | `error` | Sticky/fixed headers covering `#anchor` targets after scrolling |
| `contrast-ratio` | `error` | WCAG AA text contrast across solid and gradient backgrounds with floor-rounded ratios |
| `keyboard-focus` | `error` | Interactive controls missing accessible names or visible focus rings when tabbing |
| `reduced-motion` | `warn` | CSS animations still running longer than `100ms` under `prefers-reduced-motion: reduce` |

Flags for `check`: `--viewports <csv>`, `--out <dir>`, `--annotate` (requires `--out`), `--json`, `--strict` (fails on warnings too).

| Exit code | Meaning |
| ---: | --- |
| `0` | Zero errors (and zero warnings when `--strict` is set) |
| `1` | One or more errors found (or warnings under `--strict`) |
| `2` | Invalid arguments, missing target, or runtime error |

</details>

## Code map

| Capability | Implementation | Tests / Examples |
| --- | --- | --- |
| Browser checks & viewport dedupe | [src/audits.mjs](src/audits.mjs) | [tests/preflight.test.mjs](tests/preflight.test.mjs) |
| Contrast & gradient color math | [src/contrast.mjs](src/contrast.mjs) | [examples/broken.html](examples/broken.html) |
| Collision-free pill annotator | [src/annotator.mjs](src/annotator.mjs) | [examples/clean.html](examples/clean.html) |
| HTML / Markdown / CLI reporters | [src/reporter.mjs](src/reporter.mjs) | [docs/sample-report.md](docs/sample-report.md) |
| Zero-dependency stdio MCP server | [src/mcp-server.mjs](src/mcp-server.mjs) | [tests/preflight.test.mjs](tests/preflight.test.mjs) |

All checks run locally in Chromium with no external network uploads. It does not replace screen-reader testing or manual visual QA on physical devices.

Run `npm test` to verify all six checks, gradient/rounding edge cases, and the stdio MCP handshake.

[Architecture](ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT](LICENSE)

[![CI](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/ui-preflight.svg)](https://www.npmjs.com/package/ui-preflight) [![MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
