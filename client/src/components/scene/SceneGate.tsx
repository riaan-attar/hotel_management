"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ValleyFallback } from "./ValleyFallback";

const ValleyScene = dynamic(() => import("./ValleyScene"), { ssr: false });

type Props = {
  progress: React.RefObject<number>;
  pointer: React.RefObject<{ x: number; y: number }>;
  active: boolean;
};

function suitable(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (nav.connection?.saveData) return false;
  if ((nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2) return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

/** Shows the SVG valley first, then fades the WebGL valley in over it when it is ready. */
export function SceneGate(props: Props) {
  const [use3d, setUse3d] = useState(false);
  const [ready, setReady] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setUse3d(suitable()); setMobile(window.matchMedia("(max-width: 767px)").matches); }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="absolute inset-0">
      <ValleyFallback />
      {use3d && (
        <div className="absolute inset-0 transition-opacity duration-1000" style={{ opacity: ready ? 1 : 0 }}>
          <ValleyScene {...props} mobile={mobile} onReady={() => setReady(true)} />
        </div>
      )}
    </div>
  );
}
