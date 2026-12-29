# ui-preflight

在真实 Chromium 里检查页面再上线：横向溢出（跳过正常裁切的装饰背景）、中文/双语按钮截断、吸顶导航挡住 `#anchor`、WCAG 对比度、缺失无障碍名或焦点环，以及忽略减弱动态效果的动画。

[示例报告](docs/sample-report.md) · [English](README.md) · [MCP 接入](#作为-mcp-server-接入) · [Agent Skill](SKILL.md) · [![CI](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

![ui-preflight 标注的问题截图](assets/annotated-broken.png)

[examples/broken.html](examples/broken.html) 会触发全部 6 类检查，但不误报蓝色裁切装饰。[examples/clean.html](examples/clean.html) 保留同一段背景装饰，退出码为 `0`。

| 样例页面 | Errors | Warnings | 退出码 |
| --- | ---: | ---: | ---: |
| [examples/broken.html](examples/broken.html) | 6 | 2 | `1` |
| [examples/clean.html](examples/clean.html) | 0 | 0 | `0` |

## 本地运行

```bash
git clone https://github.com/qiaoxun08/ui-preflight.git
cd ui-preflight
npm install
npx playwright install chromium

node bin/ui-preflight.mjs demo --out ./preflight
node bin/ui-preflight.mjs check http://127.0.0.1:4173 --viewports 320,390,768,1440 --out ./preflight --annotate --strict
```

传入 `--out` 会同时生成 `report.html`（可离线打开的可视化报告）、`report.md`、`report.json` 与标红 PNG；跨视口完全相同的发现会自动合并，避免重复刷屏。

## 作为 MCP Server 接入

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

提供 `preflight_check` 和 `preflight_list_rules` 两个工具，配合 [SKILL.md](SKILL.md) 让 Agent 自己查、自己改、自己复测。

[检查实现](src/audits.mjs) · [对比度计算](src/contrast.mjs) · [避碰标注器](src/annotator.mjs) · [MCP 服务](src/mcp-server.mjs) · [测试](tests/preflight.test.mjs)

[更新记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [MIT](LICENSE)
