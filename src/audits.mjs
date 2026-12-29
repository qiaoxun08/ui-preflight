import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { captureAnnotatedScreenshot } from './annotator.mjs';
import { contrastRatio, extractGradientColor, formatRatio, meetsWcagAA, parseCssColor } from './contrast.mjs';
import { launchBrowser, loadPlaywright } from './playwright-loader.mjs';

function toTargetUrl(target) {
  if (/^https?:\/\//i.test(target) || /^file:\/\//i.test(target)) return target;
  const abs = resolve(target);
  if (!existsSync(abs)) throw new Error(`Target file or URL not found: ${target}`);
  return pathToFileURL(abs).href;
}

async function auditHorizontalOverflow(page) {
  return page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const isClippedByAncestor = (el, edge) => {
      let parent = el.parentElement;
      while (parent && parent !== document.documentElement && parent !== document.body) {
        const cs = getComputedStyle(parent);
        if (['hidden', 'clip', 'auto', 'scroll'].includes(cs.overflowX)) {
          const pr = parent.getBoundingClientRect();
          if (edge === 'right' && pr.right <= window.innerWidth + 1) return true;
          if (edge === 'left' && pr.left >= -1) return true;
        }
        parent = parent.parentElement;
      }
      return false;
    };

    const selectorFor = (el) => {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('')
        : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    };

    const findings = [];
    const seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const overRight = r.right > window.innerWidth + 1 && !isClippedByAncestor(el, 'right');
      const overLeft = r.left < -1 && !isClippedByAncestor(el, 'left');
      if (!overRight && !overLeft) continue;

      const sel = selectorFor(el);
      if (seen.has(sel)) continue;
      seen.add(sel);

      // Skip huge wrappers when a more specific child is also flagged unless page actually scrolls.
      if (!docOverflow && ['section', 'main', 'header', 'footer', 'div'].includes(el.tagName.toLowerCase())) continue;

      findings.push({
        rule: 'horizontal-overflow',
        level: 'error',
        selector: sel,
        message: overRight
          ? `Element extends ${Math.round(r.right - window.innerWidth)}px past viewport right edge.`
          : `Element extends ${Math.round(-r.left)}px past viewport left edge.`,
        fixHint: 'Set min-width: 0 on flex/grid children, add flex-wrap: wrap on button rows, or clip decorative shapes.',
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
      if (findings.length >= 6) break;
    }

    if (docOverflow && findings.length === 0) {
      findings.push({
        rule: 'horizontal-overflow',
        level: 'error',
        selector: 'html',
        message: `Document scrollWidth (${document.documentElement.scrollWidth}px) exceeds viewport (${window.innerWidth}px).`,
        fixHint: 'Inspect wide elements or fixed pixel widths causing horizontal scrolling.',
        rect: { x: 0, y: 0, width: window.innerWidth, height: 32 },
      });
    }

    return findings;
  });
}

