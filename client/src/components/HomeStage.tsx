"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { SceneGate } from "./scene/SceneGate";
import { SearchBar } from "./SearchBar";
import { siteCopy } from "@/content/site";

// Scroll ranges (0..1) in which each chapter is visible.
const RANGES: [number, number][] = [[-1, 0.21], [0.27, 0.49], [0.55, 0.75], [0.81, 2]];
const FADE = 0.05;

const CHAPTERS = [
  { label: "Morning", title: "Wake up slowly", text: "Mist lifts off the hills and the first light reaches the porch. Nobody is in a hurry here.", side: "left" },
  { label: "Afternoon", title: "Days with nothing to do", text: "Walk, read, nap, repeat. Your cottage is private, and the rest of the valley is quiet.", side: "right" },
  { label: "Evening", title: "Lights on", text: "The windows glow, the air cools and the fire is lit. Pick your cottage and your dates.", side: "left" },
] as const;

export function HomeStage({ location }: { location?: string }) {
  const section = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const chapters = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState(true);

  useEffect(() => {
    const el = section.current!;
    let raf = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function update() {
      raf = 0;
      const r = el.getBoundingClientRect();
      const total = Math.max(1, r.height - window.innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / total));
      progress.current = p;
      el.style.setProperty("--p", reduce ? "0" : String(p));
      chapters.current.forEach((c, i) => {
        if (!c) return;
        const [a, b] = RANGES[i];
        const o = Math.min(1, Math.max(0, (p - a) / FADE + (a < 0 ? 1 : 0))) * Math.min(1, Math.max(0, (b - p) / FADE + (b > 1 ? 1 : 0)));
        c.style.opacity = String(o);
        c.style.transform = `translateY(${(1 - o) * 24}px)`;
        c.style.pointerEvents = o > 0.5 ? "auto" : "none";
        c.toggleAttribute("inert", o < 0.05);
      });
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pointermove", onMove, { passive: true });
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointermove", onMove);
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={section} id="stage" aria-label="Welcome" className="theme-dark relative h-[250vh] md:h-[330vh]" style={{ ["--p" as string]: 0 }}>
      <div className="sticky top-0 h-svh overflow-hidden">
        <SceneGate progress={progress} pointer={pointer} active={active} />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(5_10_8/.55)_100%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40" style={{ background: "linear-gradient(to bottom, transparent, var(--page-fade))" }} />

        {/* Chapter 0: hero */}
        <div ref={(n) => { chapters.current[0] = n; }} className="absolute inset-0 flex items-center px-4 pb-10 pt-20 sm:px-6" style={{ willChange: "opacity, transform" }}>
          <div className="mx-auto w-full max-w-5xl text-center">
            {location && <p className="text-sm font-semibold uppercase tracking-[0.25em] text-clay">{location}</p>}
            <h1 className="glow-text mx-auto mt-4 max-w-3xl text-balance text-5xl font-semibold sm:text-7xl">{siteCopy.tagline}</h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-ink/85">{siteCopy.intro}</p>
            <div className="mx-auto mt-9 max-w-4xl"><SearchBar /></div>
            <p aria-hidden className="mt-8 hidden items-center justify-center gap-2 text-xs uppercase tracking-[0.3em] text-muted sm:flex">
              Scroll to explore <ArrowDown size={14} className="animate-bounce" />
            </p>
          </div>
        </div>

        {/* Chapters 1-3 */}
        {CHAPTERS.map((c, i) => (
          <div key={c.label} ref={(n) => { chapters.current[i + 1] = n; }} style={{ opacity: 0, willChange: "opacity, transform" }}
            className={`absolute inset-0 flex items-end px-4 pb-24 pt-20 sm:items-center sm:px-6 sm:pb-10 ${c.side === "right" ? "sm:justify-end" : ""}`}>
            <div className={`mx-auto w-full max-w-6xl ${c.side === "right" ? "sm:text-right" : ""}`}>
              <div className="glass max-w-md rounded-3xl p-7 sm:max-w-lg sm:p-9" style={{ background: "rgb(11 20 16 / .62)", marginLeft: c.side === "right" ? "auto" : 0 }}>
                <p className="text-sm font-semibold uppercase tracking-[0.25em] text-clay">{c.label}</p>
                <h2 className="mt-3 text-4xl font-semibold sm:text-5xl">{c.title}</h2>
                <p className="mt-4 text-lg text-ink/85">{c.text}</p>
                {i === 2 && <Link href="/cottages" className="btn btn-primary mt-7">See the cottages</Link>}
              </div>
            </div>
          </div>
        ))}

        <a href="#cottages" className="absolute bottom-5 right-4 z-10 rounded-full bg-black/40 px-4 py-2 text-xs font-medium backdrop-blur hover:bg-black/60 sm:right-6">
          Skip to cottages
        </a>
      </div>
    </section>
  );
}
