package de.handschrift.generator;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.database.Cursor;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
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
                Saved saved = saveBytes(data, name, mime);
                activity.runOnUiThread(() -> showResult(name, saved.location, saved.shareUri, mime));
            } catch (Exception e) {
                activity.runOnUiThread(() ->
                        Toast.makeText(activity, "Speichern fehlgeschlagen: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private static class Saved {
        final String location; final Uri shareUri;
        Saved(String location, Uri shareUri) { this.location = location; this.shareUri = shareUri; }
    }

    /** Datei im Cache (zum Teilen) und unter Download/Handschrift ablegen. */
    private Saved saveBytes(byte[] data, String name, String mime) throws Exception {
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
        return new Saved(savedTo, shareUri);
    }

    // ------------------------------------------------------------ Updates

    /** Installierte Version (versionName), z. B. „2.8.0“. */
    @JavascriptInterface
    public String appVersion() {
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * Neue APK (GitHub-Release) laden und den Android-Installer öffnen. Beim ersten Mal muss
     * „Unbekannte Apps installieren“ für diese App erlaubt werden; dann öffnen sich die Einstellungen.
     */
    @JavascriptInterface
    public void installUpdate(String url) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.getPackageManager().canRequestPackageInstalls()) {
            activity.runOnUiThread(() -> {
                Toast.makeText(activity, "Bitte „Installation erlauben“ aktivieren und dann erneut auf Installieren tippen.", Toast.LENGTH_LONG).show();
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName())));
            });
            return;
        }
        activity.runOnUiThread(() -> Toast.makeText(activity, "Update wird geladen …", Toast.LENGTH_SHORT).show());
        new Thread(() -> {
            try {
                if (!url.startsWith("https://raw.githubusercontent.com/DontDie27/Handschrift/apk/")) throw new Exception("Ungültige Adresse");
                File dir = new File(activity.getCacheDir(), "updates");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                File apk = new File(dir, "Handschrift-update.apk");
                HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
                con.setInstanceFollowRedirects(true);
                con.setConnectTimeout(15000);
                con.setReadTimeout(60000);
                if (con.getResponseCode() != 200) throw new Exception("HTTP " + con.getResponseCode());
                try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                } finally {
                    con.disconnect();
                }
                Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", apk);
                activity.runOnUiThread(() -> {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(i);
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> Toast.makeText(activity, "Update fehlgeschlagen: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    // ------------------------------------------------------------ Striche in die Zwischenablage

    private static final String CLIP_DIR = "Handschrift/Zwischenablage";

    /**
     * Legt die Handschrift so in die Zwischenablage, wie Samsung Notes es beim Kopieren selbst tut:
     * HTML mit Vorschaubild und dem Pfad einer .sdocx im Kommentar. Samsung Notes liest beim
     * „Einfügen“ die .sdocx und fügt echte, radierbare Striche ein (auf einem Galaxy getestet,
     * nur mit öffentlichem Pfad unter Download/). Ältere Zwischenablage-Dateien werden entfernt.
     */
    @JavascriptInterface
    public void copyStrokes(String sdocxB64, String jpgB64) {
        new Thread(() -> {
            try {
                long now = System.currentTimeMillis();
                String sdName = "handschrift-" + now + ".sdocx";
                byte[] sd = Base64.decode(sdocxB64, Base64.DEFAULT);
                byte[] jpg = Base64.decode(jpgB64, Base64.DEFAULT);
                removeOldClips();
                String path = writePublic(sd, sdName, "application/octet-stream", CLIP_DIR);
                if (path == null) throw new Exception("Download-Ordner nicht beschreibbar");
                Uri jpgUri = writeCache(jpg, "clip-vorschau.jpg");
                try { activity.grantUriPermission(SAMSUNG_NOTES, jpgUri, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) { }
                String html = "<img src=\"" + jpgUri + "\"><!--" + path + "-->";
                activity.runOnUiThread(() -> {
                    ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newHtmlText("", "", html));
                    if (activity.isFinishing()) return;
                    new AlertDialog.Builder(activity)
                            .setTitle("Kopiert")
                            .setMessage("Die Handschrift liegt in der Zwischenablage.\n\nIn Samsung Notes in deiner Notiz lange auf die gewünschte Stelle tippen und „Einfügen“ wählen. Die Striche bleiben einzeln radierbar.")
                            .setPositiveButton("Samsung Notes öffnen", (d, w) -> {
                                Intent i = activity.getPackageManager().getLaunchIntentForPackage(SAMSUNG_NOTES);
                                if (i != null) activity.startActivity(i);
                                else Toast.makeText(activity, "Samsung Notes nicht gefunden", Toast.LENGTH_SHORT).show();
                            })
                            .setNegativeButton("OK", null)
                            .show();
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> Toast.makeText(activity, "Kopieren fehlgeschlagen: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    /** Datei im Cache ablegen und als teilbare Content-URI zurückgeben. */
    private Uri writeCache(byte[] data, String name) throws Exception {
        File dir = new File(activity.getCacheDir(), "exports");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        File f = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); }
        return FileProvider.getUriForFile(activity, activity.getPackageName() + ".files", f);
    }

    /** Datei unter Download/<folder> ablegen; liefert den absoluten Pfad (für Samsung Notes). */
    @SuppressWarnings("deprecation")
    private String writePublic(byte[] data, String name, String mime, String folder) throws Exception {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), folder);
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File f = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(data); }
            return f.getAbsolutePath();
        }
        ContentResolver cr = activity.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, name);
        v.put(MediaStore.Downloads.MIME_TYPE, mime);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + folder);
        Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (uri == null) return null;
        try (OutputStream out = cr.openOutputStream(uri)) { if (out != null) out.write(data); }
        try (Cursor cur = cr.query(uri, new String[]{MediaStore.MediaColumns.DATA}, null, null, null)) {
            if (cur != null && cur.moveToFirst() && cur.getString(0) != null) return cur.getString(0);
        } catch (Exception ignored) { }
        return Environment.getExternalStorageDirectory().getAbsolutePath() + "/" + Environment.DIRECTORY_DOWNLOADS + "/" + folder + "/" + name;
    }

    /** Frühere Zwischenablage-Dateien dieser App löschen (sonst sammeln sie sich an). */
    private void removeOldClips() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                activity.getContentResolver().delete(MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?",
                        new String[]{Environment.DIRECTORY_DOWNLOADS + "/" + CLIP_DIR + "%"});
            } else {
                File[] old = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), CLIP_DIR).listFiles();
                if (old != null) for (File f : old) //noinspection ResultOfMethodCallIgnored
                    f.delete();
            }
        } catch (Exception ignored) { }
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
