export interface RgbaColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface HsvaColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
  a: number; // 0..1
}

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#FFFFFF',
  red: '#EF4444',
  blue: '#2563EB',
  green: '#16A34A',
  yellow: '#EAB308',
  orange: '#EA580C',
  purple: '#7C3AED',
  pink: '#EC4899',
  cyan: '#06B6D4',
  teal: '#0D9488',
  gray: '#64748B',
  grey: '#64748B',
  transparent: '#00000000',
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function parseColorString(raw: string): RgbaColor | null {
  let s = raw.trim().toLowerCase();
  if (!s) return null;

  if (NAMED_COLORS[s]) {
    s = NAMED_COLORS[s].toLowerCase();
  }

  // Accept hex with or without leading '#'
  const hexCandidate = s.startsWith('#') ? s.slice(1) : /^[0-9a-f]{3,8}$/i.test(s) ? s : null;
  if (hexCandidate) {
    if (hexCandidate.length === 3 || hexCandidate.length === 4) {
      const r = parseInt(hexCandidate[0] + hexCandidate[0], 16);
      const g = parseInt(hexCandidate[1] + hexCandidate[1], 16);
      const b = parseInt(hexCandidate[2] + hexCandidate[2], 16);
      const a =
        hexCandidate.length === 4 ? parseInt(hexCandidate[3] + hexCandidate[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (hexCandidate.length === 6 || hexCandidate.length === 8) {
      const r = parseInt(hexCandidate.slice(0, 2), 16);
      const g = parseInt(hexCandidate.slice(2, 4), 16);
      const b = parseInt(hexCandidate.slice(4, 6), 16);
      const a = hexCandidate.length === 8 ? parseInt(hexCandidate.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }

  // rgb(...) / rgba(...)
  const rgbMatch = s.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
  );
  if (rgbMatch) {
    const r = clamp(Math.round(Number(rgbMatch[1])), 0, 255);
    const g = clamp(Math.round(Number(rgbMatch[2])), 0, 255);
    const b = clamp(Math.round(Number(rgbMatch[3])), 0, 255);
    let a = 1;
    if (rgbMatch[4] !== undefined) {
      const rawA = rgbMatch[4];
      a = rawA.endsWith('%') ? clamp(parseFloat(rawA) / 100, 0, 1) : clamp(parseFloat(rawA), 0, 1);
    }
    return { r, g, b, a };
  }

  // hsl(...) / hsla(...)
  const hslMatch = s.match(
    /^hsla?\(\s*([\d.-]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
  );
  if (hslMatch) {
    const h = ((Number(hslMatch[1]) % 360) + 360) % 360;
    const sat = clamp(Number(hslMatch[2]), 0, 100) / 100;
    const lit = clamp(Number(hslMatch[3]), 0, 100) / 100;
    let a = 1;
    if (hslMatch[4] !== undefined) {
      const rawA = hslMatch[4];
      a = rawA.endsWith('%') ? clamp(parseFloat(rawA) / 100, 0, 1) : clamp(parseFloat(rawA), 0, 1);
    }
    const c = (1 - Math.abs(2 * lit - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lit - c / 2;
    let r1 = 0,
      g1 = 0,
      b1 = 0;
    if (h < 60) [r1, g1, b1] = [c, x, 0];
    else if (h < 120) [r1, g1, b1] = [x, c, 0];
    else if (h < 180) [r1, g1, b1] = [0, c, x];
    else if (h < 240) [r1, g1, b1] = [0, x, c];
    else if (h < 300) [r1, g1, b1] = [x, 0, c];
    else [r1, g1, b1] = [c, 0, x];
    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255),
      a,
    };
  }

  return null;
}

export function rgbaToHsva({ r, g, b, a }: RgbaColor): HsvaColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return { h: Math.round(h), s: Math.round(s), v: Math.round(v), a: clamp(a, 0, 1) };
}

export function hsvaToRgba({ h, s, v, a }: HsvaColor): RgbaColor {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;

  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;

  let r1 = 0,
    g1 = 0,
    b1 = 0;
  if (hn < 60) [r1, g1, b1] = [c, x, 0];
  else if (hn < 120) [r1, g1, b1] = [x, c, 0];
  else if (hn < 180) [r1, g1, b1] = [0, c, x];
  else if (hn < 240) [r1, g1, b1] = [0, x, c];
  else if (hn < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
    a: clamp(a, 0, 1),
  };
}

export function formatHexColor(rgba: RgbaColor, allowOpacity = true): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  const base = `#${toHex(rgba.r)}${toHex(rgba.g)}${toHex(rgba.b)}`;
  if (!allowOpacity || rgba.a >= 0.995) {
    return base;
  }
  return `${base}${toHex(rgba.a * 255)}`;
}

export function formatRgbaCss(rgba: RgbaColor): string {
  const aRounded = Math.round(clamp(rgba.a, 0, 1) * 100) / 100;
  return aRounded >= 1
    ? `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`
    : `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${aRounded})`;
}

export function normalizeColorCompare(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'none' || trimmed === 'transparent') return 'transparent';
  const parsed = parseColorString(trimmed);
  if (!parsed) return trimmed;
  if (parsed.a <= 0.004) return 'transparent';
  return formatHexColor(parsed, true).toUpperCase();
}

export function colorsEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeColorCompare(a);
  const nb = normalizeColorCompare(b);
  if (!na || !nb) return false;
  return na === nb;
}

export function colorToHex6(raw: string | null | undefined, fallback = '#0F172A'): string {
  if (!raw || raw.trim().toLowerCase() === 'transparent') return fallback;
  const parsed = parseColorString(raw);
  if (!parsed) return fallback;
  return formatHexColor(parsed, false).toUpperCase();
}

