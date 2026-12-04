import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { routeTitle } from "../src/journey/naming.js";
const dir = new URL("../src/data/routes/", import.meta.url);
for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const routes = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
  for (const r of routes) {
    const { name, localName } = routeTitle(r.maneuvers, r.length, r.city);
    r.name = name;
    if (localName) r.localName = localName; else delete r.localName;
  }
  writeFileSync(new URL(f, dir), JSON.stringify(routes));
}
console.log("renamed");
