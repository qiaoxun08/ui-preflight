#!/usr/bin/env node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runPreflight } from '../src/audits.mjs';
import { startMcpServer } from '../src/mcp-server.mjs';
import { formatHtml, formatMarkdown, formatTerminal } from '../src/reporter.mjs';

const VERSION = '0.1.0';
const USAGE = `ui-preflight v${VERSION}
Real-browser UI preflight CLI & stdio MCP server for AI-built web pages.

Usage:
  ui-preflight check <url-or-file> [--viewports 320,390,768,1440] [--out <dir>] [--annotate] [--json] [--strict]
  ui-preflight demo [--out <dir>] [--json]
  ui-preflight mcp
  ui-preflight --help | --version
`;

function parseArgs(argv) {
  const command = argv[0];
  const positionals = [];
  const flags = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[key] = true;
    } else {
      flags[key] = next;
      i += 1;
    }
  }
  return { command, positionals, flags };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(USAGE);
    return;
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log(VERSION);
    return;
  }

  const { command, positionals, flags } = parseArgs(args);

  if (command === 'mcp') {
    startMcpServer();
    return;
  }

  if (command === 'demo') {
    const example = resolve(import.meta.dirname, '..', 'examples', 'broken.html');
    const outDir = typeof flags.out === 'string' ? resolve(flags.out) : mkdtempSync(join(tmpdir(), 'ui-preflight-demo-'));
    const report = await runPreflight({ url: example, viewports: [390], outDir, annotate: true });
    console.log(flags.json ? JSON.stringify(report, null, 2) : formatTerminal(report));
    if (!report.ok) process.exitCode = 1;
    return;
  }

  if (command === 'check') {
    const target = positionals[0];
    if (!target) throw new Error('check requires a URL or local HTML file path.');
    const viewports = typeof flags.viewports === 'string'
      ? flags.viewports.split(',').map((v) => Number(v.trim())).filter((v) => Number.isFinite(v) && v >= 240)
      : [320, 390, 768, 1440];
    const outDir = typeof flags.out === 'string' ? resolve(flags.out) : null;
    if (outDir) mkdirSync(outDir, { recursive: true });
    const annotate = Boolean(flags.annotate && outDir);
    const report = await runPreflight({ url: target, viewports, outDir, annotate });

    if (outDir) {
      writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
      writeFileSync(join(outDir, 'report.md'), formatMarkdown(report) + '\n', 'utf8');
      writeFileSync(join(outDir, 'report.html'), formatHtml(report), 'utf8');
    }

    if (flags.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatTerminal(report));
    }
    if (!report.ok || (flags.strict && report.summary.warnings > 0)) {
      process.exitCode = 1;
    }
    return;
  }

  throw new Error(`Unknown command: ${command}\n\n${USAGE}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
