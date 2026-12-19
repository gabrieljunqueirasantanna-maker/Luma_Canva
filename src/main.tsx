import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

registerSW({ immediate: false });

if (typeof window !== 'undefined') {
  const prefersReduced = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pickRippleColor = (el: HTMLElement): string => {
    const bg = window.getComputedStyle(el).backgroundColor;
    const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (match) {
      const r = Number(match[1]);
      const g = Number(match[2]);
      const b = Number(match[3]);
      const a = match[4] !== undefined ? Number(match[4]) : 1;
      if (a > 0.25) {
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luma < 0.55 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(15, 23, 42, 0.36)';
      }
    }
    return document.documentElement.classList.contains('dark')
      ? 'rgba(255, 255, 255, 0.45)'
      : 'rgba(37, 99, 235, 0.32)';
  };

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (prefersReduced()) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button, [role="button"]') as HTMLElement | null;
      if (!btn) return;
      if (btn instanceof HTMLButtonElement && btn.disabled) return;
      if (btn.getAttribute('aria-disabled') === 'true') return;

      const rect = btn.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8 || rect.width > 900 || rect.height > 400) return;

      const host = document.createElement('div');
      host.className = 'm4-ripple-host';
      host.style.left = `${rect.left}px`;
      host.style.top = `${rect.top}px`;
      host.style.width = `${rect.width}px`;
      host.style.height = `${rect.height}px`;
      host.style.borderRadius = window.getComputedStyle(btn).borderRadius || '0px';

      const dot = document.createElement('span');
      dot.className = 'm4-ripple-dot';
      const localX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const localY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
      const maxDx = Math.max(localX, rect.width - localX);
      const maxDy = Math.max(localY, rect.height - localY);
      const diameter = Math.max(44, Math.hypot(maxDx, maxDy) * 2.15);

      dot.style.left = `${localX}px`;
      dot.style.top = `${localY}px`;
      dot.style.width = `${diameter}px`;
      dot.style.height = `${diameter}px`;
      dot.style.background = `radial-gradient(circle, ${pickRippleColor(btn)} 0%, transparent 72%)`;

      host.appendChild(dot);
      document.body.appendChild(host);

      window.setTimeout(() => {
        host.remove();
      }, 480);
    },
    { passive: true, capture: true }
  );
}

createRoot(document.getElementById('root')!).render(<App />);
