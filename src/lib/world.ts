export type Ratio = "9/16" | "16/9" | "1/1";

/**
 * How a video is played inside the site. Swap per item, no code changes needed:
 *  - youtube: unlisted YouTube id, played in an in-site player
 *  - embed:   iframe URL from Bunny Stream / Cloudflare Stream / Vimeo
 *  - hls:     .m3u8 stream URL (Bunny / Cloudflare / Mux)
 *  - file:    mp4 in /public (keep these small, previews only)
 */
export type VideoSource =
  | { type: "youtube"; id: string }
  | { type: "embed"; url: string }
  | { type: "hls"; src: string }
  | { type: "file"; src: string };

export interface Playable {
  id: string;
  title: string;
  kicker: string;
  description: string;
  hue: number; // tints generated artwork until real posters exist
  ratio: Ratio;
  poster?: string; // /public path
  preview?: string; // short looping mp4 in /public/previews, plays on hover
  video?: VideoSource; // full video; if missing the player shows "coming soon"
}

export type WorldId = "movies" | "brands" | "albums" | "shorts" | "series" | "casting";

export interface World {
  id: WorldId;
  title: string;
  sub?: string;
  blurb: string;
  hue: number;
  kind: "works" | "series" | "casting";
  preview?: string;
  poster?: string;
}

export const worlds: World[] = [
  { id: "movies", title: "Movies", blurb: "Feature films and cinema work.", hue: 18, kind: "works", poster: "/worlds/movies.webp" },
  { id: "brands", title: "Brand Ads & UGC", blurb: "Product branding and campaigns.", hue: 190, kind: "works", poster: "/worlds/brands.webp" },
  { id: "albums", title: "Music Albums", blurb: "Album songs and music videos.", hue: 275, kind: "works", poster: "/worlds/albums.webp" },
  { id: "shorts", title: "Short & AI Films", blurb: "Short films and AI-driven stories.", hue: 330, kind: "works", poster: "/worlds/shorts.webp" },
  { id: "series", title: "Our Series", sub: "Vizag City of Demons", blurb: "The original series. Walk the city.", hue: 205, kind: "series", poster: "/worlds/series.webp" },
  { id: "casting", title: "Casting Call & Emerging Talent", blurb: "Acting, cinematography, editing, VFX.", hue: 40, kind: "casting", poster: "/worlds/casting.webp" },
];

export interface Work extends Playable {
  world: WorldId;
  year: string;
}

// TODO(content): placeholders. Replace with real titles, posters, previews and video sources.
const yt = (id: string): VideoSource => ({ type: "youtube", id });
const ytThumb = (id: string) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;

const w = (
  world: WorldId,
  n: number,
  title: string,
  ratio: Ratio,
  hue: number,
  description: string,
): Work => ({
  id: `${world}-${n}`,
  world,
  title,
  kicker: worlds.find((x) => x.id === world)!.title,
  ratio,
  hue,
  year: "2026",
  description,
});

export const works: Work[] = [
  w("movies", 1, "Movie One", "16/9", 18, "Placeholder: feature film showcase."),
  w("movies", 2, "Movie Two", "9/16", 8, "Placeholder: teaser cut."),
  w("movies", 3, "Movie Three", "16/9", 30, "Placeholder: trailer."),
  { ...w("brands", 1, "Thums Up: AI Ad Film", "16/9", 190, "An AI-made advertisement."), video: yt("XhR8S1vqOJg"), poster: ytThumb("XhR8S1vqOJg") },
  w("brands", 2, "Brand Ad Two", "1/1", 170, "Placeholder: UGC campaign."),
  w("brands", 3, "Brand Ad Three", "16/9", 210, "Placeholder: brand promotion."),
  w("albums", 1, "Album Song One", "16/9", 275, "Placeholder: album song."),
  w("albums", 2, "Album Song Two", "16/9", 300, "Placeholder: music video."),
  w("albums", 3, "Album Song Three", "9/16", 255, "Placeholder: lyric teaser."),
  { ...w("shorts", 1, "I'm Right Here", "16/9", 330, "A short film."), video: yt("GUSfxoSuzv8"), poster: ytThumb("GUSfxoSuzv8") },
  { ...w("shorts", 2, "A Mirror in the Village", "16/9", 350, "A short film."), video: yt("BouoBPOgdwc"), poster: ytThumb("BouoBPOgdwc") },
];

