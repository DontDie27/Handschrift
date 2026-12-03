package de.handschrift.generator;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipDescription;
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
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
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

    // ------------------------------------------------------------ Test: Zwischenablage untersuchen

    /**
     * Liest die Zwischenablage (z. B. nach „Kopieren“ in Samsung Notes) und speichert alles,
     * was darin liegt, als ZIP (Bericht + Rohdaten). Dient nur zum Herausfinden, ob Samsung
     * Notes Striche in einem lesbaren Format in die Zwischenablage legt.
     */
    @JavascriptInterface
    public void inspectClipboard() {
        activity.runOnUiThread(() -> {
            ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData clip = null;
            try { clip = cm != null ? cm.getPrimaryClip() : null; } catch (Exception ignored) { }
            final ClipData c = clip;
            new Thread(() -> dumpClip(c)).start();
        });
    }

    private void dumpClip(ClipData clip) {
        StringBuilder r = new StringBuilder();
        ByteArrayOutputStream zipBytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(zipBytes)) {
            r.append("Gerät: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
                    .append(", Android ").append(Build.VERSION.RELEASE).append('\n');
            r.append("Samsung-Zwischenablage-Dienst: ")
                    .append(activity.getSystemService("semclipboard") != null ? "vorhanden" : "nicht gefunden").append('\n');
            if (clip == null) {
                r.append("\nZwischenablage ist leer oder nicht lesbar.\n");
            } else {
                ClipDescription d = clip.getDescription();
                r.append("\nLabel: ").append(d.getLabel()).append('\n');
                r.append("Datentypen:");
                for (int i = 0; i < d.getMimeTypeCount(); i++) r.append(' ').append(d.getMimeType(i));
                r.append('\n');
                if (Build.VERSION.SDK_INT >= 24 && d.getExtras() != null) r.append("Extras: ").append(d.getExtras()).append('\n');
                r.append("Einträge: ").append(clip.getItemCount()).append('\n');
                for (int i = 0; i < clip.getItemCount(); i++) {
                    ClipData.Item it = clip.getItemAt(i);
                    r.append("\n--- Eintrag ").append(i + 1).append(" ---\n");
                    CharSequence text = it.getText();
                    if (text != null) {
                        r.append("Text (").append(text.length()).append(" Zeichen): ")
                                .append(text.length() > 300 ? text.subSequence(0, 300) + " …" : text).append('\n');
                        put(zip, "eintrag" + (i + 1) + "-text.txt", text.toString().getBytes(StandardCharsets.UTF_8));
                    }
                    String html = it.getHtmlText();
                    if (html != null) {
                        r.append("HTML (").append(html.length()).append(" Zeichen)\n");
                        put(zip, "eintrag" + (i + 1) + ".html", html.getBytes(StandardCharsets.UTF_8));
                        probeHtml(html, zip, r, i + 1);
                    }
                    Intent in = it.getIntent();
                    if (in != null) r.append("Intent: ").append(in.toUri(0)).append('\n');
                    Uri uri = it.getUri();
                    if (uri != null) {
                        r.append("URI: ").append(uri).append('\n');
                        try {
                            ContentResolver cr = activity.getContentResolver();
                            r.append("Typ: ").append(cr.getType(uri)).append('\n');
                            String[] streams = cr.getStreamTypes(uri, "*/*");
                            if (streams != null) r.append("Stream-Typen: ").append(String.join(", ", streams)).append('\n');
                            try (InputStream is = cr.openInputStream(uri)) {
                                byte[] data = readAll(is, 50 * 1024 * 1024);
                                r.append("Daten: ").append(data.length).append(" Bytes, Anfang: ").append(hex(data, 32)).append('\n');
                                put(zip, "eintrag" + (i + 1) + "-daten.bin", data);
                            }
                        } catch (Exception e) {
                            r.append("Lesen nicht möglich: ").append(e).append('\n');
                        }
                    }
                    if (text == null && html == null && in == null && uri == null) r.append("(kein lesbarer Inhalt)\n");
                }
            }
            put(zip, "bericht.txt", r.toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            r.append("\nFehler: ").append(e);
        }
        String report = r.toString();
        try {
            Saved saved = saveBytes(zipBytes.toByteArray(), "zwischenablage-test.zip", "application/zip");
            activity.runOnUiThread(() -> showClipReport(report, saved));
        } catch (Exception e) {
            activity.runOnUiThread(() -> showClipReport(report + "\nSpeichern fehlgeschlagen: " + e.getMessage(), null));
        }
    }

    /**
     * Samsung Notes legt beim Kopieren HTML ab: <img src="content://…/0.jpg"><!--/data/…/clip.sdocx-->.
     * Versuchen, Bild und Strichdatei über Samsungs Content-Provider zu lesen.
     */
    private void probeHtml(String html, ZipOutputStream zip, StringBuilder r, int n) {
        ContentResolver cr = activity.getContentResolver();
        List<String> tries = new ArrayList<>();
        Matcher m = Pattern.compile("src=\"(content://[^\"]+)\"").matcher(html);
        String img = m.find() ? m.group(1) : null;
        Matcher c = Pattern.compile("<!--(.*?)-->").matcher(html);
        String comment = c.find() ? c.group(1).trim() : null;
        if (img != null) {
            tries.add(img);
            String dir = img.substring(0, img.lastIndexOf('/'));
            tries.add(dir + "/0.sdocx");
            tries.add(dir + ".sdocx");
            if (comment != null) {
                String file = comment.substring(comment.lastIndexOf('/') + 1);
                tries.add(dir + "/" + file);
                tries.add(dir.substring(0, dir.lastIndexOf('/')) + "/" + file);
            }
        }
        if (comment != null) tries.add("file://" + comment);
        r.append("Kommentar-Pfad: ").append(comment).append('\n');
        int k = 0;
        for (String u : tries) {
            k++;
            try (InputStream is = cr.openInputStream(Uri.parse(u))) {
                byte[] data = readAll(is, 50 * 1024 * 1024);
                r.append("Lesbar: ").append(u).append(" (").append(data.length).append(" Bytes, ").append(hex(data, 8)).append(")\n");
                String ext = u.endsWith(".jpg") ? ".jpg" : u.endsWith(".sdocx") ? ".sdocx" : ".bin";
                put(zip, "eintrag" + n + "-versuch" + k + ext, data);
            } catch (Throwable e) {
                r.append("Nicht lesbar: ").append(u).append(" → ").append(e.getClass().getSimpleName()).append('\n');
            }
        }
    }

    // ------------------------------------------------------------ Test: eigene Striche in die Zwischenablage

    /**
     * Legt eine eigene .sdocx so in die Zwischenablage, wie Samsung Notes es selbst tut
     * (HTML mit Vorschaubild und Dateipfad im Kommentar). variant 1: öffentlicher Pfad
     * (Download/Handschrift), variant 2: Content-URI dieser App.
     */
    @JavascriptInterface
    public void copyStrokesTest(String sdocxB64, String jpgB64, int variant) {
        new Thread(() -> {
            try {
                long now = System.currentTimeMillis();
                String sdName = "clip-" + now + ".sdocx";
                byte[] sd = Base64.decode(sdocxB64, Base64.DEFAULT);
                byte[] jpg = Base64.decode(jpgB64, Base64.DEFAULT);
                Saved sdSaved = saveBytes(sd, sdName, "application/octet-stream");
                Saved jpgSaved = saveBytes(jpg, "clip-" + now + ".jpg", "image/jpeg");
                String path = publicPath(sdName);
                String target = variant == 1 ? path : sdSaved.shareUri.toString();
                String html = "<img src=\"" + jpgSaved.shareUri + "\"><!--" + target + "-->";
                for (Uri u : new Uri[]{sdSaved.shareUri, jpgSaved.shareUri}) {
                    try { activity.grantUriPermission(SAMSUNG_NOTES, u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) { }
                }
                activity.runOnUiThread(() -> {
                    ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                    cm.setPrimaryClip(ClipData.newHtmlText("", "", html));
                    new AlertDialog.Builder(activity)
                            .setTitle("Test " + (variant == 1 ? "A" : "B") + " in der Zwischenablage")
                            .setMessage("Jetzt in Samsung Notes eine Notiz öffnen, lange auf eine freie Stelle tippen und „Einfügen“ wählen.\n\nKommt die Schrift als radierbare Striche, als Bild oder gar nicht an?\n\nPfad: " + target)
                            .setPositiveButton("Samsung Notes öffnen", (d, w) -> {
                                Intent i = activity.getPackageManager().getLaunchIntentForPackage(SAMSUNG_NOTES);
                                if (i != null) activity.startActivity(i);
                            })
                            .setNegativeButton("OK", null)
                            .show();
                });
            } catch (Exception e) {
                activity.runOnUiThread(() -> Toast.makeText(activity, "Test fehlgeschlagen: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    /** Absoluter Pfad einer gerade unter Download/Handschrift gespeicherten Datei. */
    @SuppressWarnings("deprecation")
    private String publicPath(String name) {
        String fallback = Environment.getExternalStorageDirectory().getAbsolutePath() + "/" + Environment.DIRECTORY_DOWNLOADS + "/Handschrift/" + name;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return fallback;
        try (Cursor cur = activity.getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                new String[]{MediaStore.MediaColumns.DATA}, MediaStore.MediaColumns.DISPLAY_NAME + "=?", new String[]{name}, null)) {
            if (cur != null && cur.moveToFirst() && cur.getString(0) != null) return cur.getString(0);
        } catch (Exception ignored) { }
        return fallback;
    }

    private void showClipReport(String report, Saved saved) {
        if (activity.isFinishing()) return;
        String msg = report.length() > 2500 ? report.substring(0, 2500) + "\n…" : report;
        if (saved != null && saved.location != null) msg += "\n\nGespeichert unter:\n" + saved.location;
        AlertDialog.Builder b = new AlertDialog.Builder(activity).setTitle("Zwischenablage").setMessage(msg).setNegativeButton("OK", null);
        if (saved != null) b.setNeutralButton("Teilen", (d, w) -> {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("application/zip");
            i.putExtra(Intent.EXTRA_STREAM, saved.shareUri);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(Intent.createChooser(i, "Teilen"));
        });
        b.show();
    }

    private static void put(ZipOutputStream zip, String name, byte[] data) throws Exception {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(data);
        zip.closeEntry();
    }

    private static byte[] readAll(InputStream is, int max) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = is.read(buf)) > 0 && out.size() < max) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private static String hex(byte[] d, int n) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < Math.min(n, d.length); i++) s.append(String.format("%02x ", d[i]));
        return s.toString().trim();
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
