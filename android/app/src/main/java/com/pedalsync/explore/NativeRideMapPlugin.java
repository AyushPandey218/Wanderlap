package com.pedalsync.explore;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.util.Log;
import android.view.Choreographer;
import android.view.ViewGroup;
import android.webkit.WebView;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Comparator;
import org.json.JSONArray;
import org.json.JSONObject;
import org.maplibre.android.MapLibre;
import org.maplibre.android.camera.CameraPosition;
import org.maplibre.android.camera.CameraUpdateFactory;
import org.maplibre.android.geometry.LatLng;
import org.maplibre.android.geometry.LatLngBounds;
import org.maplibre.android.maps.MapLibreMap;
import org.maplibre.android.maps.MapLibreMapOptions;
import org.maplibre.android.maps.MapView;
import org.maplibre.android.maps.Style;
import org.maplibre.android.offline.OfflineManager;
import org.maplibre.android.offline.OfflineRegion;
import org.maplibre.android.offline.OfflineRegionError;
import org.maplibre.android.offline.OfflineRegionStatus;
import org.maplibre.android.offline.OfflineTilePyramidRegionDefinition;
import org.maplibre.android.style.expressions.Expression;
import org.maplibre.android.style.layers.CircleLayer;
import org.maplibre.android.style.layers.Layer;
import org.maplibre.android.style.layers.LineLayer;
import org.maplibre.android.style.layers.Property;
import org.maplibre.android.style.layers.PropertyFactory;
import org.maplibre.android.style.layers.SymbolLayer;
import org.maplibre.android.style.sources.GeoJsonOptions;
import org.maplibre.android.style.sources.GeoJsonSource;

/**
 * The ride map, drawn natively by MapLibre Native behind the (transparent) web page.
 * The web page keeps every panel and control; this view only draws the map, the route,
 * the rider puck and landmark pins. Rendering natively avoids the WebView's GPU limits
 * that made the web map reset during rides.
 *
 * The route geometry is sent once; afterwards the page only sends the ridden distance and
 * the map smooths position, heading and camera itself at ~30 fps.
 */
@CapacitorPlugin(name = "NativeRideMap")
public class NativeRideMapPlugin extends Plugin {
    private static final String TAG = "NativeRideMap";
    private static final int PAGE_BG = Color.parseColor("#05070B");
    private static final double ZOOM = 17.2, TILT = 62;

    private MapView mapView;
    private MapLibreMap map;
    private Style style;
    private double[] lat, lng, cum;
    private double length;
    private double target, shown, bearing = Double.NaN, lastTrail = -100;
    private boolean follow = true, overviewDone = false, running = false, counting = false, force = true;
    private double[] padding = new double[] { 0, 0, 0, 0 }; // left, top, right, bottom (px)
    private long lastFrame;
    private String landmarksJson = "{\"type\":\"FeatureCollection\",\"features\":[]}";

    @Override
    public void load() {
        MapLibre.getInstance(getContext());
    }

    // ---------- lifecycle ----------

    @Override
    protected void handleOnResume() {
        if (mapView != null) mapView.onResume();
        if (mapView != null) startFrames();
    }

    @Override
    protected void handleOnPause() {
        running = false;
        if (mapView != null) mapView.onPause();
    }

    @Override
    protected void handleOnDestroy() {
        destroyMap();
    }

    // ---------- API ----------

