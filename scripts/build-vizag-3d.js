// Builds src/data/vizag-city.json: real OpenStreetMap buildings and streets around the five episode locations,
// in the same local-km projection as src/lib/geo.ts (x east, y north, origin at the map centre).
//
//   node scripts/build-vizag-3d.js          downloads (once, cached in scripts/osm/) and builds
//
// Data (c) OpenStreetMap contributors, ODbL. Keep the attribution visible where the map is shown.
const fs = require("fs");
const path = require("path");

const SITES = [
  { name: "RK Beach", lat: 17.7121, lon: 83.3222 },
  { name: "Jagadamba", lat: 17.7124, lon: 83.303 },
  { name: "Port", lat: 17.6935, lon: 83.2905 },
  { name: "Stadium", lat: 17.7974, lon: 83.3522 },
  { name: "Kailasagiri", lat: 17.75, lon: 83.3397 },
];
const RADIUS = 1250; // metres around each location
const CENTER = { lat: 17.74, lon: 83.3 };
const KX = 106.02662201153329;
const KY = 110.57;
const proj = (lat, lon) => [(lon - CENTER.lon) * KX, (lat - CENTER.lat) * KY];
const OUT = path.join(__dirname, "osm");
fs.mkdirSync(OUT, { recursive: true });

const MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
async function overpass(file, body) {
  const f = path.join(OUT, file);
  if (fs.existsSync(f) && fs.statSync(f).size > 1000) return JSON.parse(fs.readFileSync(f, "utf8"));
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = MIRRORS[attempt % MIRRORS.length];
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": "VisualWorldSite/1.0 (build script)", "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(body),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const txt = await res.text();
      fs.writeFileSync(f, txt);
      console.log("downloaded", file, (txt.length / 1e6).toFixed(1) + " MB");
      return JSON.parse(txt);
    } catch (e) {
      console.log("retry", file, e.message);
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
    }
  }
  throw new Error("could not download " + file);
}

const r4 = (v) => Math.round(v * 10000) / 10000;
const buildings = [];
const roads = [];
const seenB = new Set();
const seenR = new Set();

function orientedBox(pts) {
  // longest edge gives the orientation; extents measured in that frame
  let best = 0;
  let ang = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const l = Math.hypot(dx, dy);
    if (l > best) {
      best = l;
      ang = Math.atan2(dy, dx);
    }
  }
  const c = Math.cos(-ang);
  const s = Math.sin(-ang);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) {
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    x0 = Math.min(x0, rx); x1 = Math.max(x1, rx); y0 = Math.min(y0, ry); y1 = Math.max(y1, ry);
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  return { x: cx * ca - cy * sa, y: cx * sa + cy * ca, w: x1 - x0, d: y1 - y0, rot: ang };
}

(async () => {
  for (let i = 0; i < SITES.length; i++) {
    const s = SITES[i];
    const b = await overpass(`b${i}.json`, `[out:json][timeout:120];way["building"](around:${RADIUS},${s.lat},${s.lon});out geom;`);
    await new Promise((r) => setTimeout(r, 2500));
    const r = await overpass(`r${i}.json`, `[out:json][timeout:120];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link)$"](around:${RADIUS + 150},${s.lat},${s.lon});out geom;`);
    await new Promise((res) => setTimeout(res, 2500));

    for (const w of b.elements) {
      if (seenB.has(w.id) || !w.geometry || w.geometry.length < 4) continue;
      seenB.add(w.id);
      const pts = w.geometry.map((g) => proj(g.lat, g.lon));
      const o = orientedBox(pts);
      const wm = o.w * 1000;
      const dm = o.d * 1000;
      if (wm < 3 || dm < 3 || wm > 400 || dm > 400) continue;
      const t = w.tags || {};
      let h = parseFloat(t.height) || (parseFloat(t["building:levels"]) || 0) * 3.2;
      if (!h) h = 6 + ((w.id * 2654435761) % 1000) / 1000 * 8;
      buildings.push([r4(o.x), r4(o.y), Math.round(wm * 10) / 10, Math.round(dm * 10) / 10, Math.round(o.rot * 1000) / 1000, Math.round(h * 10) / 10]);
    }
    for (const w of r.elements) {
      if (seenR.has(w.id) || !w.geometry || w.geometry.length < 2) continue;
      seenR.add(w.id);
      const h = w.tags.highway;
      const cls = /^(motorway|trunk|primary)/.test(h) ? 0 : /^(secondary|tertiary)/.test(h) ? 1 : h === "service" || h === "living_street" ? 3 : 2;
      const flat = [cls];
      let px = null, py = null;
      for (const g of w.geometry) {
        const [x, y] = proj(g.lat, g.lon);
        // drop points closer than 3 m to keep the file small
        if (px !== null && Math.hypot(x - px, y - py) < 0.003) continue;
        flat.push(r4(x), r4(y));
        px = x; py = y;
      }
      if (flat.length >= 5) roads.push(flat);
    }
    console.log(s.name, "buildings", buildings.length, "roads", roads.length);
  }
  const outFile = path.join(__dirname, "..", "src", "data", "vizag-city.json");
  fs.writeFileSync(outFile, JSON.stringify({ sites: SITES.map((s) => proj(s.lat, s.lon).map(r4)), buildings, roads }));
  console.log("wrote", outFile, (fs.statSync(outFile).size / 1e6).toFixed(2) + " MB");
})();
