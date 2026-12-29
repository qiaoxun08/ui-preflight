/**
 * Injects temporary numbered bounding boxes over reported findings, captures a PNG,
 * and removes the overlay so the inspected page is left untouched.
 */
export async function captureAnnotatedScreenshot(page, findings, outPath) {
  const boxes = findings
    .map((finding, index) => ({ finding, label: `#${index + 1}` }))
    .filter(({ finding }) => finding.rect && finding.rect.width > 0 && finding.rect.height > 0);

  await page.evaluate((items) => {
    const existing = document.querySelector('[data-ui-preflight-overlay="1"]');
    if (existing) existing.remove();

    const root = document.createElement('div');
    root.setAttribute('data-ui-preflight-overlay', '1');
    Object.assign(root.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483647',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    });

    for (const { finding, label } of items) {
      const color = finding.level === 'error' ? '#e11d48' : '#d97706';
      const left = Math.max(0, Math.round(finding.rect.x));
      const top = Math.max(0, Math.round(finding.rect.y));
      const width = Math.max(8, Math.round(Math.min(finding.rect.width, window.innerWidth - left)));
      const maxH = finding.rule === 'anchor-occlusion' ? 60 : window.innerHeight - top;
      const height = Math.max(8, Math.round(Math.min(finding.rect.height, maxH)));

      const box = document.createElement('div');
      Object.assign(box.style, {
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        border: `2px solid ${color}`,
        background: `${color}18`,
        boxSizing: 'border-box',
        borderRadius: '4px',
      });

      const pill = document.createElement('span');
      pill.textContent = `${label} ${finding.rule}`;
      Object.assign(pill.style, {
        position: 'absolute',
        ...(left > window.innerWidth * 0.52 ? { right: '0' } : { left: '0' }),
        top: top > 22 ? '-20px' : '2px',
        background: color,
        color: '#ffffff',
        fontSize: '10px',
        fontWeight: '700',
        lineHeight: '1',
        padding: '3px 5px',
        borderRadius: '3px',
        whiteSpace: 'nowrap',
      });
      box.appendChild(pill);
      root.appendChild(box);
    }

    document.documentElement.appendChild(root);
  }, boxes);

  try {
    await page.screenshot({ path: outPath, fullPage: false });
  } finally {
    await page.evaluate(() => {
      document.querySelector('[data-ui-preflight-overlay="1"]')?.remove();
    });
  }
}
