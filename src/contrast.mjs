/**
 * Pure WCAG 2.1 color parsing, alpha compositing, and contrast math.
 */
const NAMED_COLORS = {
  black: [0, 0, 0], silver: [192, 192, 192], gray: [128, 128, 128], grey: [128, 128, 128],
  white: [255, 255, 255], maroon: [128, 0, 0], red: [255, 0, 0], purple: [128, 0, 128],
  fuchsia: [255, 0, 255], magenta: [255, 0, 255], green: [0, 128, 0], lime: [0, 255, 0],
  olive: [128, 128, 0], yellow: [255, 255, 0], navy: [0, 0, 128], blue: [0, 0, 255],
  teal: [0, 128, 128], aqua: [0, 255, 255], cyan: [0, 255, 255], orange: [255, 165, 0],
  pink: [255, 192, 203], brown: [165, 42, 42], gold: [255, 215, 0], ivory: [255, 255, 240],
  snow: [255, 250, 250], tomato: [255, 99, 71], salmon: [250, 128, 114], coral: [255, 127, 80],
  crimson: [220, 20, 60], firebrick: [178, 34, 34], darkred: [139, 0, 0], lightcoral: [240, 128, 128],
  darkgreen: [0, 100, 0], forestgreen: [34, 139, 34], seagreen: [46, 139, 87], springgreen: [0, 255, 127],
  mediumseagreen: [60, 179, 113], lightseagreen: [32, 178, 170], darkcyan: [0, 139, 139],
  lightblue: [173, 216, 230], skyblue: [135, 206, 235], steelblue: [70, 130, 180], royalblue: [65, 105, 225],
  dodgerblue: [30, 144, 255], deepskyblue: [0, 191, 255], midnightblue: [25, 25, 112],
  slateblue: [106, 90, 205], mediumpurple: [147, 112, 219], indigo: [75, 0, 130],
  darkviolet: [148, 0, 211], orchid: [218, 112, 214], plum: [221, 160, 221], thistle: [216, 191, 216],
  tan: [210, 180, 140], chocolate: [210, 105, 30], peru: [205, 133, 63], sandybrown: [244, 164, 96],
  darkorange: [255, 140, 0], orange: [255, 165, 0], khaki: [240, 230, 140], beige: [245, 245, 220],
};

function clamp(value, min = 0, max = 255) {
  return Math.max(min, Math.min(max, value));
}

function alphaValue(raw, fallback = 1) {
  if (raw === undefined || raw === '') return fallback;
  const value = raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
  return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
}

function rgbResult(r, g, b, a = 1) {
  return { r: clamp(Math.round(r)), g: clamp(Math.round(g)), b: clamp(Math.round(b)), a: clamp(a, 0, 1) };
}

function parseRgbChannels(body) {
  const normalized = body.replaceAll(',', ' ').replace(/\//g, ' / ').trim();
  const [channels, alpha] = normalized.split('/').map((part) => part.trim());
  const values = channels.split(/\s+/).filter(Boolean);
  if (values.length < 3) return null;
  const convert = (value) => value.endsWith('%') ? Number(value.slice(0, -1)) * 2.55 : Number(value);
  const [r, g, b] = values.slice(0, 3).map(convert);
  if (![r, g, b].every(Number.isFinite)) return null;
  const legacyAlpha = alpha === undefined && values.length >= 4 ? values[3] : alpha;
  return rgbResult(r, g, b, alphaValue(legacyAlpha));
}

function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360 / 360;
  const saturation = clamp(s, 0, 1);
  const lightness = clamp(l, 0, 1);
  if (saturation === 0) return [lightness * 255, lightness * 255, lightness * 255];
  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  const channel = (offset) => {
    let t = hue + offset;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(1 / 3) * 255, channel(0) * 255, channel(-1 / 3) * 255];
}

