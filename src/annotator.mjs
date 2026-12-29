/**
 * Injects temporary numbered bounding boxes with non-overlapping pill labels,
 * captures a PNG, and removes the overlay so the inspected page is left untouched.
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

    document.documentElement.appendChild(root);

    const placedPills = [];
    const overlaps = (a, b) =>
      a.x < b.x + b.w + 4 &&
      a.x + a.w + 4 > b.x &&
      a.y < b.y + b.h + 3 &&
      a.y + a.h + 3 > b.y;

    // Pass 1: draw all highlight boxes behind labels.
    for (const { finding } of items) {
      const color = finding.level === 'error' ? '#e11d48' : '#d97706';
      const left = Math.max(2, Math.round(finding.rect.x));
      const top = Math.max(2, Math.round(finding.rect.y));
      const width = Math.max(8, Math.round(Math.min(finding.rect.width, window.innerWidth - left - 2)));
      const maxH = finding.rule === 'anchor-occlusion' ? Math.min(finding.rect.height, 56) : window.innerHeight - top - 2;
      const height = Math.max(8, Math.round(Math.min(finding.rect.height, maxH)));

      const box = document.createElement('div');
      Object.assign(box.style, {
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        border: `2px solid ${color}`,
        background: `${color}14`,
        boxSizing: 'border-box',
        borderRadius: '4px',
        zIndex: '1',
      });
      root.appendChild(box);
    }

    // Pass 2: draw compact numbered badges / pills with real measured collision avoidance.
    for (const { finding, label } of items) {
      const color = finding.level === 'error' ? '#e11d48' : '#d97706';
      const left = Math.max(2, Math.round(finding.rect.x));
      const top = Math.max(2, Math.round(finding.rect.y));
      const width = Math.max(8, Math.round(Math.min(finding.rect.width, window.innerWidth - left - 2)));
      const maxH = finding.rule === 'anchor-occlusion' ? Math.min(finding.rect.height, 56) : window.innerHeight - top - 2;
      const height = Math.max(8, Math.round(Math.min(finding.rect.height, maxH)));

      const pill = document.createElement('span');
      pill.textContent = `${label} ${finding.rule}`;
      Object.assign(pill.style, {
        position: 'fixed',
        left: '0px',
        top: '0px',
        background: color,
        color: '#ffffff',
        fontSize: '10px',
        fontWeight: '700',
        lineHeight: '1',
        padding: '3px 6px',
        borderRadius: '4px',
        whiteSpace: 'nowrap',
        boxShadow: '0 2px 6px rgba(15, 23, 42, 0.25)',
        zIndex: '2',
      });
      root.appendChild(pill);

      const pr = pill.getBoundingClientRect();
      const pw = Math.ceil(pr.width);
      const ph = Math.ceil(pr.height);

      const clampX = (x) => Math.max(4, Math.min(x, window.innerWidth - pw - 4));
      const clampY = (y) => Math.max(4, Math.min(y, window.innerHeight - ph - 4));

      const preferred = finding.rule === 'anchor-occlusion'
        ? [
            { x: clampX(left + 6), y: clampY(top + height - ph - 6) },
            { x: clampX(left + 6), y: clampY(top + 6) },
          ]
        : [
            { x: clampX(left), y: clampY(top - ph - 4) },
            { x: clampX(left), y: clampY(top + height + 4) },
            { x: clampX(left + width - pw), y: clampY(top - ph - 4) },
            { x: clampX(left + width - pw), y: clampY(top + height + 4) },
            { x: clampX(left), y: clampY(top + height + ph + 8) },
            { x: clampX(left), y: clampY(top - ph * 2 - 8) },
          ];

      let placed = null;
      for (const c of preferred) {
        const rect = { x: c.x, y: c.y, w: pw, h: ph };
        if (!placedPills.some((r) => overlaps(rect, r))) {
          placed = rect;
          break;
        }
      }
      if (!placed) {
        const base = preferred[0];
        for (let offset = 1; offset <= 12; offset += 1) {
          const down = { x: base.x, y: clampY(base.y + offset * (ph + 4)), w: pw, h: ph };
          if (!placedPills.some((r) => overlaps(down, r))) { placed = down; break; }
          const up = { x: base.x, y: clampY(base.y - offset * (ph + 4)), w: pw, h: ph };
          if (!placedPills.some((r) => overlaps(up, r))) { placed = up; break; }
        }
        if (!placed) placed = { x: base.x, y: base.y, w: pw, h: ph };
      }

      placedPills.push(placed);
      pill.style.left = `${Math.round(placed.x)}px`;
      pill.style.top = `${Math.round(placed.y)}px`;
    }
  }, boxes);

  try {
    await page.screenshot({ path: outPath, fullPage: false });
  } finally {
    await page.evaluate(() => {
      document.querySelector('[data-ui-preflight-overlay="1"]')?.remove();
    });
  }
}
