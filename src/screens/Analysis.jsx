import { useMemo, useState } from 'react'
import { MUSCLES, muscleById, musclesOf } from '../exercises.js'
import { RIR_OPTIONS } from '../store.js'

// ---------- Calcoli ----------

// "8" → 8, "8-10" → 9, "max" → null
const repsValue = (r) => {
  const nums = String(r ?? '').match(/\d+(\.\d+)?/g)
  if (!nums) return null
  const n = nums.map(Number)
  return n.reduce((a, b) => a + b, 0) / n.length
}
const round1 = (x) => Math.round(x * 10) / 10
const fmt = (x) => (Number.isInteger(round1(x)) ? String(round1(x)) : round1(x).toLocaleString('it-IT'))
const epley = (w, r) => w * (1 + r / 30)
const weekStart = (iso) => {
  const d = new Date(iso)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const WORK_SECONDS_PER_SET = 40 // stima del tempo di esecuzione di una serie

function analyzePlan(program) {
  const days = program.days
  const spw = Number(program.sessionsPerWeek) || days.length || 1
  const mult = days.length ? spw / days.length : 0 // quante volte a settimana si ripete ogni giorno

  const muscle = Object.fromEntries(MUSCLES.map((m) => [m.id, { direct: 0, indirect: 0, days: 0, maxSession: 0 }]))
  let weeklySets = 0
  let weeklyReps = 0
  let restSum = 0
  let restSets = 0
  let rirSum = 0
  let rirSets = 0
  let rirZeroSets = 0
  const unmapped = []

  const perDay = days.map((day) => {
    const dayMuscle = {}
    let sets = 0
    let seconds = 0
    for (const ex of day.exercises) {
      const n = Number(ex.sets) || 0
      const reps = repsValue(ex.reps)
      const rest = Number(ex.rest) || 0
      sets += n
      seconds += n * WORK_SECONDS_PER_SET + Math.max(0, n - 1) * rest
      if (reps) weeklyReps += n * reps * mult
      if (rest) {
        restSum += rest * n
        restSets += n
      }
      if (ex.rir !== undefined && ex.rir !== '' && ex.rir !== null) {
        rirSum += Number(ex.rir) * n
        rirSets += n
        if (Number(ex.rir) === 0) rirZeroSets += n
      }
      const m = musclesOf(ex)
      if (!m.primary.length && !m.secondary.length) unmapped.push(ex.name || 'Esercizio senza nome')
      for (const id of m.primary) dayMuscle[id] = { ...(dayMuscle[id] || { d: 0, i: 0 }), d: (dayMuscle[id]?.d || 0) + n }
      for (const id of m.secondary) dayMuscle[id] = { ...(dayMuscle[id] || { d: 0, i: 0 }), i: (dayMuscle[id]?.i || 0) + n }
    }
    for (const [id, v] of Object.entries(dayMuscle)) {
      muscle[id].direct += v.d * mult
      muscle[id].indirect += v.i * mult
      if (v.d > 0) muscle[id].days += mult
      muscle[id].maxSession = Math.max(muscle[id].maxSession, v.d + v.i * 0.5)
    }
    weeklySets += sets * mult
    return { id: day.id, name: day.name, sets, minutes: Math.round(seconds / 60) }
  })

  return {
    spw,
    mult,
    perDay,
    weeklySets,
    weeklyReps,
    avgRest: restSets ? restSum / restSets : null,
    avgRir: rirSets ? rirSum / rirSets : null,
    rirCoverage: weeklySets ? (rirSets * mult) / weeklySets : 0,
    failurePlanned: rirSets ? rirZeroSets / rirSets : null,
    avgMinutes: perDay.length ? perDay.reduce((a, d) => a + d.minutes, 0) / perDay.length : 0,
    muscle,
    unmapped: [...new Set(unmapped)],
  }
}

function analyzeHistory(program, history) {
  const sessions = history.filter((w) => w.programId === program.id).slice().reverse() // dalla più vecchia
  if (!sessions.length) return null

  const sets = sessions.flatMap((w) => w.exercises.flatMap((e) => e.setsLog.filter((s) => s.done)))
  const withRir = sets.filter((s) => s.rir !== null && s.rir !== undefined)
  const rirDist = RIR_OPTIONS.map((o) => ({ ...o, n: withRir.filter((s) => s.rir === o.v).length }))

  // Tonnellaggio per settimana (ultime 8)
  const weeks = new Map()
  for (const w of sessions) {
    const k = weekStart(w.startedAt).getTime()
    const tvl = w.exercises.reduce(
      (t, e) => t + e.setsLog.filter((s) => s.done).reduce((a, s) => a + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0),
      0
    )
    const cur = weeks.get(k) || { tvl: 0, sessions: 0 }
    weeks.set(k, { tvl: cur.tvl + tvl, sessions: cur.sessions + 1 })
  }
  const last = weekStart(new Date().toISOString()).getTime()
  const weekly = []
  for (let i = 7; i >= 0; i--) {
    const k = last - i * 7 * 86400000
    weekly.push({ start: new Date(k), ...(weeks.get(k) || { tvl: 0, sessions: 0 }) })
  }
  const last4 = weekly.slice(-4)

  // e1RM per esercizio (miglior serie di ogni sessione, solo serie fino a 12 reps)
  const e1rm = new Map()
  for (const w of sessions) {
    for (const e of w.exercises) {
      let best = 0
      for (const s of e.setsLog) {
        const wt = Number(s.weight)
        const r = Number(s.reps)
        if (s.done && wt > 0 && r > 0 && r <= 12) best = Math.max(best, epley(wt, r))
      }
      if (best > 0) {
        const key = e.name.trim()
        e1rm.set(key, [...(e1rm.get(key) || []), { date: w.startedAt, v: best }])
      }
    }
  }

  return {
    count: sessions.length,
    totalSets: sets.length,
    weekly,
    sessionsPerWeek: last4.reduce((a, w) => a + w.sessions, 0) / 4,
    withRir: withRir.length,
    avgRir: withRir.length ? withRir.reduce((a, s) => a + s.rir, 0) / withRir.length : null,
    failureRate: withRir.length ? rirDist[0].n / withRir.length : null,
    nearFailure: withRir.filter((s) => s.rir <= 2).length,
    rirDist,
    e1rm: [...e1rm.entries()].map(([name, pts]) => ({ name, pts })),
  }
}

// ---------- Componenti grafici ----------

function zoneOf(m, v) {
  if (v < m.mev) return { id: 'low', label: 'Sotto MEV', icon: '▽' }
  if (v < m.mav[0]) return { id: 'mev', label: 'Tra MEV e MAV', icon: '○' }
  if (v <= m.mav[1]) return { id: 'mav', label: 'In MAV', icon: '●' }
  if (v <= m.mrv) return { id: 'high', label: 'Vicino a MRV', icon: '△' }
  return { id: 'over', label: 'Oltre MRV', icon: '▲' }
}

function MuscleBar({ m, data, selected, onSelect }) {
  const total = data.direct + data.indirect * 0.5
  const max = Math.max(m.mrv * 1.15, total * 1.05)
  const pct = (x) => `${(x / max) * 100}%`
  const zone = zoneOf(m, total)
  return (
    <button className={`muscle-bar ${selected ? 'sel' : ''}`} onClick={onSelect}>
      <div className="mb-head">
        <span className="mb-name">{m.label}</span>
        <span className="mb-val">
          <b>{fmt(total)}</b> serie
        </span>
        <span className={`zone-tag z-${zone.id}`}>
          {zone.icon} {zone.label}
        </span>
      </div>
      <div className="mb-track">
        <div className="mb-band" style={{ left: pct(m.mav[0]), width: pct(m.mav[1] - m.mav[0]) }} />
        <div className="mb-fill direct" style={{ width: pct(data.direct) }} />
        {data.indirect > 0 && (
          <div className="mb-fill indirect" style={{ left: `calc(${pct(data.direct)} + 2px)`, width: pct(data.indirect * 0.5) }} />
        )}
        {m.mev > 0 && <div className="mb-tick" style={{ left: pct(m.mev) }} />}
        <div className="mb-tick mrv" style={{ left: pct(m.mrv) }} />
      </div>
      {selected && (
        <div className="mb-detail">
          <span>
            Dirette <b>{fmt(data.direct)}</b>
          </span>
          <span>
            Indirette <b>{fmt(data.indirect)}</b> (contano ×0,5)
          </span>
          <span>
            Frequenza <b>{fmt(data.days)}×</b>/sett.
          </span>
          <span>
            Max per seduta <b>{fmt(data.maxSession)}</b>
          </span>
          <span className="muted">
            Riferimento: MEV {m.mev} · MAV {m.mav[0]}–{m.mav[1]} · MRV {m.mrv}
          </span>
        </div>
      )}
    </button>
  )
}

function Sparkline({ pts }) {
  const w = 84
  const h = 34
  const vals = pts.map((p) => p.v)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const x = (i) => (pts.length === 1 ? w / 2 : 4 + (i / (pts.length - 1)) * (w - 8))
  const y = (v) => (max === min ? h / 2 : h - 5 - ((v - min) / (max - min)) * (h - 10))
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.v)}`).join(' ')
  return (
    <svg width={w} height={h} className="spark" aria-hidden="true">
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(pts.length - 1)} cy={y(vals[vals.length - 1])} r="4" fill="var(--accent)" stroke="#171a22" strokeWidth="2" />
    </svg>
  )
}

function WeeklyBars({ weekly }) {
  const [sel, setSel] = useState(weekly.length - 1)
  const max = Math.max(...weekly.map((w) => w.tvl), 1)
  const cur = weekly[sel]
  return (
    <div className="wbars">
      <div className="wbars-readout">
        <span className="muted small">
          Settimana del {cur.start.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}
        </span>
        <b>{Math.round(cur.tvl).toLocaleString('it-IT')} kg</b>
        <span className="muted small">{cur.sessions} sedute</span>
      </div>
      <div className="wbars-plot">
        {weekly.map((w, i) => (
          <button key={i} className={`wbar ${i === sel ? 'sel' : ''}`} onClick={() => setSel(i)} aria-label={`${Math.round(w.tvl)} kg`}>
            <span className="wbar-fill" style={{ height: `${Math.max((w.tvl / max) * 100, w.tvl ? 3 : 0)}%` }} />
          </button>
        ))}
      </div>
      <div className="wbars-axis muted">
        <span>8 sett. fa</span>
        <span>questa sett.</span>
      </div>
    </div>
  )
}

function Kpi({ value, label, hint }) {
  return (
    <div className="kpi">
      <b>{value}</b>
      <span>{label}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </div>
  )
}

// ---------- Schermata ----------

export default function Analysis({ program, history, update }) {
  const plan = useMemo(() => analyzePlan(program), [program])
  const hist = useMemo(() => analyzeHistory(program, history), [program, history])
  const [selMuscle, setSelMuscle] = useState(null)

  const trained = MUSCLES.filter((m) => plan.muscle[m.id].direct + plan.muscle[m.id].indirect > 0)
  const untrained = MUSCLES.filter((m) => plan.muscle[m.id].direct + plan.muscle[m.id].indirect === 0)
  const maxDaySets = Math.max(...plan.perDay.map((d) => d.sets), 1)

  const warnings = []
  for (const m of trained) {
    const d = plan.muscle[m.id]
    const total = d.direct + d.indirect * 0.5
    if (total < m.mev) warnings.push(`${m.label}: ${fmt(total)} serie, sotto il volume minimo indicativo (${m.mev}).`)
    if (total > m.mrv) warnings.push(`${m.label}: ${fmt(total)} serie, oltre il volume massimo recuperabile indicativo (${m.mrv}).`)
    if (d.maxSession > 10) warnings.push(`${m.label}: ${fmt(d.maxSession)} serie in una sola seduta. Valuta di distribuirle su più giorni.`)
  }
  for (const m of untrained) if (m.mev > 0) warnings.push(`${m.label}: nessuna serie nella scheda.`)
  if (plan.unmapped.length) warnings.push(`Esercizi senza muscoli assegnati (esclusi dal calcolo): ${plan.unmapped.join(', ')}.`)

  return (
    <div className="analysis">
      <div className="card spw">
        <div>
          <strong>Allenamenti a settimana</strong>
          <div className="muted small">
            I {program.days.length} giorni si ripetono a rotazione{plan.mult !== 1 ? ` (ognuno ${fmt(plan.mult)}× a settimana)` : ''}
          </div>
        </div>
        <div className="stepper">
          <button className="step-btn" onClick={() => update((p) => ({ ...p, sessionsPerWeek: Math.max(1, plan.spw - 1) }))}>
            −
          </button>
          <span className="val small-val">{plan.spw}</span>
          <button className="step-btn" onClick={() => update((p) => ({ ...p, sessionsPerWeek: Math.min(14, plan.spw + 1) }))}>
            +
          </button>
        </div>
      </div>

      <h2 className="section-title">Dalla scheda · settimana tipo</h2>
      <div className="kpis">
        <Kpi value={fmt(plan.weeklySets)} label="serie / sett." />
        <Kpi value={Math.round(plan.weeklyReps).toLocaleString('it-IT')} label="reps / sett." />
        <Kpi value={plan.avgRest ? `${Math.round(plan.avgRest)}s` : '—'} label="recupero medio" />
        <Kpi value={`~${Math.round(plan.avgMinutes)}′`} label="durata seduta" hint="stima" />
        <Kpi
          value={plan.avgRir != null ? fmt(plan.avgRir) : '—'}
          label="RIR target medio"
          hint={plan.avgRir == null ? 'non impostato' : plan.rirCoverage < 1 ? `su ${Math.round(plan.rirCoverage * 100)}% serie` : null}
        />
        <Kpi
          value={plan.failurePlanned != null ? `${Math.round(plan.failurePlanned * 100)}%` : '—'}
          label="serie a cedimento"
          hint="pianificate"
        />
      </div>

      <div className="card">
        <div className="row spread">
          <strong>Serie settimanali per muscolo</strong>
        </div>
        <div className="legend small">
          <span>
            <i className="lg direct" /> Dirette
          </span>
          <span>
            <i className="lg indirect" /> Indirette ×0,5
          </span>
          <span>
            <i className="lg band" /> Fascia MAV
          </span>
          <span>
            <i className="lg tick" /> MEV / MRV
          </span>
        </div>
        {trained.length === 0 && <p className="muted small">Aggiungi esercizi alla scheda per vedere il volume.</p>}
        {trained.map((m) => (
          <MuscleBar
            key={m.id}
            m={m}
            data={plan.muscle[m.id]}
            selected={selMuscle === m.id}
            onSelect={() => setSelMuscle(selMuscle === m.id ? null : m.id)}
          />
        ))}
        <p className="muted small note">
          Tocca un muscolo per il dettaglio. MEV, MAV e MRV sono valori indicativi (Renaissance Periodization), non soglie
          universali: variano con esperienza, esercizi e recupero.
        </p>
      </div>

      <div className="card">
        <strong>Distribuzione per seduta</strong>
        {plan.perDay.map((d) => (
          <div key={d.id} className="dist-row">
            <span className="dist-name ellipsis">{d.name}</span>
            <div className="dist-track">
              <div className="dist-fill" style={{ width: `${(d.sets / maxDaySets) * 100}%` }} />
            </div>
            <span className="dist-val">
              {d.sets} serie · ~{d.minutes}′
            </span>
          </div>
        ))}
      </div>

      {warnings.length > 0 && (
        <div className="card warn-card">
          <strong>Da controllare</strong>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="section-title">Dagli allenamenti registrati</h2>
      {!hist ? (
        <div className="empty-day">
          Registra qualche allenamento con questo programma per vedere tonnellaggio, RIR reale e progressione della forza.
        </div>
      ) : (
        <>
          <div className="kpis">
            <Kpi value={hist.count} label="sedute" />
            <Kpi value={fmt(hist.sessionsPerWeek)} label="sedute / sett." hint="ultime 4 sett." />
            <Kpi value={hist.totalSets} label="serie fatte" />
            <Kpi value={hist.avgRir != null ? fmt(hist.avgRir) : '—'} label="RIR medio reale" hint={hist.avgRir == null ? 'segna il RIR' : null} />
            <Kpi
              value={hist.failureRate != null ? `${Math.round(hist.failureRate * 100)}%` : '—'}
              label="a cedimento"
              hint="RIR 0"
            />
            <Kpi value={hist.withRir ? hist.nearFailure : '—'} label="serie efficaci" hint="stima: RIR ≤ 2" />
          </div>

          <div className="card">
            <strong>Tonnellaggio settimanale</strong>
            <span className="muted small">Somma di peso × reps delle serie fatte. Tocca una barra.</span>
            <WeeklyBars weekly={hist.weekly} />
          </div>

          {hist.withRir > 0 && (
            <div className="card">
              <strong>Distribuzione del RIR</strong>
              <span className="muted small">Su {hist.withRir} serie in cui hai segnato il RIR</span>
              <div className="rir-stack">
                {hist.rirDist
                  .filter((o) => o.n > 0)
                  .map((o) => (
                    <div key={o.v} style={{ flex: o.n, background: o.color }} title={`${o.text}: ${o.n}`} />
                  ))}
              </div>
              <div className="rir-legend">
                {hist.rirDist.map((o) => (
                  <span key={o.v}>
                    <i style={{ background: o.color }} /> RIR {o.label}{' '}
                    <b>{Math.round((o.n / hist.withRir) * 100)}%</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card">
            <strong>Forza stimata (e1RM)</strong>
            <span className="muted small">Formula di Epley sulla serie migliore di ogni seduta, solo serie fino a 12 reps.</span>
            {hist.e1rm.length === 0 && <p className="muted small">Inserisci peso e reps per vedere la progressione.</p>}
            {hist.e1rm.map(({ name, pts }) => {
              const lastV = pts[pts.length - 1].v
              const diff = pts.length > 1 ? (lastV / pts[0].v - 1) * 100 : null
              return (
                <div key={name} className="e1rm-row">
                  <div className="e1rm-info">
                    <span className="ellipsis">{name}</span>
                    <span className="muted small">
                      {pts.length} sedute
                      {diff != null && (
                        <span className={diff >= 0 ? 'up' : 'down'}>
                          {' '}
                          · {diff >= 0 ? '▲' : '▼'} {fmt(Math.abs(diff))}%
                        </span>
                      )}
                    </span>
                  </div>
                  <Sparkline pts={pts} />
                  <b className="e1rm-val">{fmt(lastV)} kg</b>
                </div>
              )
            })}
          </div>
        </>
      )}

      <p className="muted small note">
        Non calcolati perché non ricavabili in modo attendibile da questi dati: fatica effettiva, rapporto stimolo/fatica,
        MEV/MAV/MRV personali, tensione meccanica.
      </p>
    </div>
  )
}
