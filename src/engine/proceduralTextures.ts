export type ProceduralTextureStyle =
  | 'spray-paint'
  | 'paint-splatter'
  | 'watercolor-wash'
  | 'brush-stroke'
  | 'halftone-burst'
  | 'organic-blob';

export const PROCEDURAL_TEXTURE_STYLES: Array<{
  id: ProceduralTextureStyle;
  label: string;
}> = [
  { id: 'spray-paint', label: 'Spray Paint' },
  { id: 'paint-splatter', label: 'Splatter' },
  { id: 'watercolor-wash', label: 'Watercolor' },
  { id: 'brush-stroke', label: 'Brush Stroke' },
  { id: 'halftone-burst', label: 'Halftone' },
  { id: 'organic-blob', label: 'Organic Blob' },
];

function createRng(seed: number): () => number {
  let state = (seed >>> 0) || 1337;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function fmt(n: number): string {
  return n.toFixed(1);
}

function makeOrganicLobePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  points: number,
  wobble: number,
  rng: () => number
): string {
  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const scale = 1 + (rng() - 0.5) * wobble;
    coords.push({
      x: cx + Math.cos(angle) * rx * scale,
      y: cy + Math.sin(angle) * ry * scale,
    });
  }
  const n = coords.length;
  let d = `M ${fmt((coords[n - 1].x + coords[0].x) / 2)} ${fmt((coords[n - 1].y + coords[0].y) / 2)}`;
  for (let i = 0; i < n; i++) {
    const curr = coords[i];
    const next = coords[(i + 1) % n];
    const mx = (curr.x + next.x) / 2;
    const my = (curr.y + next.y) / 2;
    d += ` Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(mx)} ${fmt(my)}`;
  }
  return d + ' Z';
}

