import { tr, locale, wUnit, lUnit, toW, toL, inputL, feetInches } from '../i18n.js'
import { List, Camera, Plus, X, Lock, Settings as Gear } from 'lucide-react'
import { useRef, useState } from 'react'
import { uid, formatDate } from '../store.js'
import { InfoSheet, Sparkline, smoothPath } from './Analysis.jsx'
import { INFO } from '../info.js'
import { UnitInput, SubHeader, Scale, MetricCard, GOOD, OKISH, WARN, BAD, NEUTRAL } from '../components.jsx'

export const MEASURES = [
  { id: 'weight', label: tr('Peso', 'Weight'), unit: wUnit(), kind: 'w', main: true },
  { id: 'bodyFat', label: tr('Massa grassa', 'Body fat'), unit: '%', main: true },
  { id: 'neck', label: tr('Collo', 'Neck'), unit: lUnit(), kind: 'l' },
  { id: 'shoulders', label: tr('Spalle', 'Shoulders'), unit: lUnit(), kind: 'l' },
  { id: 'chest', label: tr('Petto', 'Chest'), unit: lUnit(), kind: 'l' },
  { id: 'waist', label: tr('Vita', 'Waist'), unit: lUnit(), kind: 'l' },
  { id: 'hips', label: tr('Fianchi', 'Hips'), unit: lUnit(), kind: 'l' },
  { id: 'armR', label: tr('Braccio dx', 'Right arm'), unit: lUnit(), kind: 'l' },
  { id: 'armL', label: tr('Braccio sx', 'Left arm'), unit: lUnit(), kind: 'l' },
  { id: 'forearm', label: tr('Avambraccio', 'Forearm'), unit: lUnit(), kind: 'l' },
  { id: 'thighR', label: tr('Coscia dx', 'Right thigh'), unit: lUnit(), kind: 'l' },
  { id: 'thighL', label: tr('Coscia sx', 'Left thigh'), unit: lUnit(), kind: 'l' },
  { id: 'calf', label: tr('Polpaccio', 'Calf'), unit: lUnit(), kind: 'l' },
]

const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v))
const fmt = (x, d = 1) => x.toLocaleString(locale(), { maximumFractionDigits: d })
const today = () => new Date().toISOString().slice(0, 10)

const ageFrom = (birth) => {
  if (!birth) return null
  const b = new Date(birth)
  const n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--
  return a
}

// Ultimo valore registrato per ogni misura (le misure sono ordinate dalla più recente)
const latestOf = (list, id) => list.find((m) => num(m[id]) != null)
const seriesOf = (list, id) =>
  list
    .filter((m) => num(m[id]) != null)
    .map((m) => ({ date: m.date, v: num(m[id]) }))
    .reverse()

