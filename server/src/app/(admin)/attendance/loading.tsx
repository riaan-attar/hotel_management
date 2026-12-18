export default function AttendanceLoading() {
  return (
    <div style={{ padding: "20px 28px", maxWidth: 1440, margin: "0 auto" }}>
      <div className="skeleton" style={{ height: 28, width: 200, marginBottom: 8 }} />
      <div className="skeleton" style={{ height: 14, width: 300, marginBottom: 24 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 18 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ height: 92, borderRadius: 12 }} />
        ))}
      </div>
      <div className="skeleton" style={{ height: 40, width: "100%", maxWidth: 520, marginBottom: 14 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10 }} />
        ))}
      </div>
    </div>
  )
}
