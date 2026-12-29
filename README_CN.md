[![ui-preflight — 在真实 Chromium 里抓出页面问题的 CLI 与 stdio MCP 服务](assets/cover.png)](https://demo.xunqiao.xyz/ui-preflight/?lang=zh)

[在线交互演示](https://demo.xunqiao.xyz/ui-preflight/?lang=zh)（[GitHub Pages 海外备用](https://qiaoxun08.github.io/ui-preflight/)） · [本地运行](#本地运行) · [MCP 接入](#作为-mcp-server-接入) · [示例报告](docs/sample-report.md) · [Agent Skill](SKILL.md) · [更多项目](https://xunqiao.xyz/projects) · [English](README.md)

在真实 Chromium 里检查页面再上线：横向溢出（跳过正常裁切的装饰背景）、中文/双语按钮截断、吸顶导航挡住 `#anchor`、WCAG 对比度、缺失无障碍名或焦点环，以及忽略减弱动态效果的动画。

| 修复前 · [examples/broken.html](examples/broken.html)（`6` errors，`2` warnings，退出码 `1`） | 修复后 · [examples/clean.html](examples/clean.html)（`0` errors，`0` warnings，退出码 `0`） |
| :---: | :---: |
| <img src="assets/annotated-broken.png" width="320" alt="390px 下标注出 6 类问题的 broken.html 截图"> | <img src="assets/clean-preview.png" width="320" alt="保留同一段蓝色背景装饰、检查零报错的 clean.html 截图"> |

*两份样例都保留了同一段被裁切的蓝色背景光晕，`ui-preflight` 会主动跳过它，不制造误报。*

## 本地运行

需要 **Node.js 22+** 和 Playwright Chromium。

```bash
git clone https://github.com/qiaoxun08/ui-preflight.git
cd ui-preflight
npm install
npx playwright install chromium

# 复现上方带标注的问题截图
node bin/ui-preflight.mjs demo --out ./preflight

# 扫描自己的页面，同时输出 report.html、report.md、report.json 和标红 PNG
node bin/ui-preflight.mjs check http://127.0.0.1:4173 \
  --viewports 320,390,768,1440 \
  --out ./preflight \
  --annotate \
  --strict
```

1. 离线打开 `./preflight/report.html`，对照标红截图逐条查看问题。
2. 运行 `node bin/ui-preflight.mjs check examples/clean.html --viewports 390`，确认退出码为 `0`。
3. 多个视口下完全相同的发现会自动合并为一行，避免重复刷屏。

## 作为 MCP Server 接入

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

提供 `preflight_check`（返回 Markdown、JSON 和截图路径）和 `preflight_list_rules` 两个工具。

示例提示词：

> 用 `preflight_check` 检查 `dist/index.html` 的 `320,390,768,1440` 视口。在不删掉正常裁切装饰背景的前提下修掉所有 error，然后复测直到 `ok` 为 `true`。

完整的查-改-复测流程见 [SKILL.md](SKILL.md)。

<details>
<summary>展开查看离线 HTML 报告预览</summary>

<p align="center">
  <img src="assets/report-preview.png" width="760" alt="ui-preflight 生成的离线 HTML 报告，包含标红截图和 8 条发现列表">
</p>

Markdown 样例见 [docs/sample-report.md](docs/sample-report.md)。输出报告时会自动将本地 `file://` 路径转为相对路径，避免泄露主目录。

</details>

<details>
<summary>检查规则、CLI 参数与退出码</summary>

| 规则 ID | 默认级别 | 检查内容 |
| --- | :---: | --- |
| `horizontal-overflow` | `error` | 检测超出视口的元素，跳过被祖先正常裁切的装饰 |
| `text-truncation` | `warn` | 检测被裁切的按钮、链接或标签文字（含中文/双语） |
| `anchor-occlusion` | `error` | 检测滚动到 `#anchor` 后是否被吸顶/固定头部遮挡 |
| `contrast-ratio` | `error` | 计算纯色与渐变背景下的 WCAG AA 对比度（向下取整防误放行） |
| `keyboard-focus` | `error` | 检测缺失无障碍名，以及 Tab 聚焦时没有可见轮廓的控件 |
| `reduced-motion` | `warn` | 在 `prefers-reduced-motion: reduce` 下仍运行超过 `100ms` 的 CSS 动画 |

`check` 参数：`--viewports <csv>`、`--out <dir>`、`--annotate`（需配合 `--out`）、`--json`、`--strict`（连同 warning 一起判失败）。

| 退出码 | 含义 |
| ---: | --- |
| `0` | 无 error（启用 `--strict` 时无 warning） |
| `1` | 发现 error（或 `--strict` 下发现 warning） |
| `2` | 参数错误、目标缺失或运行异常 |

</details>

## 代码导览

| 能力 | 实现 | 测试与样例 |
| --- | --- | --- |
| 浏览器检查与跨视口去重 | [src/audits.mjs](src/audits.mjs) | [tests/preflight.test.mjs](tests/preflight.test.mjs) |
| 对比度与渐变背景计算 | [src/contrast.mjs](src/contrast.mjs) | [examples/broken.html](examples/broken.html) |
| 避碰标签标注器 | [src/annotator.mjs](src/annotator.mjs) | [examples/clean.html](examples/clean.html) |
| HTML / Markdown / 终端报告 | [src/reporter.mjs](src/reporter.mjs) | [docs/sample-report.md](docs/sample-report.md) |
| 零依赖 stdio MCP 服务 | [src/mcp-server.mjs](src/mcp-server.mjs) | [tests/preflight.test.mjs](tests/preflight.test.mjs) |

所有检查均在本地 Chromium 执行，不上传页面内容。本工具不能替代读屏器测试和真机人工验收。

运行 `npm test` 验证全部六类规则、渐变/取整边界以及 stdio MCP 握手。

[架构](ARCHITECTURE.md) · [贡献指南](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [更新记录](CHANGELOG.md) · [MIT](LICENSE)

[![CI](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/ui-preflight.svg)](https://www.npmjs.com/package/ui-preflight) [![MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
