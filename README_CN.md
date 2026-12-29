# ui-preflight

[English](README.md) · [快速上手](#快速上手) · [MCP 接入](#作为-mcp-server-接入-agent) · [Agent Skill](SKILL.md) · [![CI](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml/badge.svg)](https://github.com/qiaoxun08/ui-preflight/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) ![Node 22+](https://img.shields.io/badge/Node-%3E%3D22-339933.svg)

![ui-preflight 标注的问题截图](assets/annotated-broken.png)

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
```

图中蓝色背景装饰（在 `overflow: hidden` 容器内）**未被误报**！

**AI 两分钟生成的前端页面，手机端按钮是不是溢出了？中文字是不是被截断了？锚点是不是被吸顶导航挡住了？**

`ui-preflight` 是一个基于 Playwright 的 **CLI + Stdio MCP Server + Agent Skill**：在真实浏览器里巡检多端宽度，自动跳过被 `overflow: hidden` 正常裁切的装饰元素，并输出 **标红问题截图 + 结构化 JSON 修复建议**，让 Coding Agent 自己跑、自己修、自己验到全绿。

## 为什么不直接用 Lighthouse / ESLint / 手点 DevTools？

| 能力 | ESLint 静态扫描 | Lighthouse | 手动 DevTools | **ui-preflight** |
| --- | :---: | :---: | :---: | :---: |
| `320/390/768/1440px` 多端真实渲染 | 无 | 单视口 | 慢 / 易漏 | **一次命令全扫** |
| 忽略正常裁切的装饰背景 | 无 | 部分 | 手动判断 | **祖先 `overflow` 校验** |
| 中文 / 双语按钮文字截断 | 无 | 无 | 手动 | **实测 `scrollWidth` vs `clientWidth`** |
| 吸顶导航遮挡 `#anchor` | 无 | 无 | 手动 | **实测滚动重叠像素** |
| MCP 返回标红截图 + JSON 修复建议 | 无 | 重量 HTML 报告 | 无 | **内置 Stdio MCP + `SKILL.md`** |

## 快速上手

```bash
git clone https://github.com/qiaoxun08/ui-preflight.git
cd ui-preflight
npm install
npx playwright install chromium

# 跑内置问题样例并导出标注截图
node bin/ui-preflight.mjs demo --out ./out

# 检查本地 HTML 或开发服务器
node bin/ui-preflight.mjs check http://127.0.0.1:4173 --viewports 320,390,768,1440 --out ./preflight --annotate --strict
```

## 作为 MCP Server 接入 Agent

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

完整闭环指引见 [SKILL.md](SKILL.md)。

## 测试

```bash
npm test
```

## 许可

MIT © 2026 qiaoxun08
