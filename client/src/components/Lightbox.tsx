"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { GalleryPhoto } from "@/lib/data";

export function LightboxGrid({ photos }: { photos: GalleryPhoto[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + photos.length) % photos.length));
    };
    document.addEventListener("keydown", key);
    const o = opener.current;
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", key); o?.focus(); };
  }, [open, photos.length]);

  return (
    <>
      <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3 [&>li]:mb-4">
        {photos.map((p, i) => (
          <li key={p.src} className="break-inside-avoid">
            <button type="button" aria-label={`Open photo ${i + 1}: ${p.alt}`}
              onClick={(e) => { opener.current = e.currentTarget; setOpen(i); }}
              className="group relative block w-full overflow-hidden rounded-2xl border border-line">
              <Image src={p.src} alt={p.alt} width={800} height={i % 3 === 0 ? 1000 : 600} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
                className="h-auto w-full transition-transform duration-700 group-hover:scale-105" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && (
        <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <button ref={closeBtn} type="button" aria-label="Close" onClick={() => setOpen(null)}
            className="absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X aria-hidden /></button>
          <button type="button" aria-label="Previous photo" onClick={() => setOpen((open - 1 + photos.length) % photos.length)}
            className="absolute left-2 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:left-6"><ChevronLeft aria-hidden /></button>
          <div className="relative h-[80vh] w-full max-w-5xl">
            <Image src={photos[open].src} alt={photos[open].alt} fill sizes="100vw" className="object-contain" priority />
          </div>
          <button type="button" aria-label="Next photo" onClick={() => setOpen((open + 1) % photos.length)}
            className="absolute right-2 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:right-6"><ChevronRight aria-hidden /></button>
          <p className="absolute bottom-4 text-sm text-white/80" aria-live="polite">{open + 1} / {photos.length}</p>
        </div>
      )}
    </>
  );
}
