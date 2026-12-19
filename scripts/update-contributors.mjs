import { readFileSync, writeFileSync } from "node:fs";

const { GH_TOKEN, GITHUB_REPOSITORY } = process.env;
if (!GH_TOKEN || !GITHUB_REPOSITORY) throw Error("Missing GitHub Actions environment");
const owner = GITHUB_REPOSITORY.split("/")[0];
const profiles = new Map();
for (let page = 1; ; page++) {
  const url = "https://api.github.com/repos/" + GITHUB_REPOSITORY +
    "/contributors?per_page=100&page=" + page;
  const res = await fetch(url, {
    headers: { Authorization: "Bearer " + GH_TOKEN, Accept: "application/vnd.github+json" }
  });
  if (!res.ok) throw Error("Contributor lookup failed: " + res.status);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw Error("Unexpected response");
  for (const { type, login } of rows) {
    if (type === "User" && /^[a-z0-9-]+$/i.test(login)) profiles.set(login.toLowerCase(), login);
  }
  if (rows.length < 100) break;
}
if (!profiles.size) throw Error("Empty contributor list; keeping existing credits");

const names = { ayushpandey218: "Ayush Pandey" };
const people = [...profiles.values()].sort((a, b) =>
  Number(b.toLowerCase() === owner.toLowerCase()) - Number(a.toLowerCase() === owner.toLowerCase()) ||
  a.localeCompare(b, "en"));
const links = people.map(login => {
  const url = "https://github.com/" + login;
  const label = Object.hasOwn(names, login.toLowerCase()) ? names[login.toLowerCase()] : login;
  return '  <a href="' + url + '"><img src="' + url +
    '.png?size=80" width="36" height="36" align="middle" alt=""> ' + label + '</a>';
});
const readme = readFileSync("README.md", "utf8");
const start = "<!-- contributors:start -->";
const end = "<!-- contributors:end -->";
if (readme.split(start).length !== 2 || readme.split(end).length !== 2 ||
    readme.indexOf(end) < readme.indexOf(start)) throw Error("Check contributor markers");
const nl = readme.includes("\r\n") ? "\r\n" : "\n";
const block = ['<p align="left">', links.join(nl + "  &nbsp;&nbsp;·&nbsp;&nbsp;" + nl), "</p>"];
const next = readme.slice(0, readme.indexOf(start) + start.length) + nl +
  block.join(nl) + nl + readme.slice(readme.indexOf(end));
if (next !== readme) writeFileSync("README.md", next);
