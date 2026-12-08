"use client";

import "lenis/dist/lenis.css";
import { ReactLenis } from "lenis/react";
import { useSyncExternalStore } from "react";

const query = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(query);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * Smooth wheel scrolling for the page. Off on the server and under reduced motion, where it isn't mounted
 * at all and the page keeps native scrolling. Text areas and panels that scroll on their own stay native.
 * Clicking a link to another page stops any scroll still easing, so the next page starts at the top.
 */
export function SmoothScroll() {
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
  if (reduced) return null;
  return <ReactLenis root options={{ lerp: 0.12, allowNestedScroll: true, stopInertiaOnNavigate: true }} />;
}
