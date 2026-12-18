import Image from "next/image";
import { cn } from "@/lib/utils";

/** Stylised night-valley scene shown until real photos are added. */
function Placeholder({ alt, className }: { alt: string; className?: string }) {
  const h = [...alt].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
  const moonX = 60 + (h % 280);
  return (
    <div role="img" aria-label={`${alt} (photo coming soon)`} className={cn("h-full w-full", className)}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={`s${h}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1a2e" /><stop offset="1" stopColor="#25364a" /></linearGradient>
          <radialGradient id={`g${h}`} cx=".5" cy=".85" r=".5"><stop offset="0" stopColor="#ffb35c" stopOpacity=".35" /><stop offset="1" stopColor="#ffb35c" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="400" height="300" fill={`url(#s${h})`} />
        <circle cx={moonX} cy="58" r="16" fill="#e8eeff" opacity=".9" />
        <path d="M0 210 L70 150 L130 200 L210 130 L290 200 L350 150 L400 190 V300 H0Z" fill="#16273a" />
        <path d="M0 250 L90 195 L170 245 L260 190 L340 240 L400 215 V300 H0Z" fill="#102319" />
        {[30, 70, 110, 300, 340, 375].map((x, i) => (
          <path key={x} d={`M${x} ${232 - (i % 3) * 8} l-13 34 h26z M${x} ${246 - (i % 3) * 8} l-16 32 h32z`} fill="#0a1711" />
        ))}
        <rect width="400" height="300" fill={`url(#g${h})`} />
        <rect x="165" y="236" width="72" height="44" fill="#2a1d14" />
        <path d="M157 236 L201 206 L245 236Z" fill="#3a1f17" />
        <rect x="190" y="248" width="16" height="15" fill="#ffb35c" />
        <rect x="214" y="248" width="12" height="15" fill="#ffb35c" opacity=".8" />
      </svg>
    </div>
  );
}

export function CottagePhoto({
  src, alt, priority, sizes = "(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw", className,
}: { src?: string; alt: string; priority?: boolean; sizes?: string; className?: string }) {
  if (!src) return <Placeholder alt={alt} className={className} />;
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn("object-cover", className)} />;
}
