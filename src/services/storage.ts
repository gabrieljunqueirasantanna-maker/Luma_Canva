import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { DEFAULT_PALETTES } from '../data/palettes';
import {
  CustomBrushPreset,
  CustomFontRecord,
  DesignDocument,
  SavedPalette,
  TemplatePreset,
} from '../types/studio';

export interface StoredMediaRecord {
  id: string;
  mimeType: string;
  blob: Blob;
  durationSec?: number;
  width?: number;
  height?: number;
  updatedAt: number;
}

interface LumaCanvasDB extends DBSchema {
  projects: {
    key: string;
    value: DesignDocument;
    indexes: { 'by-updated': number };
  };
  customTemplates: {
    key: string;
    value: TemplatePreset;
  };
  customFonts: {
    key: string;
    value: CustomFontRecord;
  };
  palettes: {
    key: string;
    value: SavedPalette;
  };
  customBrushes: {
    key: string;
    value: CustomBrushPreset;
  };
  mediaBlobs: {
    key: string;
    value: StoredMediaRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<LumaCanvasDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<LumaCanvasDB>('lumacanvas-studio-db', 3, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
          projectStore.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('customTemplates')) {
          db.createObjectStore('customTemplates', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('customFonts')) {
          db.createObjectStore('customFonts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('palettes')) {
          db.createObjectStore('palettes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('customBrushes')) {
          db.createObjectStore('customBrushes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('mediaBlobs')) {
          db.createObjectStore('mediaBlobs', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function listProjects(): Promise<DesignDocument[]> {
  try {
    const db = await getDb();
    const all = await db.getAll('projects');
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveProject(doc: DesignDocument): Promise<void> {
  try {
    const db = await getDb();
    await db.put('projects', doc);
  } catch (err) {
    console.warn('Failed to save project locally:', err);
  }
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('projects', id);
}

export async function listCustomTemplates(): Promise<TemplatePreset[]> {
  try {
    const db = await getDb();
    return await db.getAll('customTemplates');
  } catch {
    return [];
  }
}

export async function saveCustomTemplate(tpl: TemplatePreset): Promise<void> {
  const db = await getDb();
  await db.put('customTemplates', tpl);
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('customTemplates', id);
}

export async function listCustomFonts(): Promise<CustomFontRecord[]> {
  try {
    const db = await getDb();
    const fonts = await db.getAll('customFonts');
    return fonts.sort((a, b) => b.addedAt - a.addedAt);
  } catch {
    return [];
  }
}

export async function saveCustomFont(font: CustomFontRecord): Promise<void> {
  const db = await getDb();
  await db.put('customFonts', font);
}

export async function deleteCustomFont(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('customFonts', id);
}

export async function listPalettes(): Promise<SavedPalette[]> {
  try {
    const db = await getDb();
    const existing = await db.getAll('palettes');
    if (existing.length === 0) {
      for (const p of DEFAULT_PALETTES) {
        await db.put('palettes', p);
      }
      return DEFAULT_PALETTES;
    }
    return existing;
  } catch {
    return DEFAULT_PALETTES;
  }
}

export async function savePalette(palette: SavedPalette): Promise<void> {
  const db = await getDb();
  await db.put('palettes', palette);
}

export async function deletePalette(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('palettes', id);
}

export async function listCustomBrushes(): Promise<CustomBrushPreset[]> {
  try {
    const db = await getDb();
    return await db.getAll('customBrushes');
  } catch {
    return [];
  }
}

export async function saveCustomBrush(brush: CustomBrushPreset): Promise<void> {
  const db = await getDb();
  await db.put('customBrushes', brush);
}

export async function deleteCustomBrush(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('customBrushes', id);
}

const memoryMediaFallback = new Map<string, StoredMediaRecord>();

export async function saveMediaBlob(record: StoredMediaRecord): Promise<void> {
  memoryMediaFallback.set(record.id, record);
  try {
    const db = await getDb();
    await db.put('mediaBlobs', record);
  } catch (err) {
    console.warn('Failed to persist media blob in IndexedDB:', err);
  }
}

export async function getMediaBlob(id: string): Promise<StoredMediaRecord | null> {
  const mem = memoryMediaFallback.get(id);
  if (mem) return mem;
  try {
    const db = await getDb();
    const rec = await db.get('mediaBlobs', id);
    if (rec) {
      memoryMediaFallback.set(id, rec);
      return rec;
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(id: string): Promise<void> {
  memoryMediaFallback.delete(id);
  try {
    const db = await getDb();
    await db.delete('mediaBlobs', id);
  } catch {
    // ignore cleanup error
  }
}