function MeasureSheet({ initial, previous, onSave, onDelete, onClose, onInfo }) {
  const [m, setM] = useState(initial)
  const set = (id, v) => setM((x) => ({ ...x, [id]: v }))
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="sheet-head">
          <h2>{onDelete ? tr('Modifica misure', 'Edit measurements') : tr('Nuove misure', 'New measurements')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <label className="field">
          <span>{tr('Data', 'Date')}</span>
          <input type="date" value={m.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <div className="measure-grid">
          {MEASURES.map((d) => (
            <label key={d.id} className={`mfield ${d.main ? 'main' : ''}`}>
              <span>
                {d.label} <em>{d.unit}</em>
              </span>
              {d.kind ? (
                <UnitInput
                  kind={d.kind}
                  step="0.1"
                  value={m[d.id] ?? ''}
                  placeholder={previous?.[d.id] ?? '–'}
                  onValue={(v) => set(d.id, v)}
                />
              ) : (
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={m[d.id] ?? ''}
                  placeholder={previous?.[d.id] ?? '–'}
                  onChange={(e) => set(d.id, e.target.value)}
                />
              )}
            </label>
          ))}
        </div>
        <button className="link-btn" onClick={() => onInfo('measures')}>
          {tr('Come prendere le misure correttamente?', 'How to take measurements correctly?')}
        </button>
        <div className="sheet-actions">
          {onDelete && (
            <button className="btn danger-text" onClick={onDelete}>
              {tr('Elimina', 'Delete')}
            </button>
          )}
          <button className="btn primary" onClick={() => onSave(m)}>
            {tr('Salva', 'Save')}
          </button>
        </div>
      </div>
    </div>
  )
}


const dateShort = (d) => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

// Fasce di riferimento
const B = (to, label, color) => ({ to, label, color })
const bmiBands = [B(18.5, tr('Sottopeso', 'Underweight'), WARN), B(25, tr('Normale', 'Normal'), GOOD), B(30, tr('Alto', 'High'), WARN), B(Infinity, tr('Molto alto', 'Very high'), BAD)]
const fatBands = (sex) =>
  sex === 'F'
    ? [B(14, tr('Essenziale', 'Essential'), WARN), B(21, tr('Atletico', 'Athletic'), GOOD), B(25, tr('Fitness', 'Fitness'), GOOD), B(32, tr('Nella media', 'Average'), OKISH), B(Infinity, tr('Alto', 'High'), WARN)]
    : [B(6, tr('Essenziale', 'Essential'), WARN), B(14, tr('Atletico', 'Athletic'), GOOD), B(18, tr('Fitness', 'Fitness'), GOOD), B(25, tr('Nella media', 'Average'), OKISH), B(Infinity, tr('Alto', 'High'), WARN)]
const ffmiBands = (sex) => {
  const k = sex === 'F' ? 3 : 0
  return [B(18 - k, tr('Basso', 'Low'), NEUTRAL), B(20 - k, tr('Nella media', 'Average'), OKISH), B(22 - k, tr('Buono', 'Good'), GOOD), B(25 - k, tr('Molto alto', 'Very high'), GOOD), B(Infinity, tr('Eccezionale', 'Exceptional'), GOOD)]
}
const whrBands = [B(0.4, tr('Molto basso', 'Very low'), WARN), B(0.5, tr('Sano', 'Healthy'), GOOD), B(0.6, tr('Alto', 'High'), WARN), B(Infinity, tr('Molto alto', 'Very high'), BAD)]

// Indicatori calcolati per ogni misurazione
function buildMetrics(profile) {
  const h = num(profile.height)
  const hm = h ? h / 100 : null
  const sex = profile.sex
  const lean = (m) => (num(m.weight) && num(m.bodyFat) != null ? num(m.weight) * (1 - num(m.bodyFat) / 100) : null)
  return [
    {
      id: 'weight', title: tr('Peso', 'Weight'), unit: wUnit(), get: (m) => toW(num(m.weight)),
      bands: hm ? bmiBands.map((b) => ({ ...b, to: b.to === Infinity ? b.to : round1(toW(b.to * hm * hm)) })) : null,
      min: hm ? round1(toW(15 * hm * hm)) : 0, info: 'bmi', rangeUnit: wUnit(),
    },
    {
      id: 'bodyFat', title: tr('Massa grassa', 'Body fat'), unit: '%', get: (m) => num(m.bodyFat),
      sub: (m) => (num(m.weight) && num(m.bodyFat) != null ? fmt(toW((num(m.weight) * num(m.bodyFat)) / 100)) : null), subUnit: wUnit(),
      bands: fatBands(sex), min: sex === 'F' ? 10 : 2, rangeUnit: '%',
    },
    { id: 'lean', title: tr('Massa magra', 'Lean mass'), unit: wUnit(), get: (m) => toW(lean(m)) },
    {
      id: 'ffmi', title: tr('FFMI', 'FFMI'), unit: '', get: (m) => (hm && lean(m) ? lean(m) / hm ** 2 + 6.1 * (1.8 - hm) : null),
      bands: ffmiBands(sex), min: 15, info: 'ffmi',
    },
    { id: 'bmi', title: tr('BMI', 'BMI'), unit: '', get: (m) => (hm && num(m.weight) ? num(m.weight) / hm ** 2 : null), bands: bmiBands, min: 15, info: 'bmi' },
    {
      id: 'whr', title: tr('Vita / altezza', 'Waist / height'), unit: '', get: (m) => (h && num(m.waist) ? num(m.waist) / h : null),
      bands: whrBands, min: 0.3, info: 'waistHeight', decimals: 2,
    },
  ]
}
const round1 = (x) => Math.round(x * 10) / 10

function TrendChart({ pts, sel, onSel, decimals = 1 }) {
  const W = 340
  const H = 190
  const padR = 46
  const vals = pts.map((p) => p.v)
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  if (hi - lo < 1e-9) {
    lo -= 1
    hi += 1
  }
  const pad = (hi - lo) * 0.25
  lo -= pad
  hi += pad
  const x = (i) => (pts.length === 1 ? (W - padR) / 2 : 18 + (i / (pts.length - 1)) * (W - padR - 36))
  const y = (v) => 14 + (1 - (v - lo) / (hi - lo)) * (H - 44)
  const P = pts.map((p, i) => [x(i), y(p.v)])
  const ticks = [0.2, 0.5, 0.8].map((t) => lo + (hi - lo) * (1 - t))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1="0" x2={W - padR + 6} y1={y(t)} y2={y(t)} className="trend-grid" />
          <text x={W - 4} y={y(t) + 5} textAnchor="end" className="trend-tick">
            {t.toLocaleString(locale(), { maximumFractionDigits: decimals })}
          </text>
        </g>
      ))}
      {sel != null && <line x1={P[sel][0]} x2={P[sel][0]} y1="6" y2={H - 28} className="trend-cursor" />}
      {P.length > 1 && <path d={smoothPath(P)} className="trend-line" />}
      {P.map(([px, py], i) => (
        <g key={i} onClick={() => onSel(i)} style={{ cursor: 'pointer' }}>
          <rect x={px - 16} y="0" width="32" height={H} fill="transparent" />
          {i === sel ? (
            <>
              <circle cx={px} cy={py} r="10" fill="#fff" />
              <circle cx={px} cy={py} r="4.5" fill="var(--accent)" />
            </>
          ) : (
            <circle cx={px} cy={py} r="4.5" fill="#d6d6db" />
          )}
          <text x={px} y={H - 6} textAnchor="middle" className={`trend-x ${i === sel ? 'on' : ''}`}>
            {pts.length <= 7 || i === sel || i === 0 || i === pts.length - 1 ? dateShort(pts[i].date) : ''}
          </text>
        </g>
      ))}
    </svg>
  )
}

