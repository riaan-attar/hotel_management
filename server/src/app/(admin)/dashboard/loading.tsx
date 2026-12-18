export default function DashboardLoading() {
  return (
    <div style={{ width: "100%" }} aria-busy="true">
      <div style={{ height: 60, borderBottom: "1px solid var(--border)", padding: "12px 28px" }}>
        <div className="skeleton" style={{ height: 20, width: 220 }} />
      </div>
      <div style={{ padding: "20px 28px", display: "grid", gap: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 14 }}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 104, borderRadius: 12 }} />)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14 }}>
          <div className="skeleton" style={{ height: 280, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 280, borderRadius: 12 }} />
        </div>
      </div>
    </div>
  )
}
