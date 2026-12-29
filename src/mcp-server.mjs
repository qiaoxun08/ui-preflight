import { createInterface } from 'node:readline';
import { runPreflight } from './audits.mjs';
import { formatMarkdown } from './reporter.mjs';
import { RULE_CATALOG } from './rules.mjs';

const TOOLS = [
  {
    name: 'preflight_check',
    description: 'Run real-browser Playwright UI checks across multiple viewports and return actionable findings + optional annotated screenshots.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'HTTP(S) URL or local HTML file path to inspect.' },
        viewports: {
          type: 'array',
          items: { type: 'number' },
          description: 'Viewport widths in pixels (default: [320, 390, 768, 1440]).',
        },
        outDir: { type: 'string', description: 'Directory for annotated PNG screenshots.' },
        annotate: { type: 'boolean', description: 'Capture annotated PNG screenshots when findings exist.' },
        strict: { type: 'boolean', description: 'Treat warnings as failures.' },
      },
      required: ['url'],
    },
  },
  {
    name: 'preflight_list_rules',
    description: 'List all ui-preflight checks, severities, and CSS/HTML fix hints.',
    inputSchema: { type: 'object', properties: {} },
  },
];

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

async function handleRequest(msg) {
  const { id, method, params } = msg;
  if (method === 'notifications/initialized') return;

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: { name: 'ui-preflight', version: '0.1.0' },
        capabilities: { tools: {} },
      },
    });
    return;
  }

  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments ?? {};
    try {
      if (toolName === 'preflight_list_rules') {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(RULE_CATALOG, null, 2) }],
            structuredContent: { rules: RULE_CATALOG },
            isError: false,
          },
        });
        return;
      }

      if (toolName === 'preflight_check') {
        const report = await runPreflight({
          url: args.url,
          viewports: Array.isArray(args.viewports) && args.viewports.length ? args.viewports : [320, 390, 768, 1440],
          outDir: args.outDir ?? null,
          annotate: Boolean(args.annotate && args.outDir),
        });
        const failed = Boolean(!report.ok || (args.strict && report.summary.warnings > 0));
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: `${formatMarkdown(report)}\n\n\`\`\`json\n${JSON.stringify(report, null, 2)}\n\`\`\`` }],
            structuredContent: report,
            isError: failed,
          },
        });
        return;
      }

      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Unknown tool: ${toolName}` }],
          isError: true,
        },
      });
    } catch (error) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
          isError: true,
        },
      });
    }
    return;
  }

  if (id !== undefined) {
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  }
}

export function startMcpServer() {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let chain = Promise.resolve();
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    chain = chain.then(() => handleRequest(parsed));
  });
}
