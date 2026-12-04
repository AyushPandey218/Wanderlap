// Night navigation style built on OpenFreeMap's free "dark" style (OpenMapTiles schema).
export const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

const C = {
  bg: "#070b13",
  land: "#09101b",
  park: "#0b1a1c",
  water: "#0a1a30",
  minor: "#17223a",
  major: "#1f2d4a",
  casing: "#0d1524",
  path: "#1a2944",
  rail: "#141e31",
  building: "#111b2e",
  label: "#7d8ba3",
  labelMajor: "#a3b2c9",
  halo: "#05070b",
};

export function navStyle(previous, next, { buildings = true } = {}) {
  const style = structuredClone(next);
  const layers = [];
  for (const layer of style.layers) {
    const id = layer.id, paint = (layer.paint ||= {}), layout = (layer.layout ||= {});
    delete paint["fill-pattern"];
    if (id === "background") paint["background-color"] = C.bg;
    else if (id === "water") paint["fill-color"] = C.water;
    else if (id === "waterway") paint["line-color"] = C.water;
    else if (id.startsWith("landcover") || id === "landuse_residential") paint["fill-color"] = C.land;
    else if (id === "landuse_park" || id === "landcover_wood") paint["fill-color"] = C.park;
    else if (id === "building") continue; // replaced by the 3D layer below
    else if (id === "highway_path") (paint["line-color"] = C.path), (paint["line-opacity"] = 1);
    else if (id === "highway_minor") (paint["line-color"] = C.minor), (paint["line-opacity"] = 1);
    else if (id.endsWith("_casing")) paint["line-color"] = C.casing;
    else if (id === "highway_major_inner" || id === "highway_motorway_inner") paint["line-color"] = C.major;
    else if (id.endsWith("_subtle")) paint["line-color"] = C.minor;
    else if (id.startsWith("railway")) paint["line-color"] = id.endsWith("dashline") ? C.bg : C.rail;
    else if (id.startsWith("road_oneway")) continue;
    else if (layer.type === "symbol") {
      if (paint["text-color"] !== undefined) paint["text-color"] = id.startsWith("highway_name") ? C.labelMajor : C.label;
      if (paint["text-halo-color"] !== undefined) paint["text-halo-color"] = C.halo;
      if (id === "highway_name_other") layout["text-field"] = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
      if (id.startsWith("highway_name")) layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 13, 11, 18, 14];
    }
    layers.push(layer);
  }
  // Labels start after the last non-label layer (the style has an early water-label layer).
  let labelsAt = layers.length;
  for (let i = layers.length - 1; i >= 0; i--) if (layers[i].type !== "symbol") { labelsAt = i + 1; break; }
  const extrude = {
    id: "buildings-3d",
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 14,
    layout: { visibility: buildings ? "visible" : "none" },
    paint: {
      "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, C.building, 60, "#1a2742", 200, "#22345a"],
      "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14, 0, 15.5, ["coalesce", ["get", "render_height"], 8]],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.92,
      "fill-extrusion-vertical-gradient": true,
    },
  };
  const roadNames = layers.findIndex((l) => l.id === "highway_name_other");
  layers.splice(roadNames >= 0 ? roadNames : labelsAt, 0, extrude);
  style.layers = layers;
  return style;
}
