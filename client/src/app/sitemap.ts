import type { MetadataRoute } from "next";
import { getCottages } from "@/lib/data";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://swayamclient.vercel.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/cottages", "/experiences", "/gallery", "/about", "/contact", "/faq", "/policies", "/terms", "/privacy"];
  const cottages = await getCottages();
  return [
    ...pages.map((p) => ({ url: `${BASE}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...cottages.map((c) => ({ url: `${BASE}/cottages/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
