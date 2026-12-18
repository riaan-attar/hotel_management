import "server-only";
import fs from "node:fs";
import path from "node:path";
import { supabase, HOTEL_ID } from "./supabase";

/** Photos are static files: public/cottages/<slug>/*.jpg|jpeg|png|webp|avif, sorted by name. */
function staticPhotos(slug: string): string[] {
  if (!/^[a-z0-9-]+$/.test(slug)) return [];
  try {
    return fs
      .readdirSync(path.join(process.cwd(), "public", "cottages", slug))
      .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => `/cottages/${slug}/${f}`);
  } catch {
    return [];
  }
}

const withPhotos = (c: Cottage): Cottage => ({ ...c, price_per_night: Number(c.price_per_night), images: staticPhotos(c.slug) });

export type Cottage = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  type_name: string;
  type_description: string;
  price_per_night: number;
  max_occupancy: number;
  amenities: string[];
  images: string[]; // filled from static files, not the database
};

export type Hotel = {
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  email: string | null;
  check_in_time: string;
  check_out_time: string;
  gst_rate: number;
};

const COLS = "id, slug, name, description, type_name, type_description, price_per_night, max_occupancy, amenities";

export async function getHotel(): Promise<Hotel | null> {
  const { data } = await supabase.from("public_hotel").select("*").eq("id", HOTEL_ID).maybeSingle();
  return (data as Hotel | null) ?? null;
}

export async function getCottages(opts?: { checkIn?: string; checkOut?: string; guests?: number }): Promise<Cottage[]> {
  let ids: string[] | null = null;
  if (opts?.checkIn && opts?.checkOut) {
    const { data } = await supabase.rpc("get_available_cottage_ids", {
      p_hotel_id: HOTEL_ID,
      p_check_in: opts.checkIn,
      p_check_out: opts.checkOut,
      p_guests: opts.guests ?? 1,
    });
    ids = ((data as { room_id: string }[] | null) ?? []).map((r) => r.room_id);
    if (ids.length === 0) return [];
  }
  let q = supabase.from("public_cottages").select(COLS).eq("hotel_id", HOTEL_ID).order("price_per_night");
  if (ids) q = q.in("id", ids);
  else if (opts?.guests) q = q.gte("max_occupancy", opts.guests);
  const { data } = await q;
  return ((data as Cottage[] | null) ?? []).map(withPhotos);
}

export async function getCottage(slug: string): Promise<Cottage | null> {
  const { data } = await supabase.from("public_cottages").select(COLS).eq("hotel_id", HOTEL_ID).eq("slug", slug).maybeSingle();
  const c = data as Cottage | null;
  return c ? withPhotos(c) : null;
}

export type GalleryPhoto = { src: string; alt: string };

/** Every photo under public/gallery and public/cottages/<slug>, for the gallery page. */
export function getGalleryPhotos(): GalleryPhoto[] {
  const root = path.join(process.cwd(), "public");
  const out: GalleryPhoto[] = [];
  const isImg = (f: string) => /\.(jpe?g|png|webp|avif)$/i.test(f);
  const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
  const read = (dir: string, urlBase: string, alt: (f: string) => string) => {
    try {
      fs.readdirSync(path.join(root, dir)).filter(isImg).sort(natural)
        .forEach((f) => out.push({ src: `${urlBase}/${f}`, alt: alt(f) }));
    } catch { /* folder may not exist yet */ }
  };
  read("gallery", "/gallery", () => "The property");
  try {
    fs.readdirSync(path.join(root, "cottages"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^[a-z0-9-]+$/.test(d.name)).map((d) => d.name).sort(natural)
      .forEach((slug) => {
        const name = slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
        read(`cottages/${slug}`, `/cottages/${slug}`, () => name);
      });
  } catch { /* none yet */ }
  return out;
}