async function auditTextTruncation(page) {
  return page.evaluate(() => {
    const selectorFor = (el) => {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('')
        : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    };

    const findings = [];
    for (const el of document.querySelectorAll('button, a, [role="tab"], [role="button"]')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const text = (el.innerText || '').trim();
      if (!text) continue;

      const clipsX = ['hidden', 'clip'].includes(cs.overflowX) && el.scrollWidth > el.clientWidth + 2;
      const clipsY = ['hidden', 'clip'].includes(cs.overflowY) && el.scrollHeight > el.clientHeight + 3;
      if (!clipsX && !clipsY) continue;

      findings.push({
        rule: 'text-truncation',
        level: 'warn',
        selector: selectorFor(el),
        message: `Control label "${text.slice(0, 32)}" is clipped (${el.scrollWidth}x${el.scrollHeight} inside ${el.clientWidth}x${el.clientHeight}).`,
        fixHint: 'Avoid fixed widths/heights on action labels; prefer padding and min-width so CJK and bilingual text fits.',
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
      if (findings.length >= 6) break;
    }
    return findings;
  });
}

async function auditAnchorOcclusion(page) {
  const candidates = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('a[href^="#"]'));
    const targets = [];
    const seen = new Set();
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const id = href.slice(1);
      if (!id || id === 'top' || seen.has(id)) continue;
      if (!document.getElementById(id)) continue;
      seen.add(id);
      targets.push(id);
      if (targets.length >= 5) break;
    }
    return targets;
  });

  const findings = [];
  for (const id of candidates) {
    const res = await page.evaluate((targetId) => {
      const target = document.getElementById(targetId);
      if (!target) return null;
      target.scrollIntoView({ behavior: 'instant', block: 'start' });
      const tr = target.getBoundingClientRect();

      let maxBottom = 0;
      let headerSelector = '';
      for (const el of document.querySelectorAll('header, nav, [role="banner"], body *')) {
        const cs = getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width < window.innerWidth * 0.4 || r.height < 16 || r.height > 260) continue;
        if (r.top <= 4 && r.bottom > tr.top + 2) {
          if (r.bottom > maxBottom) {
            maxBottom = r.bottom;
            headerSelector = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`;
          }
        }
      }
      if (maxBottom <= 0 || Math.abs(tr.top) > window.innerHeight * 0.5) return null;
      return {
        targetId,
        overlap: Math.round(maxBottom - tr.top),
        recommendedMargin: Math.ceil(maxBottom + 12),
        headerSelector,
        rect: { x: 0, y: 0, width: window.innerWidth, height: Math.max(28, Math.min(maxBottom, 60)) },
      };
    }, id);

    if (res) {
      findings.push({
        rule: 'anchor-occlusion',
        level: 'error',
        selector: `#${res.targetId}`,
        message: `Sticky element "${res.headerSelector}" covers top ${res.overlap}px of anchor #${res.targetId}.`,
        fixHint: `Add scroll-margin-top: ${res.recommendedMargin}px; on #${res.targetId}.`,
        rect: res.rect,
      });
    }
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  return findings;
}

async function auditContrast(page) {
  const samples = await page.evaluate(() => {
    const selectorFor = (el) => {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('')
        : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    };

    const out = [];
    const seen = new Set();
    for (const el of document.querySelectorAll('h1, h2, h3, h4, p, a, button, label, li, span')) {
      const hasDirectText = Array.from(el.childNodes).some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0,
      );
      if (!hasDirectText) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const bgChain = [];
      let cur = el;
      while (cur) {
        const curStyle = getComputedStyle(cur);
        const bg = curStyle.backgroundColor;
        const bgImg = curStyle.backgroundImage;
        if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
          bgChain.push({ color: bg, image: null });
        } else if (bgImg && /gradient\(/i.test(bgImg)) {
          bgChain.push({ color: null, image: bgImg });
        }
        cur = cur.parentElement;
      }

      const sel = selectorFor(el);
      const key = `${sel}|${cs.color}|${bgChain[0]?.color ?? bgChain[0]?.image ?? 'white'}`;
      if (seen.has(key)) continue;
      seen.add(key);

      out.push({
        selector: sel,
        text: el.textContent.trim().slice(0, 32),
        fg: cs.color,
        bgChain,
        fontSizePx: parseFloat(cs.fontSize) || 16,
        fontWeight: parseInt(cs.fontWeight, 10) || 400,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
      if (out.length >= 60) break;
    }
    return out;
  });

  const findings = [];
  for (const item of samples) {
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = item.bgChain.length - 1; i >= 0; i -= 1) {
      const layer = item.bgChain[i];
      const parsed = layer.color ? parseCssColor(layer.color) : extractGradientColor(layer.image);
      if (!parsed) continue;
      if (parsed.a >= 1) {
        bg = parsed;
      } else {
        bg = {
          r: parsed.r * parsed.a + bg.r * (1 - parsed.a),
          g: parsed.g * parsed.a + bg.g * (1 - parsed.a),
          b: parsed.b * parsed.a + bg.b * (1 - parsed.a),
          a: 1,
        };
      }
    }
    const ratio = contrastRatio(item.fg, bg);
    if (ratio === null) continue;
    const verdict = meetsWcagAA(ratio, {
      fontSizePx: item.fontSizePx,
      fontWeight: item.fontWeight,
    });
    if (!verdict.pass) {
      findings.push({
        rule: 'contrast-ratio',
        level: 'error',
        selector: item.selector,
        message: `Text "${item.text}" contrast is ${formatRatio(ratio)}:1 (WCAG AA requires ${verdict.threshold.toFixed(1)}:1).`,
        fixHint: `Adjust color ${item.fg} for stronger contrast against its effective background.`,
        rect: item.rect,
      });
      if (findings.length >= 6) break;
    }
  }
  return findings;
}

async function auditKeyboardFocus(page) {
  const findings = [];

  const unnamed = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, a[href], input:not([type="hidden"])')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const text = (el.innerText || '').trim();
      const aria = (el.getAttribute('aria-label') || '').trim();
      const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
      const title = (el.getAttribute('title') || '').trim();
      const imgAlt = el.querySelector('img[alt]')?.getAttribute('alt')?.trim() || '';
      const hasLabel = el.id ? Boolean(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) : false;
      const wrappedByLabel = Boolean(el.closest('label'));

      if (!text && !aria && !labelledBy && !title && !imgAlt && !hasLabel && !wrappedByLabel) {
        const cls = typeof el.className === 'string'
          ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('')
          : '';
        out.push({
          rule: 'keyboard-focus',
          level: 'error',
          selector: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls}`,
          message: 'Interactive control has no accessible name.',
          fixHint: 'Add visible text or an aria-label attribute describing the action.',
          rect: { x: r.x, y: r.y, width: r.width, height: r.height },
        });
      }
      if (out.length >= 5) break;
    }
    return out;
  });
  findings.push(...unnamed);

  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
  });

  const visited = new Set();
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('')
        : '';
      const sel = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls}`;
      const outlineWidth = parseFloat(cs.outlineWidth) || 0;
      const hasOutline = cs.outlineStyle !== 'none' && outlineWidth > 0 && cs.outlineColor !== 'rgba(0, 0, 0, 0)';
      const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
      return {
        sel,
        hasOutline,
        hasShadow,
        outlineStyle: cs.outlineStyle,
        outlineWidth,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      };
    });
    if (!state || visited.has(state.sel)) continue;
    visited.add(state.sel);
    if (!state.hasOutline && !state.hasShadow) {
      findings.push({
        rule: 'keyboard-focus',
        level: 'error',
        selector: state.sel,
        message: `Focused element has no visible outline or focus shadow (outline: ${state.outlineStyle} ${state.outlineWidth}px).`,
        fixHint: 'Remove outline: none or add a high-contrast :focus-visible outline/ring.',
        rect: state.rect,
      });
    }
  }

  return findings;
}

