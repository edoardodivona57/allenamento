import { List, Camera, Plus, X, Lock, Settings as Gear } from 'lucide-react'
import { useRef, useState } from 'react'
import { uid, formatDate } from '../store.js'
import { InfoSheet, Sparkline, smoothPath } from './Analysis.jsx'
import { INFO } from '../info.js'
import { SubHeader, Scale, MetricCard, GOOD, OKISH, WARN, BAD, NEUTRAL } from '../components.jsx'

export const MEASURES = [
  { id: 'weight', label: 'Peso', unit: 'kg', main: true },
  { id: 'bodyFat', label: 'Massa grassa', unit: '%', main: true },
  { id: 'neck', label: 'Collo', unit: 'cm' },
  { id: 'shoulders', label: 'Spalle', unit: 'cm' },
  { id: 'chest', label: 'Petto', unit: 'cm' },
  { id: 'waist', label: 'Vita', unit: 'cm' },
  { id: 'hips', label: 'Fianchi', unit: 'cm' },
  { id: 'armR', label: 'Braccio dx', unit: 'cm' },
  { id: 'armL', label: 'Braccio sx', unit: 'cm' },
  { id: 'forearm', label: 'Avambraccio', unit: 'cm' },
  { id: 'thighR', label: 'Coscia dx', unit: 'cm' },
  { id: 'thighL', label: 'Coscia sx', unit: 'cm' },
  { id: 'calf', label: 'Polpaccio', unit: 'cm' },
]

const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v))
const fmt = (x, d = 1) => x.toLocaleString('it-IT', { maximumFractionDigits: d })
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
          <h2>{onDelete ? 'Modifica misure' : 'Nuove misure'}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Chiudi">
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
        <label className="field">
          <span>Data</span>
          <input type="date" value={m.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <div className="measure-grid">
          {MEASURES.map((d) => (
            <label key={d.id} className={`mfield ${d.main ? 'main' : ''}`}>
              <span>
                {d.label} <em>{d.unit}</em>
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={m[d.id] ?? ''}
                placeholder={previous?.[d.id] ?? '–'}
                onChange={(e) => set(d.id, e.target.value)}
              />
            </label>
          ))}
        </div>
        <button className="link-btn" onClick={() => onInfo('measures')}>
          Come prendere le misure correttamente?
        </button>
        <div className="sheet-actions">
          {onDelete && (
            <button className="btn danger-text" onClick={onDelete}>
              Elimina
            </button>
          )}
          <button className="btn primary" onClick={() => onSave(m)}>
            Salva
          </button>
        </div>
      </div>
    </div>
  )
}


const dateShort = (d) => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })

// Fasce di riferimento
const B = (to, label, color) => ({ to, label, color })
const bmiBands = [B(18.5, 'Sottopeso', WARN), B(25, 'Normale', GOOD), B(30, 'Alto', WARN), B(Infinity, 'Molto alto', BAD)]
const fatBands = (sex) =>
  sex === 'F'
    ? [B(14, 'Essenziale', WARN), B(21, 'Atletico', GOOD), B(25, 'Fitness', GOOD), B(32, 'Nella media', OKISH), B(Infinity, 'Alto', WARN)]
    : [B(6, 'Essenziale', WARN), B(14, 'Atletico', GOOD), B(18, 'Fitness', GOOD), B(25, 'Nella media', OKISH), B(Infinity, 'Alto', WARN)]
const ffmiBands = (sex) => {
  const k = sex === 'F' ? 3 : 0
  return [B(18 - k, 'Basso', NEUTRAL), B(20 - k, 'Nella media', OKISH), B(22 - k, 'Buono', GOOD), B(25 - k, 'Molto alto', GOOD), B(Infinity, 'Eccezionale', GOOD)]
}
const whrBands = [B(0.4, 'Molto basso', WARN), B(0.5, 'Sano', GOOD), B(0.6, 'Alto', WARN), B(Infinity, 'Molto alto', BAD)]

