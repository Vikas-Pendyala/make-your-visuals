"use client";
import { episodes } from "@/lib/world";
import { landmarks } from "@/lib/geo";
import type { LabelStore } from "@/components/three/VizagScene";

/**
 * Page-level labels for the 3D map. The scene moves these DOM elements itself, in the same frame as the
 * camera (so they never trail it); this layer only renders them and registers them in `store`.
 */
export default function VizagLabels({ store, sel, onSelect }: { store: React.RefObject<LabelStore>; sel: number; onSelect: (i: number) => void }) {
  const register = (i: number) => (el: HTMLElement | null) => {
    if (store.current) store.current.els[i] = el;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {episodes.map((e, i) => {
        const active = i === sel;
        return (
          <button
            key={e.id}
            ref={register(i)}
            onClick={() => onSelect(i)}
            aria-label={`Episode ${e.n}: ${e.geo.place}`}
            className="absolute left-0 top-0 flex items-center gap-2 whitespace-nowrap opacity-0 will-change-transform"
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-bold transition-all duration-300"
              style={{
                borderColor: e.color,
                color: active ? "#000" : e.color,
                background: active ? e.color : "rgba(0,0,0,0.7)",
                boxShadow: `0 0 ${active ? 26 : 12}px ${e.color}`,
                transform: active ? "scale(1.12)" : "scale(1)",
              }}
            >
              {String(e.n).padStart(2, "0")}
            </span>
            <span className="mono hidden rounded bg-black/75 px-2.5 py-1.5 text-fg sm:block" style={{ opacity: active ? 1 : 0.85 }}>
              {e.geo.place}
            </span>
          </button>
        );
      })}
      {landmarks.map((l, k) => (
        <div
          key={l.name}
          ref={register(episodes.length + k)}
          className="mono absolute left-0 top-0 whitespace-nowrap text-[0.6rem] text-fg/80 opacity-0 will-change-transform"
          style={{ textShadow: "0 0 8px #000, 0 0 14px #000" }}
        >
          <span className="mr-1.5 inline-block h-1 w-1 rounded-full bg-fg/70 align-middle" />
          {l.name}
        </div>
      ))}
    </div>
  );
}
