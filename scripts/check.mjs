import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const required = [
  "index.html",
  "styles.css",
  "app.js",
  "dates.js",
  "storage.js",
  "sw.js",
  "manifest.webmanifest",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "og.jpg",
];

for (const file of required) {
  if (!existsSync(resolve(root, file))) {
    throw new Error("Missing required file: " + file);
  }
}

const manifest = JSON.parse(readFileSync(resolve(root, "manifest.webmanifest"), "utf8"));
if (manifest.name !== "GRATITUDE") throw new Error("manifest name must be GRATITUDE");
if (manifest.short_name !== "GRATITUDE") throw new Error("manifest short_name must be GRATITUDE");
if (manifest.display !== "standalone") throw new Error("manifest display must be standalone");

const html = readFileSync(resolve(root, "index.html"), "utf8");
for (const needle of [
  "<title>GRATITUDE</title>",
  'apple-mobile-web-app-title" content="GRATITUDE"',
  "apple-mobile-web-app-capable",
  "apple-touch-icon.png",
  "manifest.webmanifest",
  "viewport-fit=cover",
  'property="og:image" content="https://nilorosales.github.io/gratitude/og.jpg"',
  'href="./styles.css"',
  'src="./dates.js"',
  'src="./storage.js"',
  'src="./app.js"',
  'href="./manifest.webmanifest"',
]) {
  if (!html.includes(needle)) throw new Error("index.html missing: " + needle);
}

const sw = readFileSync(resolve(root, "sw.js"), "utf8");
if (!sw.includes('"./storage.js"')) throw new Error("sw.js must cache ./storage.js");
if (!sw.includes('const CACHE = "gratitude-v3"')) throw new Error("sw.js cache version must be bumped");
if ([...sw.matchAll(/["'](\/[^"']*)["']/g)].length) {
  throw new Error("sw.js must keep relative ./ paths");
}

console.log("build check ok");
