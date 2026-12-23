import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { CHAPTERS, chapterAt, storyBeats } from "../src/story/storyBeats.js";
import { pickLandmarks, trimStory } from "../src/journey/landmarks.js";

const route = {
  name: "River Loop", city: "Kyoto", country: "Japan", length: 4000,
  maneuvers: [
    { type: "depart", modifier: "", name: "First Street", at: 0 },
    { type: "turn", modifier: "left", name: "", at: 1200 },
    { type: "turn", modifier: "right", name: "Third Street", at: 1900 },
    { type: "arrive", modifier: "", name: "", at: 4000 },
  ],
};
const sight = (at, kind, over = {}) => ({ name: `${kind} ${at}`, kind, desc: "A sight", at, pos: [35, 135], ...over });

test("story: four chapters cover the whole route, with or without sights", () => {
  for (const landmarks of [[], [sight(1500, "Bridge")]]) {
    const beats = storyBeats(route, landmarks);
    assert.equal(beats.length, CHAPTERS);
    assert.equal(beats[0].from, 0);
    assert.equal(beats.at(-1).to, route.length);
    for (let i = 1; i < beats.length; i++) assert.equal(beats[i].from, beats[i - 1].to);
    for (const b of beats) assert.ok(b.title && b.text && b.kind);
  }
});

test("story: a chapter tells the best sight of its quarter and credits Wikipedia", () => {
  const beats = storyBeats(route, [sight(100, "University"), sight(700, "Museum", { story: "It opened in 1897." }), sight(3999, "Tower")]);
  assert.deepEqual([beats[0].title, beats[0].text, beats[0].at, beats[0].source], ["Museum 700", "It opened in 1897.", 700, "Wikipedia"]);
  assert.deepEqual([beats[3].title, beats[3].text], ["Tower 3999", "A sight"]);
  assert.equal(beats[1].source, null);
});

test("story: chapters without a sight only say what the route data says", () => {
  const [opening, path, street, finale] = storyBeats(route, []);
  assert.equal(opening.text, "4.0 km through Kyoto, Japan. It begins on First Street.");
  assert.equal(path.title, "Cycle path");
  assert.match(path.text, /Turn right onto Third Street comes next/);
  assert.equal(street.title, "Third Street");
  assert.match(finale.text, /^Third Street leads to the finish of River Loop/);
  assert.match(storyBeats(route, [], "mi")[0].text, /^2\.5 mi/);
});

test("story: every shipped route has four chapters that can be told offline", () => {
  const dir = new URL("../src/data/routes/", import.meta.url);
  for (const file of readdirSync(dir)) for (const raw of JSON.parse(readFileSync(new URL(file, dir)))) {
    const length = raw.maneuvers.at(-1).at;
    for (const b of storyBeats({ ...raw, length }, [])) assert.ok(b.title && b.text && !/undefined|NaN|null/.test(b.title + b.text), `${raw.id}: ${b.title} — ${b.text}`);
  }
});

test("story: the chapter follows the distance", () => {
  const beats = storyBeats(route, []);
  assert.deepEqual([-5, 0, 999, 1000, 2500, 4000, 9000].map((m) => chapterAt(beats, m)), [0, 0, 0, 1, 2, 3, 3]);
});

test("story text: tidied and cut at a sentence end", () => {
  assert.equal(trimStory("The bridge ( ; ) opened\nin 1903.  It is long."), "The bridge opened in 1903. It is long.");
  assert.equal(trimStory("The tower (Japanese) stands. It is tall."), "The tower (Japanese) stands. It is tall.");
  const two = trimStory(`${"a".repeat(100)}. ${"b ".repeat(200)}`);
  assert.equal(two, `${"a".repeat(100)}.`);
  const long = trimStory("word ".repeat(100));
  assert.ok(long.length <= 240 && long.endsWith("word…"));
  assert.equal(trimStory(undefined), "");
});

test("landmarks keep the article title, so the right article is looked up", () => {
  const [l] = pickLandmarks([{ title: "Campbell House (Toronto)", desc: "historic house museum", d: 10, at: 500, pos: [43, -79] }]);
  assert.equal(l.name, "Campbell House");
  assert.equal(l.title, "Campbell House (Toronto)");
});
