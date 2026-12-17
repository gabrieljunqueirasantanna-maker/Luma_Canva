import { DrawToolSettings, GridOverlayMode } from '../components/CanvasViewport';
import {
  DesignDocument,
  ExpertBrushSettings,
  ExpertToolId,
  StudioMode,
  StudioTab,
  SymmetryRulerConfig,
} from '../types/studio';

const SESSION_DOC_KEY = 'lumacanvas_session_doc_v1';
const SESSION_UI_KEY = 'lumacanvas_session_ui_v1';
const SESSION_VIEW_KEY = 'lumacanvas_session_view_v1';
const SESSION_DRAFTS_KEY = 'lumacanvas_session_drafts_v1';

export type ActiveEditorKind =
  | 'image'
  | 'svg'
  | 'frame'
  | 'text'
  | 'shape'
  | 'crop'
  | 'cutout'
  | 'animate';

export interface SessionUiState {
  docId: string;
  viewScreen?: 'home' | 'editor';
  hasOpenedEditor?: boolean;
  studioMode?: StudioMode;
  expertTool?: ExpertToolId;
  expertBrush?: ExpertBrushSettings;
  expertRuler?: SymmetryRulerConfig;
  expertPanel?: 'none' | 'tools' | 'brush' | 'color' | 'layers' | 'adjust' | 'rulers';
  activeTab: StudioTab | null;
  mobileSheet: StudioTab | 'inspector' | null;
  selectedLayerIds: string[];
  multiSelectMode: boolean;
  activeEditor: { kind: ActiveEditorKind; layerId: string } | null;
  showExport: boolean;
  showProjectsHub: boolean;
  nudgeOpen: boolean;
  nudgeStep: 1 | 10;
  drawSettings: DrawToolSettings;
  activeBrushLayerId: string | null;
}

export interface SessionViewState {
  docId: string;
  width: number;
  height: number;
  zoom: number;
  pan: { x: number; y: number };
  gridMode: GridOverlayMode;
  showRulers: boolean;
  canvasRotation?: number;
  lastCanvasRotation?: number;
  canvasRotationEnabled?: boolean;
}

export function loadSessionDocument(): DesignDocument | null {
  try {
    const raw = localStorage.getItem(SESSION_DOC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DesignDocument;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.width === 'number' &&
      typeof parsed.height === 'number' &&
      Array.isArray(parsed.layers)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSessionDocument(doc: DesignDocument): void {
  try {
    const serialized = JSON.stringify(doc);
    if (serialized.length <= 2_600_000) {
      localStorage.setItem(SESSION_DOC_KEY, serialized);
      return;
    }
    // Strip heavy thumbnail snapshot first to stay under localStorage quota
    const compact: DesignDocument = { ...doc, thumbnailDataUrl: undefined };
    const compactSerialized = JSON.stringify(compact);
    if (compactSerialized.length <= 3_500_000) {
      localStorage.setItem(SESSION_DOC_KEY, compactSerialized);
    }
  } catch {
    // Gracefully ignore storage quota / private-browsing restrictions
  }
}

export function loadSessionUi(): SessionUiState | null {
  try {
    const raw = localStorage.getItem(SESSION_UI_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionUiState;
    if (!parsed || typeof parsed.docId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSessionUi(state: SessionUiState): void {
  try {
    localStorage.setItem(SESSION_UI_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function loadSessionView(): SessionViewState | null {
  try {
    const raw = localStorage.getItem(SESSION_VIEW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionViewState;
    if (
      !parsed ||
      typeof parsed.docId !== 'string' ||
      typeof parsed.zoom !== 'number' ||
      !parsed.pan
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSessionView(view: SessionViewState): void {
  try {
    localStorage.setItem(SESSION_VIEW_KEY, JSON.stringify(view));
  } catch {
    // ignore storage errors
  }
}

function readDraftMap(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(SESSION_DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeDraftMap(map: Record<string, unknown>): void {
  try {
    const serialized = JSON.stringify(map);
    if (serialized.length <= 2_400_000) {
      localStorage.setItem(SESSION_DRAFTS_KEY, serialized);
    }
  } catch {
    // ignore quota errors
  }
}

export function loadEditorDraft<T>(key: string): T | null {
  const map = readDraftMap();
  const entry = map[key];
  return entry !== undefined ? (entry as T) : null;
}

export function saveEditorDraft<T>(key: string, draft: T): void {
  const map = readDraftMap();
  // Keep draft store focused by keeping only up to 4 most recent editor drafts
  const keys = Object.keys(map);
  if (!Object.prototype.hasOwnProperty.call(map, key) && keys.length >= 4) {
    delete map[keys[0]];
  }
  map[key] = draft;
  writeDraftMap(map);
}

export function clearEditorDraft(key: string): void {
  const map = readDraftMap();
  if (Object.prototype.hasOwnProperty.call(map, key)) {
    delete map[key];
    writeDraftMap(map);
  }
}
