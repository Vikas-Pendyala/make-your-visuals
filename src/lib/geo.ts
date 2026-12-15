// Real-world geography for the Vizag map. Same projection used by scripts that built src/data/vizag.json.
// Map data (c) OpenStreetMap contributors (ODbL).
export const CENTER = { lat: 17.74, lon: 83.3 };
const KX = 106.02662201153329; // km per degree of longitude at the centre latitude
const KY = 110.57; // km per degree of latitude
export const MAP_SIZE = { w: 31.8, h: 26.5 }; // km

/** lat/lon -> local km, x east, y north, origin at the map centre */
export const project = (lat: number, lon: number): [number, number] => [(lon - CENTER.lon) * KX, (lat - CENTER.lat) * KY];

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

/** Quiet landmark labels around the map (coordinates from OpenStreetMap). */
export const landmarks: Place[] = [
  { name: "Rushikonda", lat: 17.7818, lon: 83.3857 },
  { name: "INS Kursura Submarine Museum", lat: 17.7173, lon: 83.3301 },
  { name: "Simhachalam Hill", lat: 17.7668, lon: 83.261 },
  { name: "Dolphin's Nose", lat: 17.6785, lon: 83.2927 },
  { name: "Yarada Beach", lat: 17.6535, lon: 83.2641 },
  { name: "Gangavaram Port", lat: 17.659, lon: 83.2075 },
  { name: "Steel Plant", lat: 17.6188, lon: 83.1939 },
  { name: "Thotlakonda", lat: 17.8222, lon: 83.4143 },
];

/** Hills used to raise the terrain. radius in km, height 0..1 (exaggerated for the 3D view). */
export const hills: { lat: number; lon: number; r: number; h: number }[] = [
  { lat: 17.75, lon: 83.3397, r: 1.7, h: 0.9 }, // Kailasagiri
  { lat: 17.7795, lon: 83.34, r: 2.3, h: 0.6 }, // Kambalakonda
  { lat: 17.7668, lon: 83.261, r: 3.3, h: 0.85 }, // Simhachalam
  { lat: 17.665, lon: 83.265, r: 2.4, h: 0.7 }, // Yarada hills
  { lat: 17.6785, lon: 83.2927, r: 0.9, h: 0.55 }, // Dolphin's Nose
  { lat: 17.6904, lon: 83.2871, r: 0.55, h: 0.4 }, // Ross Hill
  { lat: 17.785, lon: 83.38, r: 1.7, h: 0.6 }, // Rushikonda
  { lat: 17.822, lon: 83.41, r: 1.5, h: 0.6 }, // Thotlakonda
  { lat: 17.84, lon: 83.22, r: 5.5, h: 0.6 }, // Eastern Ghats foothills (north-west)
  { lat: 17.63, lon: 83.25, r: 3.2, h: 0.4 }, // southern ridge
];

/** Dense urban areas that get extra city lights. */
export const urban: { lat: number; lon: number; r: number; n: number }[] = [
  { lat: 17.7124, lon: 83.303, r: 2.4, n: 9000 }, // Jagadamba / city centre
  { lat: 17.7229, lon: 83.2909, r: 1.8, n: 4000 }, // Railway station
  { lat: 17.6905, lon: 83.215, r: 2.6, n: 6000 }, // Gajuwaka
  { lat: 17.7974, lon: 83.3522, r: 2.3, n: 4500 }, // Madhurawada
  { lat: 17.7818, lon: 83.38, r: 1.4, n: 2500 }, // Rushikonda IT hub
  { lat: 17.7478, lon: 83.2612, r: 2.2, n: 4000 }, // Tenneti / NAD
  { lat: 17.7726, lon: 83.2433, r: 1.5, n: 2500 }, // Simhachalam
  { lat: 17.6188, lon: 83.1939, r: 1.6, n: 2000 }, // Steel plant
];
