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
      const path = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== document.body) {
        const tag = node.tagName.toLowerCase();
        const siblings = node.parentElement ? Array.from(node.parentElement.children).filter((item) => item.tagName === node.tagName) : [];
        path.unshift(`${tag}:nth-of-type(${Math.max(1, siblings.indexOf(node) + 1)})`);
        node = node.parentElement;
      }
      return path.join(' > ');
    };

    const findings = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const overRight = r.right > window.innerWidth + 1 && !isClippedByAncestor(el, 'right');
      const overLeft = r.left < -1 && !isClippedByAncestor(el, 'left');
      if (!overRight && !overLeft) continue;

      const sel = selectorFor(el);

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
      const path = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== document.body) {
        const tag = node.tagName.toLowerCase();
        const siblings = node.parentElement ? Array.from(node.parentElement.children).filter((item) => item.tagName === node.tagName) : [];
        path.unshift(`${tag}:nth-of-type(${Math.max(1, siblings.indexOf(node) + 1)})`);
        node = node.parentElement;
      }
      return path.join(' > ');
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
    }
    return findings;
  });
}

async function auditAnchorOcclusion(page) {
  const candidates = await page.evaluate(() => {
    const seen = new Set();
    const links = Array.from(document.querySelectorAll('a[href^="#"]'));
    const targets = [];
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const id = href.slice(1);
      if (!id || id === 'top' || seen.has(id)) continue;
      if (!document.getElementById(id)) continue;
      seen.add(id);
      targets.push(id);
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
      const path = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== document.body) {
        const tag = node.tagName.toLowerCase();
        const siblings = node.parentElement ? Array.from(node.parentElement.children).filter((item) => item.tagName === node.tagName) : [];
        path.unshift(`${tag}:nth-of-type(${Math.max(1, siblings.indexOf(node) + 1)})`);
        node = node.parentElement;
      }
      return path.join(' > ');
    };

    const out = [];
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
      out.push({
        selector: sel,
        text: el.textContent.trim().slice(0, 32),
        fg: cs.color,
        bgChain,
        fontSizePx: parseFloat(cs.fontSize) || 16,
        fontWeight: parseInt(cs.fontWeight, 10) || 400,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
    }
    return out;
  });

  const findings = [];
  for (const item of samples) {
    const fg = parseCssColor(item.fg);
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = item.bgChain.length - 1; i >= 0; i -= 1) {
      const layer = item.bgChain[i];
      const parsed = layer.color ? parseCssColor(layer.color) : extractGradientColor(layer.image, fg);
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
    }
  }
  return findings;
}

