/** Layered SVG valley used while 3D loads, and when 3D is not suitable. Layers move with --p (0..1). */
export function ValleyFallback() {
  const pines = (y: number, seed: number, n: number, h: number, fill: string) =>
    Array.from({ length: n }, (_, i) => {
      const x = ((i * 97 + seed * 41) % 1000) / 1000 * 1440;
      const s = 0.7 + (((i * 53 + seed) % 10) / 10) * 0.8;
      return <path key={i} d={`M${x} ${y} l${-14 * s} ${h * s} h${28 * s} z M${x} ${y + h * 0.35 * s} l${-18 * s} ${h * s * 0.8} h${36 * s} z`} fill={fill} />;
    });
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" style={{ background: "linear-gradient(180deg,#0d1a2e 0%,#1b2c44 55%,#2a3a4a 100%)" }}>
      <div className="absolute inset-0" style={{ background: "radial-gradient(60% 40% at 50% 78%, rgb(255 179 92 / .22), transparent 70%)" }} />
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
        {Array.from({ length: 60 }, (_, i) => (
          <circle key={i} cx={(i * 211) % 1440} cy={(i * 97) % 380} r={i % 5 === 0 ? 1.6 : 1} fill="#dfe8ff"
            style={{ animation: `twinkle ${3 + (i % 4)}s ease-in-out ${(i % 7) * 0.4}s infinite` }} />
        ))}
        <g style={{ transform: "translateY(calc(var(--p, 0) * -30px))" }}>
          <path d="M0 640 L180 470 L330 590 L520 420 L720 600 L900 450 L1100 590 L1280 470 L1440 600 V900 H0Z" fill="#162338" />
        </g>
        <g style={{ transform: "translateY(calc(var(--p, 0) * -60px))" }}>
          <path d="M0 720 L220 560 L420 690 L640 540 L860 700 L1080 570 L1260 690 L1440 590 V900 H0Z" fill="#12241b" />
          {pines(600, 1, 26, 70, "#0f1f17")}
        </g>
        <g style={{ transform: "translateY(calc(var(--p, 0) * -100px))" }}>
          <path d="M0 800 L260 690 L520 780 L780 680 L1040 780 L1440 700 V900 H0Z" fill="#0d1a13" />
          {pines(690, 2, 22, 110, "#0a150f")}
          {[[470, 760], [610, 790], [840, 770], [980, 800]].map(([x, y], i) => (
            <g key={i}>
              <rect x={x} y={y} width="54" height="34" fill="#2a1d14" />
              <path d={`M${x - 6} ${y} L${x + 27} ${y - 24} L${x + 60} ${y} Z`} fill="#3a1f17" />
              <rect x={x + 20} y={y + 10} width="13" height="12" fill="#ffb35c" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
