package app.lumacanvas.documentsaver;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Modern Android Storage Access Framework (SAF) file saver.
 * Uses ACTION_CREATE_DOCUMENT so users always confirm the folder & filename
 * in Android's native system file picker with zero storage permissions.
 *
 * Source data is streamed from a temporary app-cache file on a background
 * thread so large exports (4K MP4, multi-page PDF/PPTX/DOCX) never trigger
 * TransactionTooLargeException or OutOfMemoryError, and survive activity
 * recreation while the picker is open.
 */
@CapacitorPlugin(name = "DocumentSaver")
public class DocumentSaverPlugin extends Plugin {

    private static final String DEFAULT_MIME = "application/octet-stream";
    private static final int COPY_BUFFER_SIZE = 64 * 1024;
    private static final String ERR_NO_PICKER = "ERR_NO_DOCUMENT_PICKER";
    private static final String ERR_SOURCE_MISSING = "ERR_SOURCE_NOT_FOUND";
    private static final String ERR_WRITE_FAILED = "ERR_SAVE_WRITE_FAILED";

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void saveFile(PluginCall call) {
        String sourcePath = trimToNull(call.getString("path"));
        String filename = sanitizeFilename(call.getString("filename"));
        String mimeType = normalizeMimeType(call.getString("mimeType"));
        String initialFolder = trimToNull(call.getString("initialFolder"));

        if (sourcePath == null) {
            call.reject("Missing source file path.", ERR_SOURCE_MISSING);
            return;
        }

        if (!sourceExists(sourcePath)) {
            call.reject("Temporary export file could not be found.", ERR_SOURCE_MISSING);
            return;
        }

        Intent intent = buildCreateDocumentIntent(filename, mimeType, initialFolder);

        try {
            startActivityForResult(call, intent, "handleSaveDocumentResult");
        } catch (ActivityNotFoundException primaryErr) {
            // Some OEM devices reject uncommon MIME types (e.g. .pptx/.docx/.svg); retry with */*
            Intent fallbackIntent = buildCreateDocumentIntent(filename, "*/*", initialFolder);
            try {
                startActivityForResult(call, fallbackIntent, "handleSaveDocumentResult");
            } catch (ActivityNotFoundException fallbackErr) {
                call.reject("No system file picker is available on this device.", ERR_NO_PICKER, fallbackErr);
            }
        } catch (Exception err) {
            call.reject("Could not open the system file picker.", ERR_NO_PICKER, err);
        }
    }

