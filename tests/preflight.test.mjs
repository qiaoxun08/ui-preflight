import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { deduplicateFindings, runPreflight } from '../src/audits.mjs';
import { contrastRatio, extractGradientColor, formatRatio, meetsWcagAA, parseCssColor } from '../src/contrast.mjs';

const BIN = resolve(import.meta.dirname, '..', 'bin', 'ui-preflight.mjs');
const BROKEN = resolve(import.meta.dirname, '..', 'examples', 'broken.html');
const CLEAN = resolve(import.meta.dirname, '..', 'examples', 'clean.html');

test('WCAG contrast math handles hex, rgb, rgba compositing, gradients, floor rounding, and dedup', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 0.01);
  assert.equal(meetsWcagAA(contrastRatio('#767676', '#ffffff')).pass, true);
  assert.equal(meetsWcagAA(contrastRatio('#a0a5aa', '#ffffff')).pass, false);
  assert.equal(meetsWcagAA(contrastRatio('#949494', '#ffffff'), { fontSizePx: 24 }).pass, true);
  assert.deepEqual(parseCssColor('rgba(0, 0, 0, 0.5)'), { r: 0, g: 0, b: 0, a: 0.5 });
  assert.equal(formatRatio(4.4991), '4.49');
  assert.deepEqual(extractGradientColor('linear-gradient(135deg, rgb(15, 23, 42), rgb(30, 41, 59))'), { r: 15, g: 23, b: 42, a: 1 });
  const merged = deduplicateFindings([
    { rule: 'contrast-ratio', selector: 'p', message: 'Low', viewport: 320 },
    { rule: 'contrast-ratio', selector: 'p', message: 'Low', viewport: 1440 },
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].viewports, [320, 1440]);
});

test('broken.html catches all 6 real defects and ignores clipped decorative art', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'uipf-test-'));
  try {
    const report = await runPreflight({ url: BROKEN, viewports: [390], outDir, annotate: true });
    assert.equal(report.ok, false);

    const rulesHit = new Set(report.findings.map((f) => f.rule));
    for (const expected of [
      'horizontal-overflow',
      'text-truncation',
      'anchor-occlusion',
      'contrast-ratio',
      'keyboard-focus',
      'reduced-motion',
    ]) {
      assert.ok(rulesHit.has(expected), `Expected rule "${expected}" in ${[...rulesHit].join(', ')}`);
    }

    assert.equal(
      report.findings.some((f) => f.selector.includes('decorative-glow')),
      false,
      'Clipped decorative glow must not trigger a false positive',
    );

    assert.equal(report.screenshots.length, 1);
    const pngPath = report.screenshots[0].path;
    assert.ok(existsSync(pngPath));
    const header = readFileSync(pngPath).subarray(0, 8);
    assert.deepEqual(header, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});

test('clean.html passes with 0 errors and 0 warnings including clipped decorative art', async () => {
  const report = await runPreflight({ url: CLEAN, viewports: [320, 390, 1440] });
  assert.equal(report.ok, true, JSON.stringify(report.findings, null, 2));
  assert.equal(report.summary.errors, 0);
  assert.equal(report.summary.warnings, 0);
});

test('MCP stdio server handles initialize, tools/list, and tools/call', async () => {
  const child = spawn(process.execPath, [BIN, 'mcp'], {
    env: { ...process.env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const rl = createInterface({ input: child.stdout });
  const pending = new Map();

  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    const resolver = pending.get(msg.id);
    if (resolver) {
      pending.delete(msg.id);
      resolver(msg);
    }
  });

  function rpc(id, method, params = {}) {
    return new Promise((res, rej) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        rej(new Error(`Timeout waiting for ${method}`));
      }, 15000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        res(msg);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  try {
    const init = await rpc(1, 'initialize', { protocolVersion: '2024-11-05' });
    assert.equal(init.result.serverInfo.name, 'ui-preflight');

    const listed = await rpc(2, 'tools/list');
    assert.equal(listed.result.tools.length, 2);

    const rulesRes = await rpc(3, 'tools/call', { name: 'preflight_list_rules', arguments: {} });
    assert.equal(rulesRes.result.isError, false);
    assert.equal(rulesRes.result.structuredContent.rules.length, 6);

    const checkRes = await rpc(4, 'tools/call', {
      name: 'preflight_check',
      arguments: { url: CLEAN, viewports: [390] },
    });
    assert.equal(checkRes.result.isError, false, JSON.stringify(checkRes));
    assert.equal(checkRes.result.structuredContent.ok, true);
  } finally {
    child.stdin.end();
    child.kill();
  }
});
