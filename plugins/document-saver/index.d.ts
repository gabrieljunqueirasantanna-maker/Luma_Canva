export type DocumentSaverInitialFolder = 'downloads' | 'documents' | 'pictures' | 'movies';

export interface SaveDocumentOptions {
  /** Local file://, content://, _capacitor_file_, or absolute path in app cache. */
  path: string;
  /** Suggested filename including extension shown in the system Save As picker. */
  filename: string;
  /** Exact MIME type (e.g. image/png, application/pdf, video/mp4). */
  mimeType: string;
  /** Optional starting folder hint for the Android file picker. */
  initialFolder?: DocumentSaverInitialFolder;
}

export interface SaveDocumentResult {
  saved: boolean;
  cancelled: boolean;
  uri?: string;
  displayName?: string;
  locationLabel?: string;
  provider?: string;
}

export interface DocumentSaverPlugin {
  saveFile(options: SaveDocumentOptions): Promise<SaveDocumentResult>;
}

export declare const DocumentSaver: DocumentSaverPlugin;
