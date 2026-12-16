import { LayerItem, TemplatePreset } from '../types/studio';
import { fitTextLayerHeight } from '../engine/canvasRenderer';
import { cloneLayerWithFreshIds } from '../engine/groupUtils';
import { ACTIVISM_TEMPLATES } from './templatesActivism';
import { CREATIVE_TEMPLATES } from './templatesCreative';

export interface CanvasSizePreset {
  id: string;
  label: string;
  width: number;
  height: number;
  category: TemplatePreset['category'];
}

export const CANVAS_SIZE_PRESETS: CanvasSizePreset[] = [
  { id: 'square', label: 'Social Post (1:1)', width: 1080, height: 1080, category: 'Social' },
  { id: 'story', label: 'Mobile Story (9:16)', width: 1080, height: 1920, category: 'Stories' },
  { id: 'thumb', label: 'Video Thumbnail (16:9)', width: 1280, height: 720, category: 'Thumbnails' },
  { id: 'poster', label: 'Poster Flyer (A4)', width: 1240, height: 1754, category: 'Posters' },
  { id: 'slide', label: 'Presentation Slide (16:9)', width: 1920, height: 1080, category: 'Slides' },
  { id: 'card', label: 'Business Card', width: 1050, height: 600, category: 'Cards' },
];

export const BUILTIN_TEMPLATES: TemplatePreset[] = [
  ...ACTIVISM_TEMPLATES,
  ...CREATIVE_TEMPLATES,
];

function normalizeClonedLayer(layer: LayerItem): LayerItem {
  if (layer.type === 'text') {
    return fitTextLayerHeight(layer);
  }
  if (layer.type === 'group') {
    return {
      ...layer,
      children: layer.children.map(normalizeClonedLayer),
    };
  }
  return layer;
}

export function cloneTemplateLayers(layers: LayerItem[]): LayerItem[] {
  return layers.map((layer) => normalizeClonedLayer(cloneLayerWithFreshIds(layer)));
}