    @PluginMethod
    public void open(PluginCall call) {
        final String styleJson = call.getString("style");
        final JSArray pts = call.getArray("points");
        final JSObject pad = call.getObject("padding", new JSObject());
        final boolean buildings = call.getBoolean("buildings", true);
        final double meters = call.getDouble("meters", 0.0);
        counting = call.getBoolean("hidePuck", false);
        if (styleJson == null || pts == null || pts.length() < 2) {
            call.reject("style and points are required");
            return;
        }
        try {
            readRoute(pts);
        } catch (Exception e) {
            call.reject("Bad route: " + e.getMessage());
            return;
        }
        final float density = getContext().getResources().getDisplayMetrics().density;
        padding = new double[] {
            pad.optDouble("left", 0) * density,
            pad.optDouble("top", 0) * density,
            pad.optDouble("right", 0) * density,
            pad.optDouble("bottom", 0) * density,
        };
        target = shown = Math.max(0, Math.min(length, meters));
        bearing = Double.NaN;
        lastTrail = -100;
        follow = true;
        overviewDone = false;

        getActivity().runOnUiThread(() -> {
            try {
                destroyMap();
                MapLibreMapOptions options = MapLibreMapOptions.createFromAttributes(getContext())
                    .attributionEnabled(false)
                    .logoEnabled(false)
                    .compassEnabled(false)
                    .foregroundLoadColor(PAGE_BG);
                mapView = new MapView(getContext(), options);
                mapView.onCreate(null);
                mapView.onStart();
                mapView.onResume();
                mapView.addOnDidFailLoadingMapListener((msg) -> emit("error", msg));

                WebView web = getBridge().getWebView();
                ViewGroup parent = (ViewGroup) web.getParent();
                parent.addView(mapView, 0, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setBackgroundColor(Color.TRANSPARENT);

                mapView.getMapAsync((m) -> {
                    map = m;
                    // The page lies on top and handles all touches; the map is camera-driven.
                    m.getUiSettings().setAllGesturesEnabled(false);
                    m.moveCamera(CameraUpdateFactory.newCameraPosition(camera(position(shown), heading(shown))));
                    m.setStyle(new Style.Builder().fromJson(styleJson).withImage("rider-puck", puckBitmap(density)), (s) -> {
                        style = s;
                        try {
                            addRouteLayers(s);
                            setBuildingsVisible(buildings);
                            emit("ready", null);
                        } catch (Exception e) {
                            Log.e(TAG, "layers", e);
                            emit("error", e.getMessage());
                        }
                        startFrames();
                    });
                });
                call.resolve();
            } catch (Exception e) {
                Log.e(TAG, "open", e);
                destroyMap();
                call.reject("Native map unavailable: " + e.getMessage());
            }
        });
    }

    /** meters (ridden distance), follow (camera follows the rider), hidePuck (during the countdown). */
    @PluginMethod
    public void update(PluginCall call) {
        Double m = call.getDouble("meters");
        if (m != null) target = Math.max(0, Math.min(length, m));
        Boolean f = call.getBoolean("follow");
        Boolean hide = call.getBoolean("hidePuck");
        getActivity().runOnUiThread(() -> {
            if (hide != null && hide != counting) {
                counting = hide;
                updatePuck(position(shown));
            }
            if (f != null && f != follow) {
                follow = f;
                overviewDone = false;
                if (!follow) showOverview();
                else force = true;
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void setBuildings(PluginCall call) {
        boolean on = call.getBoolean("on", true);
        getActivity().runOnUiThread(() -> setBuildingsVisible(on));
        call.resolve();
    }

    /** landmarks: [{ name, lat, lng, at }], nearAt: the `at` of the highlighted one (or null). */
    @PluginMethod
    public void setLandmarks(PluginCall call) {
        JSArray list = call.getArray("landmarks", new JSArray());
        Double nearAt = call.getDouble("nearAt");
        try {
            JSONArray features = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject l = list.getJSONObject(i);
                JSONObject props = new JSONObject();
                props.put("name", l.optString("name"));
                props.put("near", nearAt != null && Math.abs(l.optDouble("at", -1) - nearAt) < 0.5);
                JSONObject geom = new JSONObject();
                geom.put("type", "Point");
                geom.put("coordinates", new JSONArray().put(l.getDouble("lng")).put(l.getDouble("lat")));
                features.put(new JSONObject().put("type", "Feature").put("geometry", geom).put("properties", props));
            }
            landmarksJson = new JSONObject().put("type", "FeatureCollection").put("features", features).toString();
        } catch (Exception e) {
            call.reject("Bad landmarks: " + e.getMessage());
            return;
        }
        getActivity().runOnUiThread(() -> {
            GeoJsonSource src = style == null ? null : (GeoJsonSource) style.getSource("landmarks");
            if (src != null) src.setGeoJson(landmarksJson);
        });
        call.resolve();
    }

    @PluginMethod
    public void close(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            destroyMap();
            call.resolve();
        });
    }

    /**
     * Downloads the map tiles around a route (bounds south, west, north, east) so the ride
     * doesn't depend on the network. Keeps the 4 newest areas.
     */
    @PluginMethod
    public void prefetch(PluginCall call) {
        final String styleUrl = call.getString("styleUrl");
        final Double s = call.getDouble("south"), w = call.getDouble("west"), n = call.getDouble("north"), e = call.getDouble("east");
        final String name = call.getString("name", "route");
        if (styleUrl == null || s == null || w == null || n == null || e == null) {
            call.reject("styleUrl and bounds are required");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                OfflineManager om = OfflineManager.getInstance(getContext());
                om.listOfflineRegions(new OfflineManager.ListOfflineRegionsCallback() {
                    @Override
                    public void onList(OfflineRegion[] regions) {
                        if (regions != null) {
                            for (OfflineRegion r : regions) {
                                if (name.equals(new String(r.getMetadata(), StandardCharsets.UTF_8))) {
                                    r.setDownloadState(OfflineRegion.STATE_ACTIVE); // resume / refresh
                                    call.resolve(new JSObject().put("existing", true));
                                    return;
                                }
                            }
                            OfflineRegion[] sorted = regions.clone();
                            Arrays.sort(sorted, Comparator.comparingLong(OfflineRegion::getId));
                            for (int i = 0; i < sorted.length - 3; i++) sorted[i].delete(new OfflineRegion.OfflineRegionDeleteCallback() {
                                @Override public void onDelete() {}
                                @Override public void onError(String error) {}
                            });
                        }
                        float density = getContext().getResources().getDisplayMetrics().density;
                        OfflineTilePyramidRegionDefinition def = new OfflineTilePyramidRegionDefinition(
                            styleUrl, LatLngBounds.from(n, e, s, w), 10, 14, density);
                        om.createOfflineRegion(def, name.getBytes(StandardCharsets.UTF_8), new OfflineManager.CreateOfflineRegionCallback() {
                            @Override
                            public void onCreate(OfflineRegion region) {
                                region.setObserver(new OfflineRegion.OfflineRegionObserver() {
                                    @Override
                                    public void onStatusChanged(OfflineRegionStatus status) {
                                        if (status.isComplete()) {
                                            region.setDownloadState(OfflineRegion.STATE_INACTIVE);
                                            emit("prefetched", new JSObject().put("name", name).put("bytes", status.getCompletedResourceSize()));
                                        }
                                    }
                                    @Override public void onError(OfflineRegionError error) { Log.w(TAG, "offline: " + error.getMessage()); }
                                    @Override public void mapboxTileCountLimitExceeded(long limit) {}
                                });
                                region.setDownloadState(OfflineRegion.STATE_ACTIVE);
                                call.resolve(new JSObject().put("existing", false));
                            }

                            @Override
                            public void onError(String error) {
                                call.reject(error);
                            }
                        });
                    }

                    @Override
                    public void onError(String error) {
                        call.reject(error);
                    }
                });
            } catch (Exception ex) {
                call.reject(ex.getMessage());
            }
        });
    }