export interface Episode extends Playable {
  n: number;
  /** Story name of the location (from the series) */
  location: string;
  /** Real place in Visakhapatnam the episode is pinned to */
  geo: { place: string; short: string; area: string; lat: number; lon: number };
  /** Extra stills from the episode (9:16), shown in the episode card */
  stills: string[];
  /** Beacon / accent colour on the map */
  color: string;
  /** Camera angle when this episode is selected: azimuth (rad, 0 = looking north from the south, + turns toward east), polar (rad from straight down), distance (km) */
  cam: { az: number; polar: number; dist: number };
}

// The five episodes: titles come from the client's stills; the YouTube ids and their order are from the client's earlier
// site ("existing provisional order, not independently verified"). The pin on the map for each episode is still a
// PROPOSAL, to be confirmed with the client. EP2's title is a placeholder (no still names it).
export const episodes: Episode[] = [
  { id: "ep1", n: 1, title: "The Vizag City of Demons", location: "Coastal city", kicker: "Episode 01", ratio: "9/16", hue: 200, color: "#4de1ff", cam: { az: 1.15, polar: 1.22, dist: 1.7 },
    poster: "/series/ep1-poster.webp", stills: ["/series/ep1-a.webp", "/series/ep1-b.webp", "/series/ep1-c.webp", "/series/ep1-d.webp"],
    video: yt("M5xdDCZYe-M"),
    geo: { place: "RK Beach", short: "RK Beach", area: "Beach Road", lat: 17.7121, lon: 83.3222 },
    description: "Where the story begins: the Vizag coast, and the first sign that the city is not what it seems." },
  { id: "ep2", n: 2, title: "City Junction", location: "City junction", kicker: "Episode 02", ratio: "9/16", hue: 28, color: "#ffb347", cam: { az: -0.7, polar: 1.24, dist: 1.5 },
    poster: "/series/ep2-main.webp", stills: ["/series/ep2-a.webp", "/series/ep2-b.webp", "/series/ep2-c.webp", "/series/ep2-d.webp"],
    video: yt("8Ae79AH93gU"),
    geo: { place: "Jagadamba Junction", short: "Jagadamba", area: "City centre", lat: 17.7124, lon: 83.303 },
    description: "At the clock-tower junction the city starts to change, and Gaalak steps in." },
  { id: "ep3", n: 3, title: "Harbor of the Dead", location: "Harbor of the Dead", kicker: "Episode 03", ratio: "9/16", hue: 350, color: "#ff4a5e", cam: { az: 3.55, polar: 1.18, dist: 1.8 },
    poster: "/series/ep3-main.webp", stills: ["/series/ep3-a.webp", "/series/ep3-b.webp", "/series/ep3-c.webp", "/series/ep3-d.webp"],
    video: yt("AVKxj6ZiTuQ"),
    geo: { place: "Visakhapatnam Port", short: "Vizag Port", area: "Ross Hill & the harbour", lat: 17.6935, lon: 83.2905 },
    description: "Something stirs in the port. Gaalak, Viswa and Sparky uncover a threat that rose from the harbour." },
  { id: "ep4", n: 4, title: "Operation Kraken Turtle", location: "Stadium / harbor", kicker: "Episode 04", ratio: "9/16", hue: 160, color: "#7dffb0", cam: { az: 2.45, polar: 1.22, dist: 1.7 },
    poster: "/series/ep4-main.webp", stills: ["/series/ep4-a.webp", "/series/ep4-b.webp", "/series/ep4-c.webp", "/series/ep4-d.webp"],
    video: yt("KcWdS9NDyfo"),
    geo: { place: "ACA-VDCA Cricket Stadium", short: "Cricket Stadium", area: "Madhurawada", lat: 17.7974, lon: 83.3522 },
    description: "The Kraken Turtle surfaces. The team has one night to stop it." },
  { id: "ep5", n: 5, title: "Storm of Saaho", location: "Storm of Saaho", kicker: "Episode 05", ratio: "9/16", hue: 270, color: "#b48cff", cam: { az: 1.5, polar: 1.2, dist: 1.8 },
    poster: "/series/ep5-main.webp", stills: ["/series/ep5-a.webp", "/series/ep5-b.webp", "/series/ep5-c.webp", "/series/ep5-d.webp"],
    video: yt("TX2zmdaWkHo"),
    geo: { place: "Kailasagiri", short: "Kailasagiri", area: "Hilltop park", lat: 17.75, lon: 83.3397 },
    description: "The storm breaks over Vizag, and everything comes down to the hilltop." },
];