export function generateProceduralTextureSvg(
  style: ProceduralTextureStyle,
  primaryColor: string,
  secondaryColor: string,
  seed: number
): string {
  const rng = createRng(seed);
  const c1 = primaryColor || '#EC4899';
  const c2 = secondaryColor || '#4F46E5';

  if (style === 'spray-paint') {
    const parts: string[] = [];
    // Soft aerosol cloud backdrop lobes
    for (let i = 0; i < 4; i++) {
      const cx = 290 + (rng() - 0.5) * 90;
      const cy = 270 + (rng() - 0.5) * 80;
      const r = 85 + rng() * 65;
      const col = i % 2 === 0 ? c1 : c2;
      const op = (0.14 + rng() * 0.14).toFixed(2);
      parts.push(`<path d="${makeOrganicLobePath(cx, cy, r, r * (0.75 + rng() * 0.4), 14, 0.48, rng)}" fill="${col}" fill-opacity="${op}"/>`);
    }
    // Dense central spray mist particles
    for (let i = 0; i < 240; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.72) * 235;
      const x = 300 + Math.cos(angle) * dist;
      const y = 275 + Math.sin(angle) * dist * 0.88;
      if (x < 12 || x > 588 || y < 12 || y > 588) continue;
      const r = dist < 95 ? 1.5 + rng() * 5.2 : 0.9 + rng() * 3.1;
      const col = rng() < 0.72 ? c1 : c2;
      const op = dist < 90 ? 0.55 + rng() * 0.45 : 0.25 + rng() * 0.55;
      parts.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${col}" fill-opacity="${op.toFixed(2)}"/>`);
    }
    // Aerosol paint drips running down
    for (let i = 0; i < 6; i++) {
      const dx = 185 + rng() * 230;
      const startY = 275 + rng() * 75;
      const len = 65 + rng() * 165;
      const w = 2.8 + rng() * 5.5;
      const col = i % 3 === 0 ? c2 : c1;
      parts.push(
        `<path d="M ${fmt(dx - w / 2)} ${fmt(startY)} L ${fmt(dx + w / 2)} ${fmt(startY)} L ${fmt(dx + w * 0.35)} ${fmt(startY + len)} A ${fmt(w * 0.7)} ${fmt(w * 0.7)} 0 1 1 ${fmt(dx - w * 0.35)} ${fmt(startY + len)} Z" fill="${col}" fill-opacity="0.88"/>`
      );
      parts.push(`<circle cx="${fmt(dx)}" cy="${fmt(startY + len + w * 0.4)}" r="${fmt(w * 0.85)}" fill="${col}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" fill="none">${parts.join('')}</svg>`;
  }

  if (style === 'paint-splatter') {
    const parts: string[] = [];
    // Secondary accent under-splash
    parts.push(`<path d="${makeOrganicLobePath(312, 294, 155, 138, 18, 0.72, rng)}" fill="${c2}" fill-opacity="0.32"/>`);
    // Jagged primary splash core
    const arms = 20;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      const spike = i % 2 === 0 ? 145 + rng() * 85 : 58 + rng() * 44;
      pts.push({ x: 300 + Math.cos(a) * spike, y: 290 + Math.sin(a) * spike });
    }
    let coreD = `M ${fmt((pts[arms - 1].x + pts[0].x) / 2)} ${fmt((pts[arms - 1].y + pts[0].y) / 2)}`;
    for (let i = 0; i < arms; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % arms];
      coreD += ` Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt((curr.x + next.x) / 2)} ${fmt((curr.y + next.y) / 2)}`;
    }
    parts.push(`<path d="${coreD} Z" fill="${c1}"/>`);

    // Satellite droplets & streak flicks
    for (let i = 0; i < 36; i++) {
      const a = rng() * Math.PI * 2;
      const dist = 125 + rng() * 145;
      const x = 300 + Math.cos(a) * dist;
      const y = 290 + Math.sin(a) * dist;
      const r = 3 + rng() * 13;
      const col = rng() < 0.78 ? c1 : c2;
      if (rng() < 0.35) {
        const stretch = r * 2.4;
        const x2 = x + Math.cos(a) * stretch;
        const y2 = y + Math.sin(a) * stretch;
        parts.push(`<path d="M ${fmt(x)} ${fmt(y)} L ${fmt(x2)} ${fmt(y2)}" stroke="${col}" stroke-width="${fmt(r * 0.8)}" stroke-linecap="round"/>`);
      } else {
        parts.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${col}" fill-opacity="${(0.75 + rng() * 0.25).toFixed(2)}"/>`);
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" fill="none">${parts.join('')}</svg>`;
  }

  if (style === 'watercolor-wash') {
    const parts: string[] = [];
    const layers = 7;
    for (let i = 0; i < layers; i++) {
      const cx = 240 + (rng() - 0.5) * 160 + (i - 3) * 18;
      const cy = 225 + (rng() - 0.5) * 110;
      const rx = 115 + rng() * 95;
      const ry = 75 + rng() * 70;
      const col = i % 2 === 0 ? c1 : c2;
      const d = makeOrganicLobePath(cx, cy, rx, ry, 16, 0.36, rng);
      parts.push(`<path d="${d}" fill="${col}" fill-opacity="${(0.18 + rng() * 0.16).toFixed(2)}"/>`);
      if (i % 2 === 0) {
        parts.push(`<path d="${d}" stroke="${col}" stroke-opacity="0.22" stroke-width="2.5"/>`);
      }
    }
    for (let i = 0; i < 22; i++) {
      const x = 60 + rng() * 480;
      const y = 55 + rng() * 340;
      const r = 1.8 + rng() * 5.5;
      parts.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${i % 2 === 0 ? c1 : c2}" fill-opacity="${(0.2 + rng() * 0.35).toFixed(2)}"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450" fill="none">${parts.join('')}</svg>`;
  }

  if (style === 'brush-stroke') {
    const parts: string[] = [];
    // Secondary under-swipe
    parts.push(
      `<path d="M 38 ${fmt(126 + (rng() - 0.5) * 24)} Q 290 ${fmt(74 + (rng() - 0.5) * 32)} 602 ${fmt(118 + (rng() - 0.5) * 24)} L 584 ${fmt(162 + (rng() - 0.5) * 20)} Q 310 ${fmt(126 + (rng() - 0.5) * 28)} 54 ${fmt(164 + (rng() - 0.5) * 20)} Z" fill="${c2}" fill-opacity="0.34"/>`
    );
    // Dry-brush layered ribbons
    for (let i = 0; i < 9; i++) {
      const yBase = 62 + i * 14 + (rng() - 0.5) * 8;
      const xStart = 24 + rng() * 48;
      const xEnd = 560 + rng() * 58;
      const arch = (rng() - 0.5) * 42;
      const sw = 7 + rng() * 16;
      const op = 0.58 + rng() * 0.42;
      parts.push(
        `<path d="M ${fmt(xStart)} ${fmt(yBase)} Q ${fmt((xStart + xEnd) / 2)} ${fmt(yBase + arch)} ${fmt(xEnd)} ${fmt(yBase + (rng() - 0.5) * 18)}" stroke="${c1}" stroke-opacity="${op.toFixed(2)}" stroke-width="${fmt(sw)}" stroke-linecap="round"/>`
      );
    }
    // Bristle flicks at stroke edges
    for (let i = 0; i < 18; i++) {
      const fromRight = i % 2 === 0;
      const x1 = fromRight ? 540 + rng() * 68 : 20 + rng() * 56;
      const y1 = 55 + rng() * 130;
      const dx = (fromRight ? 1 : -1) * (12 + rng() * 26);
      parts.push(
        `<path d="M ${fmt(x1)} ${fmt(y1)} L ${fmt(x1 + dx)} ${fmt(y1 + (rng() - 0.5) * 10)}" stroke="${rng() < 0.8 ? c1 : c2}" stroke-width="${fmt(1.5 + rng() * 3)}" stroke-linecap="round"/>`
      );
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 240" fill="none">${parts.join('')}</svg>`;
  }

  if (style === 'halftone-burst') {
    const parts: string[] = [];
    // Soft radial backing glow
    parts.push(`<circle cx="250" cy="250" r="205" fill="${c2}" fill-opacity="0.16"/>`);
    const grid = 15;
    const step = 420 / grid;
    for (let gx = 0; gx <= grid; gx++) {
      for (let gy = 0; gy <= grid; gy++) {
        const x = 40 + gx * step;
        const y = 40 + gy * step;
        const dist = Math.hypot(x - 250, y - 250);
        if (dist > 225) continue;
        const norm = 1 - dist / 225;
        const r = Math.max(1.2, norm * 12.5 * (0.85 + rng() * 0.3));
        const col = dist < 115 ? c1 : c2;
        parts.push(`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${col}" fill-opacity="${(0.45 + norm * 0.55).toFixed(2)}"/>`);
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" fill="none">${parts.join('')}</svg>`;
  }

  // organic-blob
  const d1 = makeOrganicLobePath(250, 250, 178, 156, 10, 0.42, rng);
  const d2 = makeOrganicLobePath(268, 236, 134, 122, 10, 0.36, rng);
  const d3 = makeOrganicLobePath(244, 254, 192, 168, 12, 0.35, rng);
  const specks: string[] = [];
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 145 + rng() * 82;
    specks.push(`<circle cx="${fmt(250 + Math.cos(a) * dist)}" cy="${fmt(250 + Math.sin(a) * dist)}" r="${fmt(3 + rng() * 7)}" fill="${i % 2 === 0 ? c1 : c2}" fill-opacity="0.72"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" fill="none"><path d="${d1}" fill="${c1}" fill-opacity="0.28"/><path d="${d2}" fill="${c2}" fill-opacity="0.48"/><path d="${d3}" stroke="${c1}" stroke-width="5" stroke-dasharray="12 10"/>${specks.join('')}</svg>`;
}

export type OfflineSurfaceTextureId =
  | 'paper-grain'
  | 'halftone-pop'
  | 'spray-mist'
  | 'watercolor-wash'
  | 'terrazzo'
  | 'linen-weave'
  | 'concrete-grit'
  | 'risograph-stripes'
  | 'zine-newsprint'
  | 'brushed-ink'
  | 'confetti-fleck'
  | 'grid-graph';

export interface OfflineSurfaceTexturePreset {
  id: OfflineSurfaceTextureId;
  label: string;
  fg: string;
  bg: string;
}

export const OFFLINE_SURFACE_TEXTURES: OfflineSurfaceTexturePreset[] = [
  { id: 'paper-grain', label: 'Paper Grain', fg: '#1C1917', bg: '#FAF7F0' },
  { id: 'halftone-pop', label: 'Halftone Pop', fg: '#EC4899', bg: '#FFF1F2' },
  { id: 'spray-mist', label: 'Spray Mist', fg: '#18181B', bg: '#F4F4F5' },
  { id: 'watercolor-wash', label: 'Watercolor', fg: '#0284C7', bg: '#E0F2FE' },
  { id: 'terrazzo', label: 'Terrazzo', fg: '#EA580C', bg: '#FEF3C7' },
  { id: 'linen-weave', label: 'Linen Weave', fg: '#475569', bg: '#F8FAFC' },
  { id: 'concrete-grit', label: 'Concrete', fg: '#334155', bg: '#CBD5E1' },
  { id: 'risograph-stripes', label: 'Riso Stripes', fg: '#DC2626', bg: '#FEF2F2' },
  { id: 'zine-newsprint', label: 'Zine Print', fg: '#09090B', bg: '#E4E4E7' },
  { id: 'brushed-ink', label: 'Brushed Ink', fg: '#0F172A', bg: '#F1F5F9' },
  { id: 'confetti-fleck', label: 'Fleck Pop', fg: '#7C3AED', bg: '#FEF9C3' },
  { id: 'grid-graph', label: 'Blueprint Grid', fg: '#2563EB', bg: '#EFF6FF' },
];

export function generateSurfaceTextureDataUrl(
  presetId: OfflineSurfaceTextureId,
  fgColor?: string,
  bgColor?: string
): string {
  const preset = OFFLINE_SURFACE_TEXTURES.find((t) => t.id === presetId) ?? OFFLINE_SURFACE_TEXTURES[0];
  const fg = fgColor || preset.fg;
  const bg = bgColor || preset.bg;
  const rng = createRng(presetId.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const size = 240;
  let body = `<rect width="${size}" height="${size}" fill="${bg}"/>`;

  if (presetId === 'paper-grain' || presetId === 'concrete-grit') {
    const count = presetId === 'concrete-grit' ? 220 : 180;
    for (let i = 0; i < count; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = presetId === 'concrete-grit' ? 0.8 + rng() * 2.4 : 0.6 + rng() * 1.6;
      const op = (0.06 + rng() * (presetId === 'concrete-grit' ? 0.24 : 0.14)).toFixed(2);
      body += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${fg}" fill-opacity="${op}"/>`;
    }
    if (presetId === 'paper-grain') {
      for (let i = 0; i < 36; i++) {
        const x1 = rng() * size;
        const y1 = rng() * size;
        const len = 8 + rng() * 20;
        const ang = rng() * Math.PI * 2;
        body += `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x1 + Math.cos(ang) * len)}" y2="${fmt(y1 + Math.sin(ang) * len)}" stroke="${fg}" stroke-opacity="0.08" stroke-width="0.9"/>`;
      }
    }
  } else if (presetId === 'halftone-pop' || presetId === 'zine-newsprint') {
    const step = presetId === 'zine-newsprint' ? 16 : 20;
    for (let y = step / 2; y < size; y += step) {
      const rowOffset = Math.floor(y / step) % 2 === 0 ? 0 : step / 2;
      for (let x = step / 2; x < size + step; x += step) {
        const px = (x + rowOffset) % size;
        const r = presetId === 'zine-newsprint' ? 2.6 : 4.2 + Math.sin((x + y) * 0.04) * 1.8;
        body += `<circle cx="${fmt(px)}" cy="${fmt(y)}" r="${fmt(Math.max(1.5, r))}" fill="${fg}" fill-opacity="${presetId === 'zine-newsprint' ? '0.28' : '0.42'}"/>`;
      }
    }
  } else if (presetId === 'spray-mist') {
    for (let i = 0; i < 240; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 0.7 + Math.pow(rng(), 2) * 4.5;
      body += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="${fg}" fill-opacity="${(0.14 + rng() * 0.42).toFixed(2)}"/>`;
    }
  } else if (presetId === 'watercolor-wash') {
    for (let i = 0; i < 9; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const rx = 45 + rng() * 60;
      const ry = 35 + rng() * 55;
      body += `<path d="${makeOrganicLobePath(cx, cy, rx, ry, 12, 0.36, rng)}" fill="${fg}" fill-opacity="${(0.12 + rng() * 0.14).toFixed(2)}"/>`;
    }
  } else if (presetId === 'terrazzo' || presetId === 'confetti-fleck') {
    const palette = [fg, '#0D9488', '#F59E0B', '#18181B', '#EC4899'];
    for (let i = 0; i < 34; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const rad = 5 + rng() * 14;
      const sides = presetId === 'terrazzo' ? 3 + Math.floor(rng() * 3) : 4;
      const pts: string[] = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + rng() * 0.6;
        const rr = rad * (0.65 + rng() * 0.55);
        pts.push(`${fmt(cx + Math.cos(a) * rr)},${fmt(cy + Math.sin(a) * rr)}`);
      }
      body += `<polygon points="${pts.join(' ')}" fill="${palette[i % palette.length]}" fill-opacity="0.78"/>`;
    }
  } else if (presetId === 'linen-weave') {
    for (let p = 0; p < size; p += 12) {
      body += `<line x1="0" y1="${p}" x2="${size}" y2="${p}" stroke="${fg}" stroke-opacity="0.16" stroke-width="2"/>`;
      body += `<line x1="${p}" y1="0" x2="${p}" y2="${size}" stroke="${fg}" stroke-opacity="0.12" stroke-width="2"/>`;
    }
  } else if (presetId === 'risograph-stripes') {
    for (let d = -size; d < size * 2; d += 22) {
      body += `<line x1="${d}" y1="0" x2="${d + size}" y2="${size}" stroke="${fg}" stroke-opacity="0.34" stroke-width="9"/>`;
    }
  } else if (presetId === 'brushed-ink') {
    for (let i = 0; i < 14; i++) {
      const y = (i / 14) * size + (rng() - 0.5) * 14;
      const sw = 4 + rng() * 14;
      body += `<path d="M -10 ${fmt(y)} Q ${size / 2} ${fmt(y + (rng() - 0.5) * 26)} ${size + 10} ${fmt(y + (rng() - 0.5) * 18)}" stroke="${fg}" stroke-opacity="${(0.16 + rng() * 0.3).toFixed(2)}" stroke-width="${fmt(sw)}" stroke-linecap="round"/>`;
    }
  } else if (presetId === 'grid-graph') {
    for (let p = 0; p <= size; p += 24) {
      const major = p % 72 === 0;
      body += `<line x1="0" y1="${p}" x2="${size}" y2="${p}" stroke="${fg}" stroke-opacity="${major ? '0.36' : '0.16'}" stroke-width="${major ? '1.5' : '1'}"/>`;
      body += `<line x1="${p}" y1="0" x2="${p}" y2="${size}" stroke="${fg}" stroke-opacity="${major ? '0.36' : '0.16'}" stroke-width="${major ? '1.5' : '1'}"/>`;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/"/g, '%22')}`;
}