    @ActivityCallback
    private void handleSaveDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }

        String sourcePath = trimToNull(call.getString("path"));
        String fallbackName = sanitizeFilename(call.getString("filename"));

        Intent data = result != null ? result.getData() : null;
        Uri destUri = data != null ? data.getData() : null;

        if (result == null || result.getResultCode() != Activity.RESULT_OK || destUri == null) {
            deleteTempFileQuietly(sourcePath);
            JSObject cancelled = new JSObject();
            cancelled.put("saved", false);
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        if (sourcePath == null) {
            deleteDocumentQuietly(destUri);
            call.reject("Temporary export file reference was lost.", ERR_SOURCE_MISSING);
            return;
        }

        final ContentResolver resolver = getContext().getContentResolver();
        ioExecutor.execute(() -> {
            long bytesWritten = 0L;
            try (
                InputStream in = openSourceStream(resolver, sourcePath);
                OutputStream out = openDestinationStream(resolver, destUri)
            ) {
                if (in == null) {
                    throw new FileNotFoundException("Could not open temporary export file.");
                }
                if (out == null) {
                    throw new IOException("Could not open destination output stream.");
                }
                byte[] buffer = new byte[COPY_BUFFER_SIZE];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    bytesWritten += read;
                }
                out.flush();
            } catch (Exception writeErr) {
                deleteDocumentQuietly(destUri);
                deleteTempFileQuietly(sourcePath);
                call.reject(
                    writeErr.getMessage() != null && !writeErr.getMessage().isEmpty()
                        ? writeErr.getMessage()
                        : "Failed to write file to the selected folder.",
                    ERR_WRITE_FAILED,
                    writeErr
                );
                return;
            }

            if (bytesWritten <= 0L) {
                deleteDocumentQuietly(destUri);
                deleteTempFileQuietly(sourcePath);
                call.reject("Exported file was empty and was not saved.", ERR_WRITE_FAILED);
                return;
            }

            String displayName = queryDisplayName(resolver, destUri);
            if (displayName == null || displayName.isEmpty()) {
                displayName = fallbackName;
            }
            String locationLabel = resolveLocationLabel(destUri, displayName);
            deleteTempFileQuietly(sourcePath);

            JSObject resolved = new JSObject();
            resolved.put("saved", true);
            resolved.put("cancelled", false);
            resolved.put("uri", destUri.toString());
            resolved.put("displayName", displayName);
            resolved.put("locationLabel", locationLabel);
            call.resolve(resolved);
        });
    }

    @Override
    protected void handleOnDestroy() {
        ioExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    private Intent buildCreateDocumentIntent(String filename, String mimeType, String initialFolder) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Uri initialUri = buildInitialFolderUri(initialFolder, mimeType);
            if (initialUri != null) {
                intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, initialUri);
            }
        }
        return intent;
    }

    private Uri buildInitialFolderUri(String initialFolder, String mimeType) {
        String key = initialFolder == null ? "" : initialFolder.toLowerCase(Locale.US);
        String dirName;
        if ("documents".equals(key)) {
            dirName = Environment.DIRECTORY_DOCUMENTS;
        } else if ("pictures".equals(key)) {
            dirName = Environment.DIRECTORY_PICTURES;
        } else if ("movies".equals(key)) {
            dirName = Environment.DIRECTORY_MOVIES;
        } else if ("downloads".equals(key)) {
            dirName = Environment.DIRECTORY_DOWNLOADS;
        } else if (mimeType.startsWith("image/")) {
            dirName = Environment.DIRECTORY_PICTURES;
        } else if (mimeType.startsWith("video/")) {
            dirName = Environment.DIRECTORY_MOVIES;
        } else {
            dirName = Environment.DIRECTORY_DOWNLOADS;
        }
        try {
            return DocumentsContract.buildDocumentUri(
                "com.android.externalstorage.documents",
                "primary:" + dirName
            );
        } catch (Exception ignored) {
            return null;
        }
    }

    private OutputStream openDestinationStream(ContentResolver resolver, Uri destUri) throws IOException {
        try {
            // "wt" truncates cleanly when user confirms overwriting an existing file on Android 10+
            OutputStream stream = resolver.openOutputStream(destUri, "wt");
            if (stream != null) {
                return stream;
            }
        } catch (IllegalArgumentException | UnsupportedOperationException | FileNotFoundException ignored) {
            // Cloud document providers (e.g. Google Drive) may not support "wt"
        }
        try {
            OutputStream stream = resolver.openOutputStream(destUri, "w");
            if (stream != null) {
                return stream;
            }
        } catch (IllegalArgumentException | UnsupportedOperationException ignored) {
            // Fall through to default mode
        }
        return resolver.openOutputStream(destUri);
    }

    private boolean sourceExists(String sourcePath) {
        Uri uri = parseNormalizedUri(sourcePath);
        if (ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            return true;
        }
        File file = resolveLocalFile(uri);
        return file != null && file.exists() && file.isFile();
    }

    private InputStream openSourceStream(ContentResolver resolver, String sourcePath) throws IOException {
        Uri uri = parseNormalizedUri(sourcePath);
        if (ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            return resolver.openInputStream(uri);
        }
        File file = resolveLocalFile(uri);
        if (file == null || !file.exists() || !file.isFile()) {
            throw new FileNotFoundException("Temporary export file no longer exists.");
        }
        return new FileInputStream(file);
    }

    private Uri parseNormalizedUri(String rawPath) {
        String trimmed = rawPath.trim();
        int markerIdx = trimmed.indexOf("_capacitor_file_");
        if (markerIdx > -1) {
            String decoded = trimmed.substring(markerIdx + "_capacitor_file_".length());
            try {
                decoded = URLDecoder.decode(decoded, "UTF-8");
            } catch (Exception ignored) {
                // Keep raw segment if decoding fails
            }
            return Uri.fromFile(new File(decoded));
        }
        Uri parsed = Uri.parse(trimmed);
        if (parsed.getScheme() == null) {
            return Uri.fromFile(new File(trimmed));
        }
        return parsed;
    }

    private File resolveLocalFile(Uri uri) {
        if (uri == null) {
            return null;
        }
        if (ContentResolver.SCHEME_FILE.equals(uri.getScheme())) {
            String p = uri.getPath();
            return p != null ? new File(p) : null;
        }
        return new File(uri.toString());
    }

    private String queryDisplayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    return trimToNull(cursor.getString(idx));
                }
            }
        } catch (Exception ignored) {
            // Provider may not expose DISPLAY_NAME
        }
        return null;
    }

    private String resolveLocationLabel(Uri uri, String displayName) {
        try {
            if (DocumentsContract.isDocumentUri(getContext(), uri)) {
                String docId = DocumentsContract.getDocumentId(uri);
                if (docId != null && docId.startsWith("primary:")) {
                    return docId.substring("primary:".length());
                }
                if (docId != null && docId.contains(":")) {
                    String[] parts = docId.split(":", 2);
                    if (parts.length == 2 && !parts[1].isEmpty()) {
                        return parts[1];
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall back to confirmed display name
        }
        return displayName;
    }

    private void deleteDocumentQuietly(Uri uri) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
        } catch (Exception ignored) {
            // Ignore cleanup errors
        }
    }

    private void deleteTempFileQuietly(String sourcePath) {
        if (sourcePath == null) {
            return;
        }
        try {
            Uri uri = parseNormalizedUri(sourcePath);
            if (ContentResolver.SCHEME_FILE.equals(uri.getScheme())) {
                File file = resolveLocalFile(uri);
                if (file != null && file.exists()) {
                    file.delete();
                }
            }
        } catch (Exception ignored) {
            // Cache is auto-managed by Android
        }
    }

    private String sanitizeFilename(String filename) {
        String value = trimToNull(filename);
        if (value == null) {
            return "export";
        }
        String cleaned = value.replaceAll("[/\\\\:*?\"<>|]", "_").trim();
        return cleaned.isEmpty() ? "export" : cleaned;
    }

    private String normalizeMimeType(String mimeType) {
        String value = trimToNull(mimeType);
        if (value == null) {
            return DEFAULT_MIME;
        }
        int semi = value.indexOf(';');
        if (semi > 0) {
            value = value.substring(0, semi).trim();
        }
        return value.isEmpty() ? DEFAULT_MIME : value.toLowerCase(Locale.US);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
