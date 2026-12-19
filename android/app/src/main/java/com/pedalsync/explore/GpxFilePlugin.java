package com.pedalsync.explore;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "GpxFile")
public class GpxFilePlugin extends Plugin {
    @PluginMethod
    public void save(PluginCall call) {
        String xml = call.getString("xml");
        if (xml == null || xml.isEmpty()) {
            call.reject("No track data.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/gpx+xml");
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("filename", "ride.gpx"));
        try {
            startActivityForResult(call, intent, "onDestination");
        } catch (Exception error) {
            call.reject("Cannot open the file picker.", error);
        }
    }

    @ActivityCallback
    private void onDestination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            JSObject data = new JSObject();
            data.put("cancelled", true);
            call.resolve(data);
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            call.reject("No valid destination.");
            return;
        }
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new java.io.IOException("Destination unavailable");
                out.write(call.getString("xml").getBytes(StandardCharsets.UTF_8));
            } catch (Exception error) {
                call.reject("Could not save GPX. Try Downloads.", error);
                return;
            }
            call.resolve(new JSObject());
        });
    }
}
