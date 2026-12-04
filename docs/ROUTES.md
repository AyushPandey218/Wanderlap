# Route catalogue

- **Source:** OpenStreetMap data, routed with the FOSSGIS OSRM bicycle profile (`routing.openstreetmap.de/routed-bike`). Generated offline by `scripts/build-routes.mjs`; the app never calls the router.
- **Layout:** `src/data/routes/stage-NN.json`, one file per stage, loaded on demand. Each route: `id`, `city`, `country`, `name` (longest Latin-script street; `localName` when the best street is non-Latin), `length` (m), `turns`, `line` (encoded polyline, precision 5), `maneuvers` (`at` metres along the line, `type`, `modifier`, `name`).
- **Selection:** start near a city centre, finish 62–74% of the stage distance away in a random direction; kept only if both ends snap within 250 m of a road and the routed length is within ±12% of the stage target.
- **Stages:** 26 × 16 routes, 3.0 km → 30.0 km. Cities: `scripts/cities.mjs`.
- **Licence:** route geometry and instructions are OpenStreetMap-derived and licensed ODbL 1.0, separate from the app's MIT licence. Keep the in-app attribution.
