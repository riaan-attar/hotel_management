"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { Hotel } from "@/lib/data";
import { MobileMenu } from "./MobileMenu";
import { ThemeToggle } from "./ThemeToggle";
import { NAV } from "./nav";

export function Header({ hotel }: { hotel: Hotel | null }) {
  const path = usePathname();
  const home = path === "/";
  const [scrolled, setScrolled] = useState(false);
  const [overStage, setOverStage] = useState(true);

  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 24);
      const st = document.getElementById("stage");
      setOverStage(!!st && st.getBoundingClientRect().bottom > 64);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);

  const solid = !home || scrolled;
  const dark = home && overStage; // over the 3D scene the header stays dark in both themes
  return (
    <header className={cn(
      "inset-x-0 top-0 z-40 transition-colors duration-300",
      home ? "fixed" : "sticky",
      dark && "theme-dark",
      solid ? "border-b border-line bg-cream/85 backdrop-blur-md" : "border-b border-transparent bg-transparent"
    )} style={{ color: "var(--c-text)" }}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="font-display text-xl font-semibold tracking-tight">
          <span className="text-ink">{hotel?.name ?? "Cottages"}</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 text-sm font-medium md:flex">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path.startsWith(l.href) ? "page" : undefined}
              className={cn("flex min-h-11 items-center rounded-full px-3.5 transition-colors hover:bg-sand", path.startsWith(l.href) && "text-clay")}>
              {l.label}
            </Link>
          ))}
          <ThemeToggle />
          <Link href="/cottages" className="btn btn-primary ml-1 !min-h-10 !px-5">Book now</Link>
        </nav>
        <div className="flex items-center gap-1 md:hidden"><ThemeToggle /><MobileMenu /></div>
      </div>
    </header>
  );
}