// Indicatori calcolati per ogni misurazione
function buildMetrics(profile) {
  const h = num(profile.height)
  const hm = h ? h / 100 : null
  const sex = profile.sex
  const lean = (m) => (num(m.weight) && num(m.bodyFat) != null ? num(m.weight) * (1 - num(m.bodyFat) / 100) : null)
  return [
    {
      id: 'weight', title: 'Peso', unit: 'kg', get: (m) => num(m.weight),
      bands: hm ? bmiBands.map((b) => ({ ...b, to: b.to === Infinity ? b.to : round1(b.to * hm * hm) })) : null,
      min: hm ? round1(15 * hm * hm) : 0, info: 'bmi', rangeUnit: 'kg',
    },
    {
      id: 'bodyFat', title: 'Massa grassa', unit: '%', get: (m) => num(m.bodyFat),
      sub: (m) => (num(m.weight) && num(m.bodyFat) != null ? fmt((num(m.weight) * num(m.bodyFat)) / 100) : null), subUnit: 'kg',
      bands: fatBands(sex), min: sex === 'F' ? 10 : 2, rangeUnit: '%',
    },
    { id: 'lean', title: 'Massa magra', unit: 'kg', get: lean },
    {
      id: 'ffmi', title: 'FFMI', unit: '', get: (m) => (hm && lean(m) ? lean(m) / hm ** 2 + 6.1 * (1.8 - hm) : null),
      bands: ffmiBands(sex), min: 15, info: 'ffmi',
    },
    { id: 'bmi', title: 'BMI', unit: '', get: (m) => (hm && num(m.weight) ? num(m.weight) / hm ** 2 : null), bands: bmiBands, min: 15, info: 'bmi' },
    {
      id: 'whr', title: 'Vita / altezza', unit: '', get: (m) => (h && num(m.waist) ? num(m.waist) / h : null),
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
            {t.toLocaleString('it-IT', { maximumFractionDigits: decimals })}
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
        <div className="empty-day">Nessun dato. Registra una misura per vedere l'andamento.</div>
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
                Minimo: {f(Math.min(...vals))} · Massimo: {f(Math.max(...vals))}
              </span>
            )}
          </div>
          <button className="card list-row" onClick={() => setShowAll(!showAll)}>
            <span className="list-icon"><List size={18} strokeWidth={2.2} aria-hidden /></span>
            <strong>{showAll ? 'Nascondi i dati' : 'Visualizza tutti i dati'}</strong>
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
          <strong className="bands-title">Fasce di riferimento</strong>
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
          {metric.id === 'weight' && <span className="muted small">Calcolate dal BMI con la tua altezza.</span>}
        </div>
      )}

      {info && (
        <section className="learn">
          <h2 className="section-title">Scopri di più</h2>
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
    if (!confirm('Eliminare queste misure?')) return
    setData((d) => ({ ...d, measurements: (d.measurements || []).filter((x) => x.id !== id) }))
    setEditing(null)
  }

  const metrics = buildMetrics(profile)
  const circ = MEASURES.filter((d) => !d.main).map((d) => ({ id: d.id, title: d.label, unit: d.unit, get: (m) => num(m[d.id]) }))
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
      alert('Impossibile leggere questa immagine.')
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
        <h1>Profilo</h1>
        <button className="sq-btn header-gear" onClick={() => go('settings')} aria-label="Impostazioni">
          <Gear size={21} strokeWidth={2.1} aria-hidden />
        </button>
        <div className="muted sub">Dati personali e misure corporee</div>
      </header>

      <div className="card profile-card">
        <div className="profile-top">
          <button className={`avatar avatar-btn${!profile.photo && !profile.name?.trim() ? ' empty' : ''}`} onClick={() => photoInput.current.click()} aria-label="Cambia foto profilo">
            {profile.photo ? <img src={profile.photo} alt="" /> : profile.name?.trim() ? initial : <AvatarSilhouette />}
            <span className="avatar-cam"><Camera size={13} strokeWidth={2.4} aria-hidden /></span>
          </button>
          <input ref={photoInput} type="file" accept="image/*" hidden onChange={pickPhoto} />
          <div className="profile-name">
            <span className="pf-label">Nome</span>
            <input
              className="name-input"
              value={profile.name || ''}
              placeholder="Il tuo nome"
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
                Rimuovi foto
              </button>
            )}
          </div>
        </div>
        <div className="segmented">
          {[
            ['M', 'Uomo'],
            ['F', 'Donna'],
          ].map(([v, l]) => (
            <button key={v} className={profile.sex === v ? 'on' : ''} onClick={() => setProfile({ sex: v })}>
              {l}
            </button>
          ))}
        </div>
        <div className="profile-fields">
          <label className="pf-tile">
            <span className="pf-label">Data di nascita</span>
            <input className="pf-input pf-date" type="date" value={profile.birthDate || ''} onChange={(e) => setProfile({ birthDate: e.target.value })} />
            <span className="pf-sub">{age != null ? `${age} anni` : 'Tocca per inserire'}</span>
          </label>
          <label className="pf-tile">
            <span className="pf-label">Altezza</span>
            <span className="pf-value-row">
              <input className="pf-input" style={{ width: `${Math.max(String(profile.height || '180').length, 2) * 0.4 + 0.1}em` }} type="number" inputMode="decimal" autoComplete="off" value={profile.height || ''} placeholder="180" onChange={(e) => setProfile({ height: e.target.value })} />
              <span className="pf-unit">cm</span>
            </span>
            <span className="pf-sub">{profile.height ? `${(profile.height / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m` : 'Tocca per inserire'}</span>
          </label>
        </div>
      </div>

      <button className="btn primary block measure-btn" onClick={newMeasure}>
        <Plus size={18} strokeWidth={2.4} aria-hidden /> {list.length ? 'Nuove misure' : 'Registra le prime misure'}
      </button>

      <h2 className="section-title">Composizione corporea</h2>
      {list.length === 0 ? (
        <div className="empty-state locked">
          <span className="empty-ic"><Lock size={24} strokeWidth={1.9} aria-hidden /></span>
          <strong>Disponibile dopo le prime misure</strong>
          <p className="muted small">Registra peso e, se li conosci, massa grassa e circonferenze: qui vedrai BMI, massa magra, FFMI e il loro andamento.</p>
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
          <h2 className="section-title">Circonferenze</h2>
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
                      <span className="metric-unit">cm</span>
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
        Come prendere le misure correttamente?
      </button>
      <p className="muted small note">I dati del profilo restano solo su questo dispositivo e sono inclusi nel backup.</p>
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