async function auditReducedMotion(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const findings = await page.evaluate(() => {
    const out = [];
    const seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (!cs.animationName || cs.animationName === 'none') continue;
      const rawDur = (cs.animationDuration || '0s').split(',')[0].trim();
      const ms = rawDur.endsWith('ms') ? parseFloat(rawDur) : parseFloat(rawDur) * 1000;
      if (!(ms > 100)) continue;

      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cls = typeof el.className === 'string'
        ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('')
        : '';
      const sel = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls}`;
      if (seen.has(sel)) continue;
      seen.add(sel);

      out.push({
        rule: 'reduced-motion',
        level: 'warn',
        selector: sel,
        message: `Animation "${cs.animationName}" (${Math.round(ms)}ms) still runs under prefers-reduced-motion: reduce.`,
        fixHint: 'Add @media (prefers-reduced-motion: reduce) { animation: none; } for this element.',
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
      if (out.length >= 4) break;
    }
    return out;
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  return findings;
}

export function deduplicateFindings(findings) {
  const byKey = new Map();
  for (const f of findings) {
    const key = `${f.rule}|${f.selector}|${f.message}`;
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.viewports.includes(f.viewport)) existing.viewports.push(f.viewport);
    } else {
      byKey.set(key, { ...f, viewports: [f.viewport] });
    }
  }
  return [...byKey.values()];
}

export async function runPreflight({
  url,
  viewports = [320, 390, 768, 1440],
  outDir = null,
  annotate = false,
  rules = null,
}) {
  const started = performance.now();
  const targetUrl = toTargetUrl(url);
  const enabled = rules ? new Set(rules) : null;
  const shouldRun = (ruleId) => !enabled || enabled.has(ruleId);

  if (annotate && outDir) {
    mkdirSync(resolve(outDir), { recursive: true });
  }

  const playwright = await loadPlaywright();
  const browser = await launchBrowser(playwright);
  const allFindings = [];
  const screenshots = [];

  try {
    for (const width of viewports) {
      const height = width <= 430 ? 680 : 900;
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      await page.goto(targetUrl, { waitUntil: 'load' });
      await page.waitForTimeout(100);

      const vpFindings = [];
      if (shouldRun('horizontal-overflow')) vpFindings.push(...(await auditHorizontalOverflow(page)));
      if (shouldRun('text-truncation')) vpFindings.push(...(await auditTextTruncation(page)));
      if (shouldRun('anchor-occlusion') && (width === viewports[0] || width >= 1200)) {
        vpFindings.push(...(await auditAnchorOcclusion(page)));
      }
      if (shouldRun('contrast-ratio') && width === viewports[0]) {
        vpFindings.push(...(await auditContrast(page)));
      }
      if (shouldRun('keyboard-focus') && width === viewports[0]) {
        vpFindings.push(...(await auditKeyboardFocus(page)));
      }
      if (shouldRun('reduced-motion') && width === viewports[0]) {
        vpFindings.push(...(await auditReducedMotion(page)));
      }

      const tagged = vpFindings.map((f) => ({ ...f, viewport: width }));
      allFindings.push(...tagged);

      if (annotate && outDir && tagged.length > 0) {
        const pngPath = join(resolve(outDir), `preflight-${width}.png`);
        await page.evaluate(() => {
          window.scrollTo(0, 0);
          if (document.activeElement && document.activeElement !== document.body) {
            document.activeElement.blur();
          }
        });
        await captureAnnotatedScreenshot(page, tagged, pngPath);
        screenshots.push({ viewport: width, path: pngPath });
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }

  const deduped = deduplicateFindings(allFindings);
  const errors = deduped.filter((f) => f.level === 'error').length;
  const warnings = deduped.filter((f) => f.level === 'warn').length;

  return {
    ok: errors === 0,
    url: targetUrl,
    viewports,
    durationMs: Math.round(performance.now() - started),
    summary: { total: deduped.length, errors, warnings },
    screenshots,
    findings: deduped,
  };
}
