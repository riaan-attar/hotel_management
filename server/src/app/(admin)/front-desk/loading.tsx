export default function FrontDeskLoading() {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ height: 60, borderBottom: "1px solid var(--border)", padding: "14px 28px" }}>
        <div className="skeleton" style={{ height: 20, width: 200 }} />
      </div>
      <div style={{ padding: "20px 28px", display: "grid", gap: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 88 }} />
          ))}
        </div>
        <div className="skeleton" style={{ height: 40, width: 360 }} />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ height: 64 }} />
        ))}
      </div>
    </div>
  )
}
