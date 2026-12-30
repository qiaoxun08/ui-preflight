import assert from 'node:assert/strict';
import test from 'node:test';
import { runPreflight } from '../src/audits.mjs';
import { extractGradientColor, parseCssColor } from '../src/contrast.mjs';
import { formatMarkdown } from '../src/reporter.mjs';

test('contrast parsing supports modern CSS color forms', () => {
  assert.deepEqual(parseCssColor('rgb(100% 0% 0%)'), { r: 255, g: 0, b: 0, a: 1 });
  assert.deepEqual(parseCssColor('hsl(120 100% 50%)'), { r: 0, g: 255, b: 0, a: 1 });
  assert.deepEqual(parseCssColor('color(srgb 0 0 1 / 50%)'), { r: 0, g: 0, b: 255, a: 0.5 });
  assert.deepEqual(parseCssColor('white'), { r: 255, g: 255, b: 255, a: 1 });
});

test('gradient extraction conservatively selects the darkest stop', () => {
  const color = extractGradientColor('linear-gradient(rgb(255 255 255), rgb(0 0 0))');
  assert.deepEqual(color, { r: 0, g: 0, b: 0, a: 1 });
});

test('gradient extraction selects the worst-contrast stop for foreground text', () => {
  const gradient = 'linear-gradient(rgb(255 255 255), rgb(0 0 0))';
  assert.deepEqual(extractGradientColor(gradient, 'rgb(255 255 255)'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(extractGradientColor(gradient, 'rgb(0 0 0)'), { r: 0, g: 0, b: 0, a: 1 });
});

test('preflight rejects empty viewport sets before launching a browser', async () => {
  await assert.rejects(() => runPreflight({ url: 'https://example.org/', viewports: [] }), /At least one viewport/);
});

test('markdown report escapes table-breaking finding text', () => {
  const report = {
    ok: false,
    url: 'https://example.org/',
    viewports: [390],
    summary: { total: 1, errors: 1, warnings: 0 },
    durationMs: 1,
    screenshots: [],
    findings: [{
      level: 'error',
      viewport: 390,
      rule: 'focus|`',
      selector: 'button|`',
      message: 'line1\nline2',
      fixHint: 'use | and ` safely',
    }],
  };
  const markdown = formatMarkdown(report);
  assert.match(markdown, /focus\\\|\\\`/);
  assert.match(markdown, /line1<br>line2/);
  assert.equal(markdown.split('\n').filter((line) => line.startsWith('| 1 |')).length, 1);
});
