"use client";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Playable } from "@/lib/world";
import { getLenis } from "@/lib/lenis";
import { useHoldOverlay } from "@/lib/overlay";
import VideoPlayer from "./VideoPlayer";
import Portal from "./Portal";

interface Props {
  items: Playable[];
  index: number | null;
  onClose: () => void;
  onChange: (i: number) => void;
}

/** Full-screen in-site viewer with prev/next. Used for works and episodes. */
export default function PlayerModal({ items, index, onClose, onChange }: Props) {
  const open = index !== null;
  useHoldOverlay(open);
  const item = index !== null ? items[index] : null;
  const media = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    getLenis()?.stop();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onChange((index! + 1) % items.length);
      if (e.key === "ArrowLeft") onChange((index! - 1 + items.length) % items.length);
    };
    window.addEventListener("keydown", key);
    return () => {
      getLenis()?.start();
      window.removeEventListener("keydown", key);
    };
  }, [open, index, items.length, onClose, onChange]);

  const portrait = item?.ratio === "9/16";

  return (
    <Portal>
    <AnimatePresence>
      {item && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={item.title}
          data-lenis-prevent
          className="fixed inset-0 z-[80] overflow-y-auto bg-bg/95 backdrop-blur-md"
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="mx-auto flex min-h-full max-w-6xl flex-col items-center justify-center gap-8 px-6 py-20 md:flex-row md:gap-12">
            <div
              ref={media}
              className="w-full overflow-hidden rounded-sm bg-black ring-1 ring-line"
              style={
                portrait
                  ? { aspectRatio: "9/16", maxWidth: 380, maxHeight: "78vh" }
                  : { aspectRatio: item.ratio, maxWidth: 860, flex: "1 1 0" }
              }
            >
              <VideoPlayer item={item} />
            </div>
            <div className="w-full md:w-80 md:shrink-0">
              <p className="mono text-accent">
                {item.kicker} · {String((index ?? 0) + 1).padStart(2, "0")}/{String(items.length).padStart(2, "0")}
              </p>
              <h3 className="mt-3 text-5xl leading-[0.95] md:text-6xl">{item.title}</h3>
              <p className="mt-5 text-lg leading-relaxed text-fg/75">{item.description}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button onClick={() => media.current?.requestFullscreen?.()} className="mono rounded-full bg-accent px-6 py-3 font-bold text-black">
                  Full screen
                </button>
              </div>
              {items.length > 1 && (
                <div className="mono mt-10 flex gap-6 text-mute">
                  <button className="hover:text-fg" onClick={() => onChange((index! - 1 + items.length) % items.length)}>← Prev</button>
                  <button className="hover:text-fg" onClick={() => onChange((index! + 1) % items.length)}>Next →</button>
                </div>
              )}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="mono fixed right-6 top-5 z-10 rounded-full border border-line bg-bg/70 px-5 py-3 backdrop-blur md:right-10">
            Close ✕
          </button>
        </motion.div>
      )}
    </AnimatePresence>
    </Portal>
  );
}
