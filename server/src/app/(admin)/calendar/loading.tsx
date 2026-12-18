export default function CalendarLoading() {
  return (
    <div style={{ width: "100%" }}>
      <div style={{ height: 60, borderBottom: "1px solid var(--border)", padding: "14px 28px" }}>
        <div className="skeleton" style={{ height: 20, width: 220 }} />
      </div>
      <div style={{ padding: "20px 28px", display: "grid", gap: 12 }}>
        <div className="skeleton" style={{ height: 40, width: "60%" }} />
        <div className="skeleton" style={{ height: 36 }} />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ height: 42 }} />
        ))}
      </div>
    </div>
  )
}
