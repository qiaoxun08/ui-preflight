import { basename, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

function displayTarget(rawUrl) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('file://')) {
    try {
      const localPath = fileURLToPath(rawUrl);
      const rel = relative(process.cwd(), localPath).split(sep).join('/');
      if (rel && !rel.startsWith('..')) return rel;
      return basename(localPath);
    } catch {
      return rawUrl;
    }
  }
  return rawUrl;
}

function escapeMarkdownCell(text) {
  return String(text ?? '')
    .replaceAll('\\', '\\\\')
    .replaceAll('`', '\\`')
    .replaceAll('|', '\\|')
    .replace(/\r?\n/g, '<br>');
}

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function viewportLabel(finding) {
  const vps = Array.isArray(finding.viewports) && finding.viewports.length ? finding.viewports : [finding.viewport];
  return vps.map((v) => `${v}px`).join(', ');
}

export function formatTerminal(report) {
  const lines = [];
  const badge = report.ok ? 'PASS' : 'FAIL';
  lines.push(`${badge}  ui-preflight · ${displayTarget(report.url)}`);
  lines.push(`Viewports: ${report.viewports.join(', ')} px · ${report.summary.errors} errors · ${report.summary.warnings} warnings · ${report.durationMs} ms`);
  if (report.findings.length > 0) {
    lines.push('');
    for (const [idx, f] of report.findings.entries()) {
      lines.push(`#${idx + 1} [${f.level.toUpperCase()}] (${viewportLabel(f)}) ${f.rule} — ${f.selector}`);
      lines.push(`    ${f.message}`);
      lines.push(`    Fix: ${f.fixHint}`);
    }
  }
  if (report.screenshots.length > 0) {
    lines.push('');
    lines.push('Annotated screenshots:');
    for (const shot of report.screenshots) {
      lines.push(`  - ${shot.viewport}px: ${shot.path}`);
    }
  }
  return lines.join('\n');
}

export function formatMarkdown(report) {
  const lines = [];
  lines.push('# ui-preflight report');
  lines.push('');
  lines.push(`- **Target:** \`${displayTarget(report.url)}\``);
  lines.push(`- **Viewports:** ${report.viewports.map((v) => `\`${v}px\``).join(', ')}`);
  lines.push(`- **Result:** ${report.ok ? 'PASS' : 'FAIL'} (${report.summary.errors} errors, ${report.summary.warnings} warnings)`);
  lines.push('');
  if (report.findings.length === 0) {
    lines.push('No issues found.');
    return lines.join('\n');
  }
  lines.push('| # | Level | Width | Rule | Selector | Finding | Fix Hint |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  report.findings.forEach((f, idx) => {
    lines.push(`| ${idx + 1} | ${escapeMarkdownCell(f.level)} | ${escapeMarkdownCell(viewportLabel(f))} | \`${escapeMarkdownCell(f.rule)}\` | \`${escapeMarkdownCell(f.selector)}\` | ${escapeMarkdownCell(f.message)} | ${escapeMarkdownCell(f.fixHint)} |`);
  });
  return lines.join('\n');
}

export function formatHtml(report) {
  const badgeColor = report.ok ? '#059669' : '#e11d48';
  const badgeText = report.ok ? 'PASS' : 'FAIL';
  const shots = report.screenshots
    .map(
      (shot) => `<figure><figcaption>${escapeHtml(shot.viewport)}px</figcaption><img src="${escapeHtml(basename(shot.path))}" alt="Annotated ${escapeHtml(shot.viewport)}px screenshot"></figure>`,
    )
    .join('\n');
  const rows = report.findings
    .map(
      (f, i) => `<tr>
        <td>#${i + 1}</td>
        <td><span class="pill pill--${escapeHtml(f.level)}">${escapeHtml(f.level.toUpperCase())}</span></td>
        <td>${escapeHtml(viewportLabel(f))}</td>
        <td><code>${escapeHtml(f.rule)}</code></td>
        <td><code>${escapeHtml(f.selector)}</code></td>
        <td>${escapeHtml(f.message)}<div class="hint">Fix: ${escapeHtml(f.fixHint)}</div></td>
      </tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ui-preflight report</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 32px 24px; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8fafc; line-height: 1.5; }
    main { max-width: 1120px; margin: auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; }
    header { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 18px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${badgeColor}; color: #fff; font: 700 12px/1 ui-monospace, monospace; }
    .meta { color: #475569; font-size: 13px; margin: 12px 0 22px; overflow-wrap: anywhere; }
    .shots { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
    figure { margin: 0; padding: 10px; border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; }
    figcaption { font: 700 12px ui-monospace, monospace; color: #475569; margin-bottom: 8px; }
    figure img { display: block; max-width: 390px; width: 100%; border-radius: 6px; border: 1px solid #cbd5e1; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-top: 1px solid #e2e8f0; vertical-align: top; }
    th { font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: #64748b; border-top: 0; }
    .pill { display: inline-block; padding: 2px 7px; border-radius: 6px; font: 700 10px ui-monospace, monospace; color: #fff; }
    .pill--error { background: #e11d48; }
    .pill--warn { background: #d97706; }
    code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12px; }
    .hint { color: #475569; font-size: 12px; margin-top: 4px; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1 style="margin:0;font-size:22px;">ui-preflight report</h1>
      <span class="badge">${badgeText} · ${report.summary.errors} errors · ${report.summary.warnings} warnings</span>
    </header>
    <p class="meta"><strong>Target:</strong> <code>${escapeHtml(displayTarget(report.url))}</code> · <strong>Viewports:</strong> ${escapeHtml(report.viewports.join(', '))}px · <strong>Duration:</strong> ${report.durationMs}ms</p>
    ${shots ? `<div class="shots">${shots}</div>` : ''}
    ${rows ? `<table><thead><tr><th>#</th><th>Level</th><th>Width</th><th>Rule</th><th>Selector</th><th>Finding</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>No issues found.</p>'}
  </main>
</body>
</html>
`;
}
