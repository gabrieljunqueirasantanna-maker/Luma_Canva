import { PaintFill } from '../types/studio';

function escapeXmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeColorToHex(raw: string): string | null {
  const val = raw.trim();
  if (!val || val === 'none' || val === 'transparent' || val.startsWith('url(')) {
    return null;
  }
  if (/^#[0-9a-f]{6}$/i.test(val)) {
    return val.toUpperCase();
  }
  if (/^#[0-9a-f]{8}$/i.test(val)) {
    return val.slice(0, 7).toUpperCase();
  }
  if (/^#[0-9a-f]{3}$/i.test(val)) {
    const r = val[1], g = val[2], b = val[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^#[0-9a-f]{4}$/i.test(val)) {
    const r = val[1], g = val[2], b = val[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (val.toLowerCase() === 'currentcolor') {
    return '#0F172A';
  }
  const rgbMatch = val.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `#${toHex(Number(rgbMatch[1]))}${toHex(Number(rgbMatch[2]))}${toHex(Number(rgbMatch[3]))}`.toUpperCase();
  }
  const named: Record<string, string> = {
    black: '#000000',
    white: '#FFFFFF',
    red: '#EF4444',
    blue: '#2563EB',
    green: '#16A34A',
    yellow: '#EAB308',
    orange: '#EA580C',
    purple: '#7C3AED',
    gray: '#64748B',
    grey: '#64748B',
  };
  return named[val.toLowerCase()] ?? null;
}

export function extractSvgColors(svgMarkup: string): string[] {
  const found = new Set<string>();
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const elements = doc.querySelectorAll('*');

    elements.forEach((el) => {
      const fill = el.getAttribute('fill');
      const stroke = el.getAttribute('stroke');
      const stopColor = el.getAttribute('stop-color');
      const style = el.getAttribute('style');

      for (const candidate of [fill, stroke, stopColor]) {
        if (candidate) {
          const hex = normalizeColorToHex(candidate);
          if (hex) found.add(hex);
        }
      }
      if (style) {
        const matches = style.matchAll(/(?:fill|stroke|stop-color)\s*:\s*([^;]+)/gi);
        for (const m of matches) {
          const hex = normalizeColorToHex(m[1]);
          if (hex) found.add(hex);
        }
      }
    });

    if (found.size === 0) {
      found.add('#0F172A');
    }
  } catch {
    found.add('#0F172A');
  }
  return Array.from(found);
}

function buildSvgPaintDefElement(
  doc: XMLDocument,
  id: string,
  paint: PaintFill,
  vbW: number,
  vbH: number
): Element | null {
  const NS = 'http://www.w3.org/2000/svg';
  if (paint.type === 'gradient') {
    const g = paint.gradient;
    const el = doc.createElementNS(NS, g.kind === 'radial' ? 'radialGradient' : 'linearGradient');
    el.setAttribute('id', id);
    if (g.kind === 'radial') {
      el.setAttribute('cx', '50%');
      el.setAttribute('cy', '50%');
      el.setAttribute('r', '55%');
    } else {
      const rad = ((g.angle - 90) * Math.PI) / 180;
      const x1 = 50 - Math.cos(rad) * 50;
      const y1 = 50 - Math.sin(rad) * 50;
      const x2 = 50 + Math.cos(rad) * 50;
      const y2 = 50 + Math.sin(rad) * 50;
      el.setAttribute('x1', `${x1.toFixed(1)}%`);
      el.setAttribute('y1', `${y1.toFixed(1)}%`);
      el.setAttribute('x2', `${x2.toFixed(1)}%`);
      el.setAttribute('y2', `${y2.toFixed(1)}%`);
    }
    const stops = [...g.stops].sort((a, b) => a.offset - b.offset);
    for (const s of stops) {
      const stop = doc.createElementNS(NS, 'stop');
      stop.setAttribute('offset', `${Math.round(s.offset * 100)}%`);
      stop.setAttribute('stop-color', s.color);
      el.appendChild(stop);
    }
    return el;
  }

  if (paint.type === 'texture' && paint.texture.srcDataUrl) {
    const tex = paint.texture;
    const pat = doc.createElementNS(NS, 'pattern');
    pat.setAttribute('id', id);
    if (tex.fit === 'cover') {
      pat.setAttribute('patternUnits', 'objectBoundingBox');
      pat.setAttribute('width', '1');
      pat.setAttribute('height', '1');
      const img = doc.createElementNS(NS, 'image');
      img.setAttribute('href', tex.srcDataUrl);
      img.setAttribute('width', String(vbW));
      img.setAttribute('height', String(vbH));
      img.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      pat.setAttribute('patternContentUnits', 'objectBoundingBox');
      img.setAttribute('width', '1');
      img.setAttribute('height', '1');
      pat.appendChild(img);
    } else {
      const tileSize = Math.max(16, Math.round(Math.min(vbW, vbH) * 0.45 * (tex.scale || 1)));
      pat.setAttribute('patternUnits', 'userSpaceOnUse');
      pat.setAttribute('width', String(tileSize));
      pat.setAttribute('height', String(tileSize));
      pat.setAttribute('x', String(tex.offsetX || 0));
      pat.setAttribute('y', String(tex.offsetY || 0));
      const img = doc.createElementNS(NS, 'image');
      img.setAttribute('href', tex.srcDataUrl);
      img.setAttribute('width', String(tileSize));
      img.setAttribute('height', String(tileSize));
      img.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      if (tex.opacity !== undefined && tex.opacity < 1) {
        img.setAttribute('opacity', String(tex.opacity));
      }
      pat.appendChild(img);
    }
    return pat;
  }

  return null;
}

export function applySvgRecoloring(
  originalSvgMarkup: string,
  colorMap: Record<string, string>,
  monochromeTint: string | null,
  paintMap?: Record<string, PaintFill>,
  monochromePaint?: PaintFill | null
): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(originalSvgMarkup, 'image/svg+xml');
    const svg = doc.documentElement;
    if (!svg || svg.tagName.toLowerCase() !== 'svg') return originalSvgMarkup;

    if (!svg.getAttribute('xmlns')) {
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    let vbW = 240;
    let vbH = 240;
    const vbAttr = svg.getAttribute('viewBox');
    if (vbAttr) {
      const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        vbW = parts[2];
        vbH = parts[3];
      }
    } else {
      vbW = parseFloat(svg.getAttribute('width') || '240') || 240;
      vbH = parseFloat(svg.getAttribute('height') || '240') || 240;
      svg.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
    }

    // Remove previous injected paint defs to stay idempotent
    svg.querySelectorAll('[data-lumacanvas-paint-def="1"]').forEach((n) => n.remove());

    const NS = 'http://www.w3.org/2000/svg';
    let defsEl = svg.querySelector('defs');
    const defUrlByPaintKey = new Map<string, string>();
    let defCounter = 0;

    const resolvePaintValue = (paint: PaintFill): string => {
      if (paint.type === 'solid') return paint.color;
      const key = JSON.stringify(paint);
      const existing = defUrlByPaintKey.get(key);
      if (existing) return existing;
      if (!defsEl) {
        defsEl = doc.createElementNS(NS, 'defs');
        svg.insertBefore(defsEl, svg.firstChild);
      }
      const defId = `lc-svg-paint-${defCounter++}`;
      const defNode = buildSvgPaintDefElement(doc, defId, paint, vbW, vbH);
      if (defNode) {
        defNode.setAttribute('data-lumacanvas-paint-def', '1');
        defsEl.appendChild(defNode);
        const urlRef = `url(#${defId})`;
        defUrlByPaintKey.set(key, urlRef);
        return urlRef;
      }
      return paint.type === 'gradient'
        ? paint.gradient.stops[0]?.color || '#0F172A'
        : paint.texture.tintColor || '#0F172A';
    };

    const elements = svg.querySelectorAll('*');
    let hadExplicitColor = false;

    const mapValue = (raw: string, allowPaintRef: boolean): string | null => {
      const hex = normalizeColorToHex(raw);
      if (!hex) return null;
      hadExplicitColor = true;
      if (allowPaintRef && monochromePaint) {
        return resolvePaintValue(monochromePaint);
      }
      if (monochromeTint) return monochromeTint;
      if (allowPaintRef && paintMap && paintMap[hex]) {
        return resolvePaintValue(paintMap[hex]);
      }
      return colorMap[hex] ?? raw;
    };

    elements.forEach((el) => {
      for (const attr of ['fill', 'stroke', 'stop-color']) {
        const val = el.getAttribute(attr);
        if (val) {
          const next = mapValue(val, attr !== 'stop-color');
          if (next) el.setAttribute(attr, next);
        }
      }
      const style = el.getAttribute('style');
      if (style) {
        const updatedStyle = style.replace(/(fill|stroke|stop-color)\s*:\s*([^;]+)/gi, (full, prop, val) => {
          const next = mapValue(val, prop.toLowerCase() !== 'stop-color');
          return next ? `${prop}: ${next}` : full;
        });
        el.setAttribute('style', updatedStyle);
      }
    });

    const rootFill = svg.getAttribute('fill');
    const rootStroke = svg.getAttribute('stroke');
    const fallbackPaint =
      monochromePaint
        ? resolvePaintValue(monochromePaint)
        : monochromeTint ??
          (paintMap?.['#0F172A'] ? resolvePaintValue(paintMap['#0F172A']) : undefined) ??
          colorMap['#0F172A'] ??
          '#0F172A';

    if (rootFill === 'currentColor' || (!hadExplicitColor && !rootFill && !rootStroke)) {
      svg.setAttribute('fill', fallbackPaint);
    }
    if (rootStroke === 'currentColor') {
      svg.setAttribute('stroke', fallbackPaint);
    }

    // Ensure non-empty title-safe serialization
    return new XMLSerializer().serializeToString(svg).replace(/xlink:href=/g, 'href=') || escapeXmlAttr('');
  } catch {
    return originalSvgMarkup;
  }
}

