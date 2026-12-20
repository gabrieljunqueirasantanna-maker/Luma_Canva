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

export interface PickedFileItem {
  name: string;
  mimeType: string;
  size: number;
  path: string;
  uri: string;
}

export interface PickFilesOptions {
  /** Allow selecting multiple assets at once. Defaults to true. */
  multiple?: boolean;
  /** Optional MIME type filter list passed to Android EXTRA_MIME_TYPES. */
  mimeTypes?: string[];
}

export interface PickFilesResult {
  cancelled: boolean;
  files: PickedFileItem[];
}

export interface DocumentSaverPlugin {
  saveFile(options: SaveDocumentOptions): Promise<SaveDocumentResult>;
  pickFiles(options?: PickFilesOptions): Promise<PickFilesResult>;
  deleteTempFiles(options: { paths: string[] }): Promise<void>;
}

export declare const DocumentSaver: DocumentSaverPlugin;
