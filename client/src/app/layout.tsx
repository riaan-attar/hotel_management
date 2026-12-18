import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { getHotel } from "@/lib/data";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

const display = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const hotel = await getHotel();
  const name = hotel?.name ?? "Cottages";
  return {
    title: { default: `${name} | Book a cottage stay`, template: `%s | ${name}` },
    description: `Book a private cottage at ${name}. Pick your dates, see live availability and pay securely online.`,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hotel = await getHotel();
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "var d=document.documentElement;d.classList.add('js');try{d.dataset.theme=localStorage.getItem('theme')==='light'?'light':'dark'}catch(e){d.dataset.theme='dark'}" }} /></head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-black">Skip to content</a>
        <Header hotel={hotel} />
        <main id="main">{children}</main>
        <Footer hotel={hotel} />
      </body>
    </html>
  );
}
