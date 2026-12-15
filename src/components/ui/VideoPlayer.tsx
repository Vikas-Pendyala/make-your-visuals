"use client";
import { useEffect, useRef } from "react";
import type { Playable, VideoSource } from "@/lib/world";

export const artwork = (hue: number) =>
  `radial-gradient(120% 90% at 20% 10%, hsl(${hue} 90% 50%) 0%, hsl(${(hue + 40) % 360} 60% 13%) 55%, #05080d 100%)`;

function Hls({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (v.canPlayType("application/vnd.apple.mpegurl")) {
      v.src = src;
      return;
    }
    let destroy: (() => void) | undefined;
    import("hls.js").then(({ default: Hls }) => {
      if (!Hls.isSupported()) return;
      const h = new Hls();
      h.loadSource(src);
      h.attachMedia(v);
      destroy = () => h.destroy();
    });
    return () => destroy?.();
  }, [src]);
  return <video ref={ref} controls autoPlay playsInline className="h-full w-full bg-black object-contain" />;
}

function Source({ v }: { v: VideoSource }) {
  switch (v.type) {
    case "youtube":
      return (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1&playsinline=1&autoplay=1`}
          title="Video"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0"
        />
      );
    case "embed":
      return <iframe src={v.url} title="Video" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen className="h-full w-full border-0" />;
    case "hls":
      return <Hls src={v.src} />;
    case "file":
      return <video src={v.src} controls autoPlay playsInline className="h-full w-full bg-black object-contain" />;
  }
}

/** Plays whichever source the item has, inside the site. Shows a styled "coming soon" frame otherwise. */
export default function VideoPlayer({ item }: { item: Playable }) {
  if (item.video) return <Source key={item.id} v={item.video} />;
  return (
    <div className="relative flex h-full w-full items-center justify-center" style={{ background: artwork(item.hue) }}>
      {item.poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <span className="mono relative rounded-full border border-line bg-black/50 px-5 py-3 backdrop-blur">Video coming soon</span>
    </div>
  );
}
