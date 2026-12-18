"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/** Pointer-driven 3D tilt. Does nothing on touch or with reduced motion. */
export function TiltCard({ children, className, max = 7 }: { children: React.ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const ok = () => typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && window.matchMedia("(hover: hover)").matches;

  function move(e: React.PointerEvent) {
    const el = ref.current;
    if (!el || !ok()) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `rotateY(${x * max}deg) rotateX(${-y * max}deg) translateZ(0)`;
    el.style.setProperty("--mx", `${(x + 0.5) * 100}%`);
    el.style.setProperty("--my", `${(y + 0.5) * 100}%`);
  }
  function leave() { if (ref.current) ref.current.style.transform = ""; }

  return (
    <div className="tilt-scene">
      <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={cn("tilt relative", className)}>
        {children}
      </div>
    </div>
  );
}
