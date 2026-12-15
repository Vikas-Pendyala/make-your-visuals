"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Renders children into document.body so overlays escape the page's stacking contexts. */
export default function Portal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}
