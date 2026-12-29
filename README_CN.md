# ui-preflight

[English](README.md)

![ui-preflight 标注的问题截图](assets/annotated-broken.png)

**AI 两分钟生成的前端页面，手机端按钮是不是溢出了？中文字是不是被截断了？锚点是不是被吸顶导航挡住了？**

`ui-preflight` 是一个基于 Playwright 的 **CLI + Stdio MCP Server + Agent Skill**：在真实浏览器里巡检多端宽度，自动跳过被 `overflow: hidden` 正常裁切的装饰元素（避免误报），并输出 **标红问题截图 + 结构化 JSON 修复建议**，让 Coding Agent 自己跑、自己修、自己验到全绿。

## 内置 6 类真实浏览器检查

- `horizontal-overflow`：横向溢出（忽略父级正常裁切的装饰背景）。
- `text-truncation`：按钮/标签文字被截断（专抓中文/双语长文案）。
- `anchor-occlusion`：吸顶导航挡住 `#anchor` 标题。
- `contrast-ratio`：按真实叠加背景计算 WCAG 2.1 AA 对比度。
- `keyboard-focus`：缺少 `aria-label` 的图标按钮，以及移除 `outline` 且无 `:focus-visible` 替代的控件。
- `reduced-motion`：开启减弱动态效果后仍在运行的长动画。

## 快速上手

```bash
npm install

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
      "command": "node",
      "args": ["/path/to/ui-preflight/bin/ui-preflight.mjs", "mcp"]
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
