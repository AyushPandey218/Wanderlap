// MapLibre 6 loads its tile worker from a URL; bundle it so it works offline in the app shell.
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
maplibregl.setWorkerUrl(workerUrl);
export default maplibregl;
