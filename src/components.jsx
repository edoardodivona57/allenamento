// Componenti grafici condivisi

export function SubHeader({ title, onBack, right }) {
  return (
    <header className="subheader">
      <button className="sq-btn" onClick={onBack} aria-label="Indietro">
        ←
      </button>
      <h2>{title}</h2>
      <div className="right">{right}</div>
    </header>
  )
}

// Scala di stato a segmenti. bands: [{ to, label, color }], l'ultimo con to: Infinity. min: inizio della scala.
export function Scale({ value, bands, min }) {
  const i = Math.max(0, bands.findIndex((b) => value < b.to))
  const band = bands[i]
  const lo = i === 0 ? min : bands[i - 1].to
  const prevW = i > 0 ? bands[i - 1].to - (i > 1 ? bands[i - 2].to : min) : 1
  const hi = band.to === Infinity ? lo + prevW : band.to
  const within = Math.min(1, Math.max(0, (value - lo) / (hi - lo || 1)))
  const pos = ((i + within) / bands.length) * 100
  return (
    <div className="scale">
      <span className="scale-label">{band.label}</span>
      <div className="scale-bars">
        {bands.map((b, j) => (
          <i key={j} style={j === i ? { background: b.color } : undefined} />
        ))}
        <span className="scale-marker" style={{ left: `${pos}%` }} />
      </div>
    </div>
  )
}

export function MetricCard({ title, date, value, unit, sub, subUnit, scale, onClick, empty }) {
  return (
    <button className="card metric-card" onClick={onClick}>
      <span className="metric-title">
        {title}
        <span className="chev">›</span>
      </span>
      {date && <span className="metric-date">{date}</span>}
      {empty ? (
        <span className="metric-empty">{empty}</span>
      ) : (
        <>
          <div className="metric-main">
            <span className="metric-value">{value}</span>
            {unit && <span className="metric-unit">{unit}</span>}
            {sub != null && (
              <>
                <span className="metric-sub">{sub}</span>
                <span className="metric-unit">{subUnit}</span>
              </>
            )}
          </div>
          {scale}
        </>
      )}
    </button>
  )
}

export const GOOD = '#34d399'
export const OKISH = '#a3e635'
export const WARN = '#f5b83d'
export const BAD = '#ff6b7a'
export const NEUTRAL = '#8b93a3'