    // ---------- map content ----------

    private void addRouteLayers(Style s) throws Exception {
        JSONArray coords = new JSONArray();
        for (int i = 0; i < lat.length; i++) coords.put(new JSONArray().put(lng[i]).put(lat[i]));
        JSONObject line = new JSONObject().put("type", "Feature").put("properties", new JSONObject())
            .put("geometry", new JSONObject().put("type", "LineString").put("coordinates", coords));
        s.addSource(new GeoJsonSource("route", line.toString(), new GeoJsonOptions().withLineMetrics(true)));

        LineLayer glow = new LineLayer("route-glow", "route").withProperties(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            PropertyFactory.lineColor("#5ab0ff"),
            PropertyFactory.lineOpacity(0.35f),
            PropertyFactory.lineBlur(10f),
            PropertyFactory.lineWidth(Expression.interpolate(Expression.exponential(1.6f), Expression.zoom(),
                Expression.stop(12, 14), Expression.stop(18, 60))));
        LineLayer route = new LineLayer("route-line", "route").withProperties(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            PropertyFactory.lineGradient(gradient(shown / length)),
            PropertyFactory.lineWidth(Expression.interpolate(Expression.exponential(1.6f), Expression.zoom(),
                Expression.stop(12, 5), Expression.stop(18, 22))));
        // Route above the roads, under 3D buildings and labels (like the web map).
        if (s.getLayer("buildings-3d") != null) {
            s.addLayerBelow(glow, "buildings-3d");
            s.addLayerBelow(route, "buildings-3d");
        } else {
            s.addLayer(glow);
            s.addLayer(route);
        }

        s.addSource(new GeoJsonSource("landmarks", landmarksJson));
        CircleLayer dots = new CircleLayer("landmark-dots", "landmarks").withProperties(
            PropertyFactory.circleColor("#ffc861"),
            PropertyFactory.circleRadius(Expression.switchCase(Expression.get("near"), Expression.literal(8f), Expression.literal(6f))),
            PropertyFactory.circleStrokeColor("#1a1206"),
            PropertyFactory.circleStrokeWidth(2f),
            PropertyFactory.circlePitchAlignment(Property.CIRCLE_PITCH_ALIGNMENT_VIEWPORT));
        SymbolLayer names = new SymbolLayer("landmark-names", "landmarks").withProperties(
            PropertyFactory.textField(Expression.get("name")),
            PropertyFactory.textFont(new String[] { "Noto Sans Regular" }),
            PropertyFactory.textSize(12f),
            PropertyFactory.textColor("#ffe2a8"),
            PropertyFactory.textHaloColor("#0a0f1a"),
            PropertyFactory.textHaloWidth(1.6f),
            PropertyFactory.textAnchor(Property.TEXT_ANCHOR_BOTTOM),
            PropertyFactory.textOffset(new Float[] { 0f, -0.9f }),
            PropertyFactory.textMaxWidth(10f),
            PropertyFactory.textOptional(true));
        s.addLayer(dots);
        s.addLayer(names);

        s.addSource(new GeoJsonSource("rider", pointJson(position(shown))));
        SymbolLayer puck = new SymbolLayer("rider-puck", "rider").withProperties(
            PropertyFactory.iconImage("rider-puck"),
            PropertyFactory.iconAllowOverlap(true),
            PropertyFactory.iconIgnorePlacement(true),
            PropertyFactory.iconRotationAlignment(Property.ICON_ROTATION_ALIGNMENT_MAP),
            PropertyFactory.iconPitchAlignment(Property.ICON_PITCH_ALIGNMENT_MAP),
            PropertyFactory.iconRotate((float) (Double.isNaN(bearing) ? heading(shown) : bearing)),
            PropertyFactory.iconOpacity(counting ? 0f : 1f));
        s.addLayer(puck);
    }

