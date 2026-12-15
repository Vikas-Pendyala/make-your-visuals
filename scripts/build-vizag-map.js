// Rebuilds src/data/vizag.json (the real Visakhapatnam coastline and roads for the 3D series map).
//
// 1. Download OpenStreetMap data with the Overpass API into scripts/osm/ (use a descriptive User-Agent):
//    coast.json : [out:json][timeout:120];way["natural"="coastline"](17.55,83.08,17.95,83.55);out geom;
//    roads.json : [out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](17.60,83.12,17.88,83.48);out geom qt;
// 2. Run:  node scripts/build-vizag-map.js
//
// Map data (c) OpenStreetMap contributors, ODbL. Keep the attribution visible on the map.
// If you change the bounds below, update CENTER / MAP_SIZE in src/lib/geo.ts to match.
// Projects OpenStreetMap coast + roads into compact local-km coordinates for the 3D Vizag map.
// Data (c) OpenStreetMap contributors, ODbL.
const fs = require("fs");
const B = { latS: 17.62, latN: 17.86, lonW: 83.15, lonE: 83.45 };
const cLat = (B.latS + B.latN) / 2;
const cLon = (B.lonW + B.lonE) / 2;
const kx = 111.32 * Math.cos((cLat * Math.PI) / 180);
const ky = 110.57;
const proj = (lat, lon) => [(lon - cLon) * kx, (lat - cLat) * ky];
const W = (B.lonE - B.lonW) * kx;
const H = (B.latN - B.latS) * ky;

function rdp(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1e-9;
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
    if (d > max) { max = d; idx = i; }
  }
  if (max > tol) {
    const l = rdp(pts.slice(0, idx + 1), tol);
    const r = rdp(pts.slice(idx), tol);
    return l.slice(0, -1).concat(r);
  }
  return [pts[0], pts[pts.length - 1]];
}

const overlaps = (pts, m = 1.5) => {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 > -W / 2 - m && x0 < W / 2 + m && y1 > -H / 2 - m && y0 < H / 2 + m;
};
const flat = (pts) => pts.flatMap(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);

const coast = [];
for (const w of require("./osm/coast.json").elements) {
  const pts = w.geometry.map((g) => proj(g.lat, g.lon));
  if (!overlaps(pts)) continue;
  coast.push(flat(rdp(pts, 0.008)));
}

const roads = { major: [], secondary: [], tertiary: [] };
for (const w of require("./osm/roads.json").elements) {
  const pts = w.geometry.map((g) => proj(g.lat, g.lon));
  if (!overlaps(pts, 0)) continue;
  const h = w.tags.highway;
  const cls = h === "primary" || h === "trunk" || h === "motorway" ? "major" : h;
  roads[cls].push(flat(rdp(pts, h === "tertiary" ? 0.03 : 0.015)));
}

const out = {
  attribution: "© OpenStreetMap contributors (ODbL)",
  center: { lat: cLat, lon: cLon },
  size: { w: +W.toFixed(3), h: +H.toFixed(3) },
  coast,
  roads,
};
fs.mkdirSync(require("path").join(__dirname, "../src/data"), { recursive: true });
fs.writeFileSync(require("path").join(__dirname, "../src/data/vizag.json"), JSON.stringify(out));
const cnt = (a) => a.reduce((s, x) => s + x.length / 2, 0);
console.log("size km", W.toFixed(1), H.toFixed(1), "| coast ways", coast.length, "pts", cnt(coast), "| roads", roads.major.length, roads.secondary.length, roads.tertiary.length, "pts", cnt(roads.major) + cnt(roads.secondary) + cnt(roads.tertiary));
console.log("file bytes", fs.statSync(require("path").join(__dirname, "../src/data/vizag.json")).size);
console.log("kx", kx, "ky", ky, "center", cLat, cLon);
