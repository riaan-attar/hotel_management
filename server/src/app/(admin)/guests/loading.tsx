export default function GuestsLoading() {
  return (
    <div style={{ padding: 28 }}>
      <div className="skeleton" style={{ height: 24, width: 140, marginBottom: 20 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, marginBottom: 16 }}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 92 }} />)}
      </div>
      <div className="skeleton" style={{ height: 40, marginBottom: 14 }} />
      {Array.from({ length: 7 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, marginBottom: 8 }} />)}
    </div>
  )
}