async function auditKeyboardFocus(page) {
  const findings = [];

  const unnamed = await page.evaluate(() => {
    const out = [];
    const accessibleName = (el) => {
      const text = (el.innerText || el.textContent || '').trim();
      const aria = (el.getAttribute('aria-label') || '').trim();
      const title = (el.getAttribute('title') || '').trim();
      const description = (el.getAttribute('aria-description') || '').trim();
      const imgAlt = el.querySelector('img[alt]')?.getAttribute('alt')?.trim() || '';
      const svgTitle = el.querySelector(':scope > title')?.textContent?.trim() || '';
      const value = el instanceof HTMLInputElement && ['button', 'submit', 'reset'].includes(el.type)
        ? (el.value || '').trim()
        : '';
      const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
      const labelledByText = labelledBy
        ? labelledBy.split(/\s+/).every((id) => {
            const target = document.getElementById(id);
            return Boolean(target && (target.textContent || target.getAttribute('aria-label') || '').trim());
          })
        : false;
      const hasLabel = el.id ? Boolean(document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) : false;
      const wrappedByLabel = Boolean(el.closest('label'));
      return Boolean(text || aria || title || description || imgAlt || svgTitle || value || labelledByText || hasLabel || wrappedByLabel);
    };

    for (const el of document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"]')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (accessibleName(el)) continue;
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
    return out;
  });
  findings.push(...unnamed);

  await page.evaluate(() => {
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
  });

  const focusSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
  const focusableCount = await page.evaluate((selector) => document.querySelectorAll(selector).length, focusSelector);
  const visited = new Set();
  const maxTabs = Math.max(focusableCount + 1, 12);
  for (let i = 0; i < maxTabs; i += 1) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const path = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== document.body) {
        const tag = node.tagName.toLowerCase();
        const siblings = node.parentElement ? Array.from(node.parentElement.children).filter((item) => item.tagName === node.tagName) : [];
        path.unshift(`${tag}:nth-of-type(${Math.max(1, siblings.indexOf(node) + 1)})`);
        node = node.parentElement;
      }
      const sel = path.join(' > ');
      const outlineWidth = parseFloat(cs.outlineWidth) || 0;
      const hasOutline = cs.outlineStyle !== 'none' && outlineWidth > 0 && !/transparent|rgba\(0,\s*0,\s*0,\s*0\)/i.test(cs.outlineColor);
      const hasShadow = cs.boxShadow && cs.boxShadow !== 'none' && !/transparent|rgba\(0,\s*0,\s*0,\s*0\)/i.test(cs.boxShadow);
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
    const durationMs = (value) => String(value || '0s').split(',').reduce((max, raw) => {
      const part = raw.trim();
      const ms = part.endsWith('ms') ? parseFloat(part) : parseFloat(part) * 1000;
      return Number.isFinite(ms) ? Math.max(max, ms) : max;
    }, 0);
    const selectorFor = (el) => {
      const path = [];
      let node = el;
      while (node && node.nodeType === 1 && node !== document.body) {
        const tag = node.tagName.toLowerCase();
        const siblings = node.parentElement ? Array.from(node.parentElement.children).filter((item) => item.tagName === node.tagName) : [];
        path.unshift(`${tag}:nth-of-type(${Math.max(1, siblings.indexOf(node) + 1)})`);
        node = node.parentElement;
      }
      return path.join(' > ');
    };

    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const animationMs = durationMs(cs.animationDuration);
      const transitionMs = durationMs(cs.transitionDuration);
      const runningAnimations = typeof el.getAnimations === 'function'
        ? el.getAnimations().filter((animation) => animation.playState === 'running' && Number(animation.effect?.getTiming?.().duration || 0) > 100)
        : [];
      const hasAnimation = (cs.animationName && cs.animationName !== 'none' && animationMs > 100) || runningAnimations.length > 0;
      const hasTransition = cs.transitionProperty && cs.transitionProperty !== 'none' && transitionMs > 100;
      if (!hasAnimation && !hasTransition) continue;

      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      out.push({
        rule: 'reduced-motion',
        level: 'warn',
        selector: selectorFor(el),
        message: `Animation or transition still runs under prefers-reduced-motion: reduce (animation ${Math.round(animationMs)}ms, transition ${Math.round(transitionMs)}ms).`,
        fixHint: 'Add a scoped @media (prefers-reduced-motion: reduce) override for animation and transition, and gate JavaScript motion.',
        rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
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

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms.`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function runPreflight({
  url,
  viewports = [320, 390, 768, 1440],
  outDir = null,
  annotate = false,
  rules = null,
}) {
  const started = performance.now();
  if (!Array.isArray(viewports) || viewports.length === 0) {
    throw new Error('At least one viewport is required.');
  }
  const normalizedViewports = [...new Set(viewports.map((value) => Number(value)))];
  if (normalizedViewports.some((value) => !Number.isInteger(value) || value < 240 || value > 10_000)) {
    throw new Error('Viewports must be integer widths between 240 and 10000.');
  }
  const targetUrl = toTargetUrl(url);
  const enabled = rules ? new Set(rules) : null;
  const shouldRun = (ruleId) => !enabled || enabled.has(ruleId);

  if (outDir) mkdirSync(resolve(outDir), { recursive: true });

  const playwright = await loadPlaywright();
  const browser = await launchBrowser(playwright);
  const allFindings = [];
  const screenshots = [];

  try {
    for (const width of normalizedViewports) {
      const height = width <= 430 ? 680 : 900;
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      page.setDefaultNavigationTimeout(10_000);
      try {
        await withTimeout((async () => {
          await page.goto(targetUrl, { waitUntil: 'load' });
          await page.waitForTimeout(100);

          const vpFindings = [];
          if (shouldRun('horizontal-overflow')) vpFindings.push(...(await auditHorizontalOverflow(page)));
          if (shouldRun('text-truncation')) vpFindings.push(...(await auditTextTruncation(page)));
          if (shouldRun('anchor-occlusion') && (width === normalizedViewports[0] || width >= 1200)) {
            vpFindings.push(...(await auditAnchorOcclusion(page)));
          }
          if (shouldRun('contrast-ratio') && width === normalizedViewports[0]) {
            vpFindings.push(...(await auditContrast(page)));
          }
          if (shouldRun('keyboard-focus') && width === normalizedViewports[0]) {
            vpFindings.push(...(await auditKeyboardFocus(page)));
          }
          if (shouldRun('reduced-motion') && width === normalizedViewports[0]) {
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
        })(), 30_000, `Viewport ${width}px audit`);
      } finally {
        await context.close();
      }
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
    viewports: normalizedViewports,
    durationMs: Math.round(performance.now() - started),
    summary: { total: deduped.length, errors, warnings },
    screenshots,
    findings: deduped,
  };
}