export function ensureSvgStretchMarkup(svgMarkup: string): string {
  return svgMarkup.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let nextAttrs = attrs.replace(/\s+preserveAspectRatio\s*=\s*(['"])[^'"]*\1/gi, '');
    if (!/\bviewBox\s*=/i.test(nextAttrs)) {
      const wMatch = nextAttrs.match(/\bwidth\s*=\s*(['"])\s*([\d.]+)(?:px)?\s*\1/i);
      const hMatch = nextAttrs.match(/\bheight\s*=\s*(['"])\s*([\d.]+)(?:px)?\s*\1/i);
      if (wMatch && hMatch) {
        const vw = parseFloat(wMatch[2]);
        const vh = parseFloat(hMatch[2]);
        if (vw > 0 && vh > 0) {
          nextAttrs += ` viewBox="0 0 ${vw} ${vh}"`;
        }
      }
    }
    return `<svg${nextAttrs} preserveAspectRatio="none">`;
  });
}

export function svgMarkupToDataUrl(svgMarkup: string, stretchToFill = false): string {
  const normalized = stretchToFill ? ensureSvgStretchMarkup(svgMarkup) : svgMarkup;
  const encoded = encodeURIComponent(normalized)
    .replace(/'/g, '%27')
    .replace(/"/g, '%22');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

export function getSvgDimensions(svgMarkup: string): { width: number; height: number } {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const svg = doc.documentElement;
    const vb = svg.getAttribute('viewBox');
    if (vb) {
      const parts = vb.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        return { width: parts[2], height: parts[3] };
      }
    }
    const w = parseFloat(svg.getAttribute('width') || '240');
    const h = parseFloat(svg.getAttribute('height') || '240');
    if (w > 0 && h > 0) return { width: w, height: h };
  } catch {
    // ignore
  }
  return { width: 240, height: 240 };
}
