"use client";
import { Component, type ReactNode } from "react";

/** If a 3D scene throws (a graphics card that cannot run it), tell the page so it can show its simpler version instead of a blank screen. */
export default class SceneBoundary extends Component<{ children: ReactNode; onError: (e: unknown) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("Scene failed, showing the simple version:", e);
    this.props.onError(e);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
