import { ChartKind, ChartLayer } from '../types/studio';

export const DEFAULT_CHART_PALETTE = ['#2563EB', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];

export function createChartLayer(
  chartKind: ChartKind,
  docWidth: number,
  docHeight: number
): ChartLayer {
  const width = Math.max(260, Math.round(Math.min(docWidth * 0.62, 560)));
  const height = Math.max(200, Math.round(chartKind === 'donut' ? width * 0.82 : width * 0.68));
  const ts = Date.now();

  const items =
    chartKind === 'donut'
      ? [
          { id: `ci-${ts}-1`, label: 'Design', value: 42, color: '#2563EB' },
          { id: `ci-${ts}-2`, label: 'Video', value: 28, color: '#0EA5E9' },
          { id: `ci-${ts}-3`, label: 'Audio', value: 18, color: '#10B981' },
          { id: `ci-${ts}-4`, label: 'Print', value: 12, color: '#F59E0B' },
        ]
      : [
          { id: `ci-${ts}-1`, label: 'Q1', value: 45, color: '#2563EB' },
          { id: `ci-${ts}-2`, label: 'Q2', value: 68, color: '#0EA5E9' },
          { id: `ci-${ts}-3`, label: 'Q3', value: 54, color: '#10B981' },
          { id: `ci-${ts}-4`, label: 'Q4', value: 89, color: '#F59E0B' },
        ];

  const label =
    chartKind === 'bar' ? 'Bar Chart' : chartKind === 'line' ? 'Line Chart' : 'Donut Chart';

  return {
    id: `layer-chart-${ts}-${Math.random().toString(36).slice(2, 5)}`,
    name: label,
    type: 'chart',
    chartKind,
    title: label,
    items,
    showLabels: true,
    showValues: true,
    showGrid: chartKind !== 'donut',
    textColor: '#0F172A',
    fontFamily: 'Plus Jakarta Sans',
    backgroundColor: '#FFFFFF',
    x: Math.round((docWidth - width) / 2),
    y: Math.round((docHeight - height) / 2),
    width,
    height,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
  };
}