    private void setBuildingsVisible(boolean on) {
        if (style == null) return;
        Layer l = style.getLayer("buildings-3d");
        if (l != null) l.setProperties(PropertyFactory.visibility(on ? Property.VISIBLE : Property.NONE));
    }

    // Ridden part dims, the rest stays bright (same as the web map).
    private static Expression gradient(double f) {
        double at = Math.min(0.9999, Math.max(0.0001, f));
        return Expression.raw("[\"step\",[\"line-progress\"],\"#35507a\"," + at + ",\"#a8dcff\"]");
    }

    private static String pointJson(double[] p) {
        return "{\"type\":\"Feature\",\"properties\":{},\"geometry\":{\"type\":\"Point\",\"coordinates\":[" + p[1] + "," + p[0] + "]}}";
    }

    private static Bitmap puckBitmap(float density) {
        int size = Math.round(54 * density);
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        float s = size / 40f;
        Paint glow = new Paint(Paint.ANTI_ALIAS_FLAG);
        glow.setColor(Color.argb(90, 90, 176, 255));
        c.drawCircle(size / 2f, size / 2f, 19.5f * s, glow);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setColor(Color.parseColor("#0b1220"));
        c.drawCircle(size / 2f, size / 2f, 16f * s, fill);
        Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(2.6f * s);
        ring.setColor(Color.parseColor("#eaf6ff"));
        c.drawCircle(size / 2f, size / 2f, 16f * s, ring);
        Path arrow = new Path();
        arrow.moveTo(20 * s, 9 * s);
        arrow.lineTo(28 * s, 29 * s);
        arrow.lineTo(20 * s, 24.5f * s);
        arrow.lineTo(12 * s, 29 * s);
        arrow.close();
        Paint a = new Paint(Paint.ANTI_ALIAS_FLAG);
        a.setColor(Color.parseColor("#9fd8ff"));
        c.drawPath(arrow, a);
        return b;
    }

    // ---------- camera + animation ----------

    private CameraPosition camera(double[] p, double brg) {
        return new CameraPosition.Builder()
            .target(new LatLng(p[0], p[1]))
            .bearing(brg)
            .tilt(TILT)
            .zoom(ZOOM)
            .padding(padding)
            .build();
    }

    private void showOverview() {
        if (map == null || lat == null) return;
        LatLngBounds.Builder bb = new LatLngBounds.Builder();
        for (int i = 0; i < lat.length; i++) bb.include(new LatLng(lat[i], lng[i]));
        int l = (int) padding[0] + 40, t = (int) padding[1] + 40, r = (int) padding[2] + 40, b = (int) padding[3] + 40;
        try {
            map.animateCamera(CameraUpdateFactory.newLatLngBounds(bb.build(), 0, 0, l, t, r, b), 900);
        } catch (Exception e) {
            Log.w(TAG, "overview", e);
        }
        overviewDone = true;
    }