function MetricDetail({ metric, list, onBack, onEdit }) {
  const entries = list.filter((m) => metric.get(m) != null).slice().reverse() // dalla più vecchia
  const pts = entries.map((m) => ({ date: m.date, v: metric.get(m), m }))
  const [sel, setSel] = useState(pts.length - 1)
  const [showAll, setShowAll] = useState(false)
  const d = metric.decimals ?? 1
  const f = (v) => fmt(v, d)
  const cur = pts[sel]
  const prev = sel > 0 ? pts[sel - 1] : null
  const delta = cur && prev ? cur.v - prev.v : null
  const info = metric.info ? INFO[metric.info] : null
  const vals = pts.map((p) => p.v)

  return (
    <>
      <SubHeader title={metric.title} onBack={onBack} />
      {pts.length === 0 ? (
        <div className="empty-day">{tr('Nessun dato. Registra una misura per vedere l\'andamento.', 'No data. Log a measurement to see the trend.')}</div>
      ) : (
        <>
          <div className="trend-wrap">
            <TrendChart pts={pts} sel={sel} onSel={setSel} decimals={d} />
          </div>
          <div className="card readout">
            <span className="metric-date">{formatDate(cur.date)}</span>
            <div className="readout-row">
              <div className="metric-main">
                <span className="metric-value">{f(cur.v)}</span>
                {metric.unit && <span className="metric-unit">{metric.unit}</span>}
                {metric.sub?.(cur.m) && (
                  <>
                    <span className="metric-sub">{metric.sub(cur.m)}</span>
                    <span className="metric-unit">{metric.subUnit}</span>
                  </>
                )}
                {delta != null && Math.abs(delta) > 1e-9 && (
                  <span className="delta-badge">
                    {delta > 0 ? '↑' : '↓'} {fmt(Math.abs(delta), d)}
                  </span>
                )}
              </div>
              {metric.bands && <Scale value={cur.v} bands={metric.bands} min={metric.min} />}
            </div>
            {pts.length > 1 && (
              <span className="readout-minmax">
                {tr('Minimo:', 'Min:')} {f(Math.min(...vals))} {tr('· Massimo:', '· Max:')} {f(Math.max(...vals))}
              </span>
            )}
          </div>
          <button className="card list-row" onClick={() => setShowAll(!showAll)}>
            <span className="list-icon"><List size={18} strokeWidth={2.2} aria-hidden /></span>
            <strong>{showAll ? tr('Nascondi i dati', 'Hide data') : tr('Visualizza tutti i dati', 'Show all data')}</strong>
          </button>
          {showAll && (
            <div className="card">
              {pts
                .slice()
                .reverse()
                .map((p, i) => (
                  <button key={i} className="log-row" onClick={() => onEdit(p.m)}>
                    <span className="row spread">
                      <span className="log-date">{formatDate(p.date)}</span>
                      <b className="metric-unit" style={{ color: 'var(--text)' }}>
                        {f(p.v)} {metric.unit}
                      </b>
                    </span>
                  </button>
                ))}
            </div>
          )}
        </>
      )}

      {metric.bands && (
        <div className="card bands-card">
          <strong className="bands-title">{tr('Fasce di riferimento', 'Reference ranges')}</strong>
          {metric.bands
            .map((b, i) => ({ ...b, from: i === 0 ? null : metric.bands[i - 1].to }))
            .reverse()
            .map((b, i) => (
              <div key={i} className="band-row">
                <i style={{ background: b.color }} />
                <div>
                  <b>{b.label}</b>
                  <span className="band-range">
                    {b.from == null ? `< ${fmt(b.to, d)}` : b.to === Infinity ? `≥ ${fmt(b.from, d)}` : `${fmt(b.from, d)} – ${fmt(b.to, d)}`}
                    {metric.rangeUnit ? ` ${metric.rangeUnit}` : ''}
                  </span>
                </div>
              </div>
            ))}
          {metric.id === 'weight' && <span className="muted small">{tr('Calcolate dal BMI con la tua altezza.', 'Calculated from BMI using your height.')}</span>}
        </div>
      )}

      {info && (
        <section className="learn">
          <h2 className="section-title">{tr('Scopri di più', 'Learn more')}</h2>
          <p>{info.what}</p>
          <p className="muted">{info.how}</p>
          <p>{info.read}</p>
        </section>
      )}
    </>
  )
}

