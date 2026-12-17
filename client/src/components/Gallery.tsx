"use client";
import { useState } from "react";
import { CottagePhoto } from "./CottagePhoto";
import { cn } from "@/lib/utils";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [i, setI] = useState(0);
  return (
    <div>
      <div className="relative aspect-[16/10] overflow-hidden rounded-2xl">
        <CottagePhoto src={images[i]} alt={`${name}, photo ${i + 1}`} priority sizes="(min-width:1024px) 60vw, 100vw" />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Photo thumbnails">
          {images.map((src, n) => (
            <button key={src} type="button" onClick={() => setI(n)} aria-label={`Show photo ${n + 1}`} aria-pressed={n === i}
              className={cn("relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2", n === i ? "border-clay" : "border-transparent opacity-80 hover:opacity-100")}>
              <CottagePhoto src={src} alt="" sizes="96px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
