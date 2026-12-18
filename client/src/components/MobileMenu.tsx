"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, X } from "lucide-react";
import { NAV } from "./nav";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const links = panel.current?.querySelectorAll<HTMLElement>("a,button") ?? [];
    links[0]?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") { setOpen(false); toggle.current?.focus(); }
      if (e.key !== "Tab" || !links.length) return;
      const first = links[0], last = links[links.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", key);
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <div>
      <button ref={toggle} type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}
        className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-sand"><Menu size={24} aria-hidden /></button>
      {open && createPortal(
        <div ref={panel} role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 bg-cream px-6 py-5" style={{ color: "var(--c-text)" }}>
          <div className="flex justify-end">
            <button type="button" aria-label="Close menu" onClick={() => { setOpen(false); toggle.current?.focus(); }}
              className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-sand"><X size={26} aria-hidden /></button>
          </div>
          <nav aria-label="Mobile" className="mt-6 flex flex-col">
            {[...NAV, { href: "/booking", label: "My booking" }].map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)}
                className="border-b border-line py-4 font-display text-3xl">{l.label}</Link>
            ))}
            <Link href="/cottages" onClick={() => setOpen(false)} className="btn btn-primary mt-8">Book a cottage</Link>
          </nav>
        </div>,
        document.body
      )}
    </div>
  );
}
