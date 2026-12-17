import Image from "next/image";
import { TreePine } from "lucide-react";
import { cn } from "@/lib/utils";

export function CottagePhoto({
  src, alt, priority, sizes = "(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw", className,
}: { src?: string; alt: string; priority?: boolean; sizes?: string; className?: string }) {
  if (!src) {
    return (
      <div role="img" aria-label={`${alt} (photo coming soon)`}
        className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-forest-soft to-sand text-forest/50", className)}>
        <TreePine size={40} aria-hidden />
      </div>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn("object-cover", className)} />;
}