export default function Profile({ data, setData, go }) {
  const profile = data.profile || {}
  const list = [...(data.measurements || [])].sort((a, b) => (a.date < b.date ? 1 : -1))
  const [editing, setEditing] = useState(null)
  const [info, setInfo] = useState(null)
  const [detail, setDetail] = useState(null)

  const setProfile = (patch) => setData((d) => ({ ...d, profile: { ...d.profile, ...patch } }))
  const saveMeasure = (m) => {
    setData((d) => ({ ...d, measurements: [...(d.measurements || []).filter((x) => x.id !== m.id), m] }))
    setEditing(null)
  }
  const deleteMeasure = (id) => {
    if (!confirm(tr('Eliminare queste misure?', 'Delete these measurements?'))) return
    setData((d) => ({ ...d, measurements: (d.measurements || []).filter((x) => x.id !== id) }))
    setEditing(null)
  }

  const metrics = buildMetrics(profile)
  const circ = MEASURES.filter((d) => !d.main).map((d) => ({ id: d.id, title: d.label, unit: d.unit, get: (m) => toL(num(m[d.id])) }))
  const age = ageFrom(profile.birthDate)
  const initial = (profile.name || '?').trim().charAt(0).toUpperCase()
  const photoInput = useRef(null)
  const pickPhoto = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      setProfile({ photo: await squarePhoto(file, 320) })
    } catch {
      alert(tr('Impossibile leggere questa immagine.', 'Unable to read this image.'))
    }
  }
  const newMeasure = () => setEditing({ m: { id: uid(), date: today() }, isNew: true })

  const sheets = (
    <>
      {editing && (
        <MeasureSheet
          key={editing.m.id}
          initial={editing.m}
          previous={list.find((x) => x.id !== editing.m.id)}
          onSave={saveMeasure}
          onDelete={editing.isNew ? null : () => deleteMeasure(editing.m.id)}
          onClose={() => setEditing(null)}
          onInfo={setInfo}
        />
      )}
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )

  if (detail) {
    const metric = [...metrics, ...circ].find((m) => m.id === detail)
    return (
      <>
        <MetricDetail metric={metric} list={list} onBack={() => setDetail(null)} onEdit={(m) => setEditing({ m, isNew: false })} />
        {sheets}
      </>
    )
  }

  const latestEntry = (metric) => list.find((m) => metric.get(m) != null)

  return (
    <>
      <header className="page-header stacked with-gear">
        <h1>{tr('Profilo', 'Profile')}</h1>
        <button className="sq-btn header-gear" onClick={() => go('settings')} aria-label={tr("Impostazioni", 'Settings')}>
          <Gear size={21} strokeWidth={2.1} aria-hidden />
        </button>
        <div className="muted sub">{tr('Dati personali e misure corporee', 'Personal data and body measurements')}</div>
      </header>

      <div className="card profile-card">
        <div className="profile-top">
          <button className={`avatar avatar-btn${!profile.photo && !profile.name?.trim() ? ' empty' : ''}`} onClick={() => photoInput.current.click()} aria-label={tr("Cambia foto profilo", 'Change profile photo')}>
            {profile.photo ? <img src={profile.photo} alt="" /> : profile.name?.trim() ? initial : <AvatarSilhouette />}
            <span className="avatar-cam"><Camera size={13} strokeWidth={2.4} aria-hidden /></span>
          </button>
          <input ref={photoInput} type="file" accept="image/*" hidden onChange={pickPhoto} />
          <div className="profile-name">
            <span className="pf-label">{tr('Nome', 'Name')}</span>
            <input
              className="name-input"
              value={profile.name || ''}
              placeholder={tr("Il tuo nome", 'Your name')}
              name="gymbro-display-name"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore
              onChange={(e) => setProfile({ name: e.target.value })}
            />
            {profile.photo && (
              <button className="link-btn" onClick={() => setProfile({ photo: null })}>
                {tr('Rimuovi foto', 'Remove photo')}
              </button>
            )}
          </div>
        </div>
        <div className="segmented">
          {[
            ['M', tr('Uomo', 'Male')],
            ['F', tr('Donna', 'Female')],
          ].map(([v, l]) => (
            <button key={v} className={profile.sex === v ? 'on' : ''} onClick={() => setProfile({ sex: v })}>
              {l}
            </button>
          ))}
        </div>
        <div className="profile-fields">
          <label className="pf-tile">
            <span className="pf-label">{tr('Data di nascita', 'Date of birth')}</span>
            <input className="pf-input pf-date" type="date" value={profile.birthDate || ''} onChange={(e) => setProfile({ birthDate: e.target.value })} />
            <span className="pf-sub">{age != null ? tr('{0} anni', '{0} years', [age]) : tr('Tocca per inserire', 'Tap to enter')}</span>
          </label>
          <label className="pf-tile">
            <span className="pf-label">{tr('Altezza', 'Height')}</span>
            <span className="pf-value-row">
              <UnitInput kind="l" className="pf-input" style={{ width: `${Math.max(String(inputL(profile.height) || '180').length, 2) * 0.4 + 0.1}em` }} autoComplete="off" value={profile.height || ''} placeholder={lUnit() === 'in' ? '71' : '180'} onValue={(v) => setProfile({ height: v })} />
              <span className="pf-unit">{lUnit()}</span>
            </span>
            <span className="pf-sub">{profile.height ? (lUnit() === 'in' ? feetInches(profile.height) : `${(profile.height / 100).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`) : tr('Tocca per inserire', 'Tap to enter')}</span>
          </label>
        </div>
      </div>

      <button className="btn primary block measure-btn" onClick={newMeasure}>
        <Plus size={18} strokeWidth={2.4} aria-hidden /> {list.length ? tr('Nuove misure', 'New measurements') : tr('Registra le prime misure', 'Log your first measurements')}
      </button>

      <h2 className="section-title">{tr('Composizione corporea', 'Body composition')}</h2>
      {list.length === 0 ? (
        <div className="empty-state locked">
          <span className="empty-ic"><Lock size={24} strokeWidth={1.9} aria-hidden /></span>
          <strong>{tr('Disponibile dopo le prime misure', 'Available after your first measurements')}</strong>
          <p className="muted small">{tr('Registra peso e, se li conosci, massa grassa e circonferenze: qui vedrai BMI, massa magra, FFMI e il loro andamento.', 'Log your weight and, if you know them, body fat and circumferences: here you\'ll see BMI, lean mass, FFMI and their trend.')}</p>
        </div>
      ) : (
      <div className="list">
        {metrics.filter((mt) => latestEntry(mt)).map((mt) => {
          const e = latestEntry(mt)
          const v = e ? mt.get(e) : null
          return (
            <MetricCard
              key={mt.id}
              title={mt.title}
              date={e ? formatDate(e.date) : null}
              value={v != null ? fmt(v, mt.decimals ?? 1) : null}
              unit={mt.unit}
              sub={e && mt.sub ? mt.sub(e) : null}
              subUnit={mt.subUnit}
              empty={v == null ? '—' : null}
              scale={v != null && mt.bands ? <Scale value={v} bands={mt.bands} min={mt.min} /> : null}
              onClick={() => setDetail(mt.id)}
            />
          )
        })}
      </div>
      )}

      {circ.some((c) => latestEntry(c)) && (
        <>
          <h2 className="section-title">{tr('Circonferenze', 'Circumferences')}</h2>
          <div className="circ-grid">
            {circ
              .filter((c) => latestEntry(c))
              .map((c) => {
                const pts = list.filter((m) => c.get(m) != null).map((m) => ({ date: m.date, v: c.get(m) })).reverse()
                const last = pts[pts.length - 1].v
                const diff = pts.length > 1 ? last - pts[pts.length - 2].v : null
                return (
                  <button key={c.id} className="card circ-card" onClick={() => setDetail(c.id)}>
                    <span className="circ-title">{c.title}</span>
                    <span className="metric-main">
                      <span className="metric-value circ-value">{fmt(last)}</span>
                      <span className="metric-unit">{lUnit()}</span>
                    </span>
                    <span className="row spread">
                      {diff != null && Math.abs(diff) > 1e-9 ? (
                        <span className="delta-badge small-badge">
                          {diff > 0 ? '↑' : '↓'} {fmt(Math.abs(diff))}
                        </span>
                      ) : (
                        <span />
                      )}
                      {pts.length > 1 && <Sparkline pts={pts} />}
                    </span>
                  </button>
                )
              })}
          </div>
        </>
      )}

      <button className="link-btn" style={{ alignSelf: 'center' }} onClick={() => setInfo('measures')}>
        {tr('Come prendere le misure correttamente?', 'How to take measurements correctly?')}
      </button>
      <p className="muted small note">{tr('I dati del profilo restano solo su questo dispositivo e sono inclusi nel backup.', 'Profile data stays only on this device and is included in the backup.')}</p>
      {sheets}
    </>
  )
}

// Ritaglio quadrato centrato e ridimensionamento: la foto resta piccola (~30 KB) nel salvataggio locale
async function squarePhoto(file, size) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = c.height = size
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return c.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Sagoma segnaposto per il profilo senza foto
function AvatarSilhouette() {
  return (
    <svg className="silhouette" viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="sil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9aa1ad" />
          <stop offset="1" stopColor="#5d636e" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="25" r="11" fill="url(#sil)" />
      <path d="M10 64c0-13 9.8-22 22-22s22 9 22 22z" fill="url(#sil)" />
    </svg>
  )
}