    private final Choreographer.FrameCallback frame = new Choreographer.FrameCallback() {
        @Override
        public void doFrame(long now) {
            if (!running) return;
            Choreographer.getInstance().postFrameCallback(this);
            if (now - lastFrame < 31_000_000L) return; // ~30 fps
            lastFrame = now;
            if (map == null || style == null || lat == null) return;
            double before = shown;
            shown += (target - shown) * 0.22;
            if (Math.abs(target - shown) < 0.01) shown = target;
            double h = heading(shown);
            double nb = Double.isNaN(bearing) ? h : lerpAngle(bearing, h, 0.15);
            boolean moved = force || Math.abs(shown - before) > 0.01 || Math.abs(nb - bearing) > 0.02 || Double.isNaN(bearing);
            force = false;
            bearing = nb;
            if (!moved) return; // a still rider means an idle GPU
            double[] p = position(shown);
            try {
                updatePuck(p);
                if (Math.abs(shown - lastTrail) > 3) {
                    Layer route = style.getLayer("route-line");
                    if (route != null) route.setProperties(PropertyFactory.lineGradient(gradient(shown / length)));
                    lastTrail = shown;
                }
                if (follow) map.moveCamera(CameraUpdateFactory.newCameraPosition(camera(p, bearing)));
            } catch (Exception e) {
                Log.w(TAG, "frame", e);
            }
        }
    };

    private void updatePuck(double[] p) {
        if (style == null) return;
        GeoJsonSource src = (GeoJsonSource) style.getSource("rider");
        if (src != null) src.setGeoJson(pointJson(p));
        Layer puck = style.getLayer("rider-puck");
        if (puck != null) puck.setProperties(
            PropertyFactory.iconRotate((float) (Double.isNaN(bearing) ? 0 : bearing)),
            PropertyFactory.iconOpacity(counting ? 0f : 1f));
    }

    private void startFrames() {
        if (running) return;
        running = true;
        lastFrame = 0;
        Choreographer.getInstance().postFrameCallback(frame);
    }

    private static double lerpAngle(double a, double b, double t) {
        double d = ((b - a + 540) % 360) - 180;
        return (a + d * t + 360) % 360;
    }

    // ---------- route geometry ----------

    private void readRoute(JSArray pts) throws Exception {
        int n = pts.length();
        lat = new double[n];
        lng = new double[n];
        cum = new double[n];
        for (int i = 0; i < n; i++) {
            JSONArray p = pts.getJSONArray(i);
            lat[i] = p.getDouble(0);
            lng[i] = p.getDouble(1);
            cum[i] = i == 0 ? 0 : cum[i - 1] + haversine(lat[i - 1], lng[i - 1], lat[i], lng[i]);
        }
        length = cum[n - 1];
    }

    private static double haversine(double la1, double lo1, double la2, double lo2) {
        double r = Math.PI / 180, dLa = (la2 - la1) * r, dLo = (lo2 - lo1) * r;
        double a = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
        return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private double[] position(double m) {
        if (lat == null) return new double[] { 0, 0 };
        m = Math.max(0, Math.min(length, m));
        int i = Arrays.binarySearch(cum, m);
        if (i >= 0) return new double[] { lat[i], lng[i] };
        i = -i - 1; // first index with cum > m
        if (i <= 0) return new double[] { lat[0], lng[0] };
        if (i >= cum.length) return new double[] { lat[cum.length - 1], lng[cum.length - 1] };
        double seg = cum[i] - cum[i - 1], t = seg > 0 ? (m - cum[i - 1]) / seg : 0;
        return new double[] { lat[i - 1] + (lat[i] - lat[i - 1]) * t, lng[i - 1] + (lng[i] - lng[i - 1]) * t };
    }

    private double heading(double m) {
        double[] a = position(Math.max(0, m - 4)), b = position(m + 12);
        double r = Math.PI / 180, d = (b[1] - a[1]) * r;
        double y = Math.sin(d) * Math.cos(b[0] * r);
        double x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos(d);
        return (Math.atan2(y, x) / r + 360) % 360;
    }

    // ---------- teardown ----------

    private void destroyMap() {
        running = false;
        if (mapView == null) return;
        try {
            WebView web = getBridge().getWebView();
            web.setBackgroundColor(PAGE_BG);
            ViewGroup parent = (ViewGroup) mapView.getParent();
            if (parent != null) parent.removeView(mapView);
            mapView.onPause();
            mapView.onStop();
            mapView.onDestroy();
        } catch (Exception e) {
            Log.w(TAG, "destroy", e);
        }
        mapView = null;
        map = null;
        style = null;
    }

    private void emit(String event, Object data) {
        JSObject o = data instanceof JSObject ? (JSObject) data : new JSObject();
        if (data instanceof String) o.put("message", data);
        notifyListeners(event, o);
    }
}
