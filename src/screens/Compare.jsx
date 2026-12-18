import { tr, locale } from '../i18n.js'
import { useState } from 'react'
import { MUSCLES } from '../exercises.js'
import { SubHeader } from '../components.jsx'
import { analyzePlan, zoneOf, InfoSheet } from './Analysis.jsx'

const fmt = (x, d = 1) => (x == null ? '—' : x.toLocaleString(locale(), { maximumFractionDigits: d }))
const COL_A = 'var(--accent)'
const COL_B = '#60a5fa'

export default function Compare({ data, go }) {
  const progs = data.programs
  const [a, setA] = useState(progs[0]?.id)
  const [b, setB] = useState(progs[1]?.id)
  const [info, setInfo] = useState(null)
  const pa = progs.find((p) => p.id === a)
  const pb = progs.find((p) => p.id === b)
  const A = pa && analyzePlan(pa)
  const B = pb && analyzePlan(pb)

  const zoneCount = (plan, ids) =>
    MUSCLES.filter((m) => {
      const d = plan.muscle[m.id]
      const t = d.direct + d.indirect * 0.5
      return t > 0 && ids.includes(zoneOf(m, t).id)
    }).length

  const rows = A && B && [
    [tr('Giorni', 'Days'), A.perDay.length, B.perDay.length, 0, null],
    [tr('Allenamenti / sett.', 'Workouts / wk'), A.spw, B.spw, 0, 'spw'],
    [tr('Serie / sett.', 'Sets / wk'), A.weeklySets, B.weeklySets, 1, 'weeklySets'],
    [tr('Reps / sett.', 'Reps / wk'), A.weeklyReps, B.weeklyReps, 0, 'weeklyReps'],
    [tr('Recupero medio (s)', 'Average rest (s)'), A.avgRest, B.avgRest, 0, 'avgRest'],
    [tr('Durata seduta (min)', 'Session length (min)'), A.avgMinutes, B.avgMinutes, 0, 'duration'],
    [tr('RIR target medio', 'Average target RIR'), A.avgRir, B.avgRir, 1, 'rirTarget'],
    [tr('Serie a cedimento (%)', 'Sets to failure (%)'), A.failurePlanned != null ? A.failurePlanned * 100 : null, B.failurePlanned != null ? B.failurePlanned * 100 : null, 0, 'failurePlanned'],
    [tr('Muscoli in MAV', 'Muscles in MAV'), zoneCount(A, ['mav']), zoneCount(B, ['mav']), 0, 'landmarks'],
    [tr('Muscoli sotto MEV', 'Muscles below MEV'), zoneCount(A, ['low']), zoneCount(B, ['low']), 0, 'landmarks'],
    [tr('Muscoli oltre MRV', 'Muscles above MRV'), zoneCount(A, ['over']), zoneCount(B, ['over']), 0, 'landmarks'],
  ]

  const muscles = A && B ? MUSCLES.filter((m) => A.muscle[m.id].direct + A.muscle[m.id].indirect + B.muscle[m.id].direct + B.muscle[m.id].indirect > 0) : []
  const tot = (plan, id) => plan.muscle[id].direct + plan.muscle[id].indirect * 0.5
  const max = Math.max(1, ...muscles.flatMap((m) => [tot(A, m.id), tot(B, m.id), m.mrv]))

  return (
    <>
      <SubHeader title={tr("Confronta programmi", 'Compare programs')} onBack={() => go('programs')} />

      <div className="compare-pick">
        <label className="field">
          <span>
            <i className="lg" style={{ background: COL_A }} /> {tr('Programma A', 'Program A')}
          </span>
          <select value={a} onChange={(e) => setA(e.target.value)}>
            {progs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>
            <i className="lg" style={{ background: COL_B }} /> {tr('Programma B', 'Program B')}
          </span>
          <select value={b} onChange={(e) => setB(e.target.value)}>
            {progs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {rows && (
        <div className="card">
          <strong>{tr('Indicatori della settimana tipo', 'Typical-week indicators')}</strong>
          <div className="cmp-table">
            <div className="cmp-row head">
              <span />
              <span style={{ color: COL_A }}>A</span>
              <span style={{ color: COL_B }}>B</span>
            </div>
            {rows.map(([label, va, vb, d, k]) => (
              <div key={label} className="cmp-row">
                <span className="cmp-label">
                  {label} {k && <button className="info-btn" onClick={() => setInfo(k)}>i</button>}
                </span>
                <span>{fmt(va, d)}</span>
                <span>{fmt(vb, d)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {muscles.length > 0 && (
        <div className="card">
          <div className="card-title">
            <strong>{tr('Serie settimanali per muscolo', 'Weekly sets per muscle')}</strong>
            <button className="info-btn" onClick={() => setInfo('muscleSets')}>
              i
            </button>
          </div>
          <span className="muted small">{tr('Dirette + indirette ×0,5. La fascia verde è il MAV indicativo.', 'Direct + indirect ×0.5. The green band is the indicative MAV.')}</span>
          {muscles.map((m) => (
            <div key={m.id} className="cmp-muscle">
              <div className="row spread">
                <span className="mb-name">{m.label}</span>
                <span className="small muted">
                  <b style={{ color: 'var(--text)' }}>{fmt(tot(A, m.id))}</b> {tr('vs', 'vs')} <b style={{ color: 'var(--text)' }}>{fmt(tot(B, m.id))}</b>
                </span>
              </div>
              {[
                [A, COL_A],
                [B, COL_B],
              ].map(([plan, col], i) => (
                <div key={i} className="cmp-track">
                  <div className="mb-band" style={{ left: `${(m.mav[0] / max) * 100}%`, width: `${((m.mav[1] - m.mav[0]) / max) * 100}%` }} />
                  <div className="cmp-fill" style={{ width: `${(tot(plan, m.id) / max) * 100}%`, background: col }} />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
