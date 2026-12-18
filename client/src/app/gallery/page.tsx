import type { Metadata } from "next";
import Link from "next/link";
import { getGalleryPhotos } from "@/lib/data";
import { LightboxGrid } from "@/components/Lightbox";
import { PageHero } from "@/components/PageHero";
import { CottagePhoto } from "@/components/CottagePhoto";

export const metadata: Metadata = { title: "Gallery", description: "Photos of the property and its cottages." };

export default function GalleryPage() {
  const photos = getGalleryPhotos();
  return (
    <>
      <PageHero kicker="Gallery" title="See the valley" intro="The cottages, the grounds and the views." />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        {photos.length ? <LightboxGrid photos={photos} /> : (
          <div className="mx-auto max-w-xl rounded-3xl border border-line bg-paper p-8 text-center">
            <div className="relative mx-auto aspect-[4/3] w-full max-w-sm overflow-hidden rounded-2xl"><CottagePhoto alt="Gallery" /></div>
            <h2 className="mt-6 text-2xl font-semibold">Photos are on the way</h2>
            <p className="mt-2 text-muted">We are adding new pictures of the property. Meanwhile, browse the cottages or call us and we will send photos on WhatsApp.</p>
            <Link href="/cottages" className="btn btn-primary mt-6">Browse cottages</Link>
          </div>
        )}
      </div>
    </>
  );
}