function parseHsl(body) {
  const normalized = body.replaceAll(',', ' ').replace(/\//g, ' / ').trim();
  const [channels, alpha] = normalized.split('/').map((part) => part.trim());
  const values = channels.split(/\s+/).filter(Boolean);
  if (values.length < 3) return null;
  const h = Number(values[0].replace(/deg$/, ''));
  const s = Number(values[1].replace('%', '')) / 100;
  const l = Number(values[2].replace('%', '')) / 100;
  if (![h, s, l].every(Number.isFinite)) return null;
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbResult(r, g, b, alphaValue(alpha));
}

function parseColorFunction(body) {
  const values = body.replaceAll(',', ' ').replace(/\//g, ' / ').trim();
  const [channels, alpha] = values.split('/').map((part) => part.trim());
  const nums = channels.split(/\s+/).filter(Boolean).map(Number);
  if (nums.length < 3 || !nums.slice(0, 3).every(Number.isFinite)) return null;
  return rgbResult(nums[0] * 255, nums[1] * 255, nums[2] * 255, alphaValue(alpha));
}

export function parseCssColor(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (NAMED_COLORS[s]) {
    const [r, g, b] = NAMED_COLORS[s];
    return rgbResult(r, g, b, 1);
  }

  const rgb = s.match(/^rgba?\(\s*([^)]+)\)$/);
  if (rgb) return parseRgbChannels(rgb[1]);
  const hsl = s.match(/^hsla?\(\s*([^)]+)\)$/);
  if (hsl) return parseHsl(hsl[1]);
  const color = s.match(/^color\(\s*(srgb|display-p3)\s+([^)]+)\)$/);
  if (color) return parseColorFunction(color[2]);

  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      return rgbResult(
        parseInt(h[0] + h[0], 16),
        parseInt(h[1] + h[1], 16),
        parseInt(h[2] + h[2], 16),
        h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1,
      );
    }
    return rgbResult(
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
      h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    );
  }
  return null;
}

export function compositeOver(fg, bg) {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 255, g: 255, b: 255, a: 1 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  };
}

function channelToLinear(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color) {
  return (
    0.2126 * channelToLinear(color.r) +
    0.7152 * channelToLinear(color.g) +
    0.0722 * channelToLinear(color.b)
  );
}

export function contrastRatio(fgInput, bgInput) {
  const fg = typeof fgInput === 'string' ? parseCssColor(fgInput) : fgInput;
  const bg = typeof bgInput === 'string' ? parseCssColor(bgInput) : bgInput;
  if (!fg || !bg) return null;
  const effectiveBg = bg.a < 1 ? compositeOver(bg, { r: 255, g: 255, b: 255, a: 1 }) : bg;
  const effectiveFg = fg.a < 1 ? compositeOver(fg, effectiveBg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(effectiveBg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function formatRatio(ratio) {
  return (Math.floor(ratio * 100) / 100).toFixed(2);
}

/**
 * Extracts the worst-contrast parseable color stop from a CSS gradient relative
 * to the foreground color, or the darkest stop when no foreground is provided.
 */
export function extractGradientColor(backgroundImage, fgColor = null) {
  if (!backgroundImage || typeof backgroundImage !== 'string' || backgroundImage === 'none') return null;
  if (!/gradient\(/i.test(backgroundImage)) return null;
  const colors = [...backgroundImage.matchAll(/rgba?\([^)]+\)|hsla?\([^)]+\)|color\([^)]+\)|#[0-9a-f]{3,8}\b/gi)]
    .map((match) => parseCssColor(match[0]))
    .filter(Boolean);
  if (!colors.length) return null;
  const fg = typeof fgColor === 'string' ? parseCssColor(fgColor) : fgColor;
  if (fg) {
    return colors.reduce((worst, color) => {
      const worstRatio = contrastRatio(fg, worst) ?? Number.POSITIVE_INFINITY;
      const colorRatio = contrastRatio(fg, color) ?? Number.POSITIVE_INFINITY;
      return colorRatio < worstRatio ? color : worst;
    });
  }
  return colors.reduce((worst, color) => relativeLuminance(color) < relativeLuminance(worst) ? color : worst);
}

export function meetsWcagAA(ratio, { fontSizePx = 16, fontWeight = 400 } = {}) {
  const isLarge = fontSizePx >= 24 || (fontWeight >= 700 && fontSizePx >= 18.66);
  const threshold = isLarge ? 3.0 : 4.5;
  return { pass: ratio >= threshold, threshold, isLarge };
}
