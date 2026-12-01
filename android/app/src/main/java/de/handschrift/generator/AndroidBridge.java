package de.handschrift.generator;

import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Aus JavaScript erreichbar als window.AndroidBridge.
 * saveFile() legt PDF/PNG/JSON im Ordner „Download/Handschrift“ ab und bietet
 * Öffnen oder Teilen an (z. B. an GoodNotes, Drive, WhatsApp).
 */
public class AndroidBridge {

    private static final String SAMSUNG_NOTES = "com.samsung.android.app.notes";

    private final MainActivity activity;

    AndroidBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public boolean isAvailable() {
        return true;
    }

    @JavascriptInterface
    public void saveFile(String base64, String filename, String mime) {
        new Thread(() -> {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String name = sanitize(filename);

                // Kopie im Cache für Teilen/Öffnen über FileProvider
                File dir = new File(activity.getCacheDir(), "exports");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                File cached = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(cached)) {
                    out.write(data);
                }
                Uri shareUri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", cached);

                String savedTo = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver cr = activity.getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Handschrift");
                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri != null) {
                        try (OutputStream out = cr.openOutputStream(uri)) {
                            if (out != null) out.write(data);
                        }
                        savedTo = "Download/Handschrift/" + name;
                    }
                }
                final String location = savedTo;
                activity.runOnUiThread(() -> showResult(name, location, shareUri, mime));
            } catch (Exception e) {
                activity.runOnUiThread(() ->
                        Toast.makeText(activity, "Speichern fehlgeschlagen: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private void showResult(String name, String location, Uri uri, String mime) {
        if (activity.isFinishing()) return;
        String msg = location != null
                ? "Gespeichert unter:\n" + location
                : "Datei „" + name + "“ ist bereit. Über „Teilen“ kannst du sie speichern oder an eine App senden.";
        new AlertDialog.Builder(activity)
                .setTitle("Datei erstellt")
                .setMessage(msg)
                .setPositiveButton(name.endsWith(".sdocx") ? "In Samsung Notes öffnen" : "Öffnen", (d, w) -> open(uri, name, mime))
                .setNeutralButton("Teilen", (d, w) -> {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime);
                    i.putExtra(Intent.EXTRA_STREAM, uri);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    activity.startActivity(Intent.createChooser(i, "Teilen"));
                })
                .setNegativeButton("OK", null)
                .show();
    }

    private void open(Uri uri, String name, String mime) {
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (name.endsWith(".sdocx")) {
            // Direkt an Samsung Notes geben, sonst Auswahl aller Apps
            i.setDataAndType(uri, "application/octet-stream");
            i.setPackage(SAMSUNG_NOTES);
            try {
                activity.startActivity(i);
                return;
            } catch (Exception ignored) {
                i.setPackage(null);
            }
            i.setDataAndType(uri, "*/*");
            try {
                activity.startActivity(Intent.createChooser(i, "Öffnen mit"));
            } catch (Exception e) {
                Toast.makeText(activity, "Samsung Notes nicht gefunden. Datei liegt in Download/Handschrift.", Toast.LENGTH_LONG).show();
            }
            return;
        }
        i.setDataAndType(uri, mime);
        try {
            activity.startActivity(i);
        } catch (Exception e) {
            Toast.makeText(activity, "Keine App zum Öffnen gefunden", Toast.LENGTH_SHORT).show();
        }
    }

    private static String sanitize(String name) {
        String n = name == null ? "datei" : name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        return n.isEmpty() ? "datei" : n;
    }
}
