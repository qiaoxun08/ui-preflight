export function formatTerminal(report) {
  const lines = [];
  const badge = report.ok ? 'PASS' : 'FAIL';
  lines.push(`${badge}  ui-preflight · ${report.url}`);
  lines.push(`Viewports: ${report.viewports.join(', ')} px · ${report.summary.errors} errors · ${report.summary.warnings} warnings · ${report.durationMs} ms`);
  if (report.findings.length > 0) {
    lines.push('');
    for (const [idx, f] of report.findings.entries()) {
      lines.push(`#${idx + 1} [${f.level.toUpperCase()}] (${f.viewport}px) ${f.rule} — ${f.selector}`);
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
  lines.push(`# ui-preflight report`);
  lines.push('');
  lines.push(`- **Target:** \`${report.url}\``);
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
    lines.push(`| ${idx + 1} | ${f.level} | ${f.viewport}px | \`${f.rule}\` | \`${f.selector}\` | ${f.message} | ${f.fixHint} |`);
  });
  return lines.join('\n');
}
