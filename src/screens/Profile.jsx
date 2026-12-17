import { useState } from 'react'
import { uid, formatDate } from '../store.js'
import { InfoSheet, Sparkline } from './Analysis.jsx'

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
            ✕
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

export default function Profile({ data, setData }) {
  const profile = data.profile || {}
  const list = [...(data.measurements || [])].sort((a, b) => (a.date < b.date ? 1 : -1))
  const [editing, setEditing] = useState(null)
  const [info, setInfo] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const setProfile = (patch) => setData((d) => ({ ...d, profile: { ...d.profile, ...patch } }))

  const saveMeasure = (m) => {
    setData((d) => {
      const others = (d.measurements || []).filter((x) => x.id !== m.id)
      return { ...d, measurements: [...others, m] }
    })
    setEditing(null)
  }
  const deleteMeasure = (id) => {
    if (!confirm('Eliminare queste misure?')) return
    setData((d) => ({ ...d, measurements: (d.measurements || []).filter((x) => x.id !== id) }))
    setEditing(null)
  }

  // Indicatori
  const h = num(profile.height)
  const weight = latestOf(list, 'weight')
  const bf = latestOf(list, 'bodyFat')
  const waist = latestOf(list, 'waist')
  const w = weight ? num(weight.weight) : null
  const bmi = h && w ? w / (h / 100) ** 2 : null
  const ffmi = h && w && bf ? (w * (1 - num(bf.bodyFat) / 100)) / (h / 100) ** 2 + 6.1 * (1.8 - h / 100) : null
  const whr = h && waist ? num(waist.waist) / h : null
  const age = ageFrom(profile.birthDate)

  const bmiLabel = (b) => (b < 18.5 ? 'Sottopeso' : b < 25 ? 'Normopeso' : b < 30 ? 'Sovrappeso' : 'Obesità')
  const initial = (profile.name || '?').trim().charAt(0).toUpperCase()

  const tracked = MEASURES.filter((d) => latestOf(list, d.id))

  return (
    <>
      <header className="page-header">
        <h1>Profilo</h1>
      </header>

      <div className="card profile-card">
        <div className="profile-top">
          <div className="avatar">{initial}</div>
          <input
            className="name-input"
            value={profile.name || ''}
            placeholder="Il tuo nome"
            onChange={(e) => setProfile({ name: e.target.value })}
          />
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
          <label className="field">
            <span>Data di nascita{age != null && ` · ${age} anni`}</span>
            <input type="date" value={profile.birthDate || ''} onChange={(e) => setProfile({ birthDate: e.target.value })} />
          </label>
          <label className="field">
            <span>Altezza (cm)</span>
            <input
              type="number"
              inputMode="decimal"
              value={profile.height || ''}
              placeholder="180"
              onChange={(e) => setProfile({ height: e.target.value })}
            />
          </label>
        </div>
      </div>

      <h2 className="section-title">Composizione corporea</h2>
      <div className="kpis">
        <button className="kpi" onClick={() => setEditing({ m: { id: uid(), date: today() }, isNew: true })}>
          <b>{w != null ? `${fmt(w)}` : '—'}</b>
          <span>peso (kg)</span>
          {weight && <span className="kpi-hint">{formatDate(weight.date)}</span>}
        </button>
        <button className="kpi" onClick={() => setInfo('bmi')}>
          <i className="info-dot">i</i>
          <b>{bmi ? fmt(bmi) : '—'}</b>
          <span>BMI</span>
          <span className="kpi-hint">{bmi ? bmiLabel(bmi) : 'serve peso e altezza'}</span>
        </button>
        <button className="kpi" onClick={() => setInfo('ffmi')}>
          <i className="info-dot">i</i>
          <b>{ffmi ? fmt(ffmi) : '—'}</b>
          <span>FFMI</span>
          <span className="kpi-hint">{ffmi ? 'massa magra' : 'serve % grasso'}</span>
        </button>
        <button className="kpi" onClick={() => setInfo('waistHeight')}>
          <i className="info-dot">i</i>
          <b>{whr ? fmt(whr, 2) : '—'}</b>
          <span>vita / altezza</span>
          <span className="kpi-hint">{whr ? (whr < 0.5 ? 'sotto 0,5 ✓' : 'sopra 0,5') : 'serve la vita'}</span>
        </button>
        <div className="kpi">
          <b>{bf ? `${fmt(num(bf.bodyFat))}%` : '—'}</b>
          <span>massa grassa</span>
        </div>
        <div className="kpi">
          <b>{w && bf ? fmt(w * (1 - num(bf.bodyFat) / 100)) : '—'}</b>
          <span>massa magra (kg)</span>
        </div>
      </div>

      <button className="btn primary wide" onClick={() => setEditing({ m: { id: uid(), date: today() }, isNew: true })}>
        + Registra misure
      </button>

      {tracked.length > 0 && (
        <div className="card">
          <div className="card-title">
            <strong>Andamento</strong>
          </div>
          <span className="muted small">Ultimo valore e variazione dalla prima misura</span>
          {tracked.map((d) => {
            const pts = seriesOf(list, d.id)
            const last = pts[pts.length - 1].v
            const diff = pts.length > 1 ? last - pts[0].v : null
            return (
              <div key={d.id} className="e1rm-row">
                <div className="e1rm-info">
                  <span>{d.label}</span>
                  <span className="muted small">
                    {pts.length} {pts.length === 1 ? 'misura' : 'misure'}
                    {diff != null && diff !== 0 && (
                      <span className="neutral-delta">
                        {' '}
                        · {diff > 0 ? '+' : '−'}
                        {fmt(Math.abs(diff))} {d.unit}
                      </span>
                    )}
                  </span>
                </div>
                {pts.length > 1 && <Sparkline pts={pts} />}
                <b className="e1rm-val">
                  {fmt(last)} {d.unit}
                </b>
              </div>
            )
          })}
        </div>
      )}

      {list.length > 0 && (
        <div className="card">
          <strong>Registro</strong>
          {(showAll ? list : list.slice(0, 5)).map((m) => {
            const filled = MEASURES.filter((d) => num(m[d.id]) != null)
            return (
              <button key={m.id} className="log-row" onClick={() => setEditing({ m, isNew: false })}>
                <span className="log-date">{formatDate(m.date)}</span>
                <span className="muted small ellipsis">
                  {filled
                    .slice(0, 4)
                    .map((d) => `${d.label} ${fmt(num(m[d.id]))}${d.unit === '%' ? '%' : ''}`)
                    .join(' · ')}
                  {filled.length > 4 && ` +${filled.length - 4}`}
                </span>
              </button>
            )
          })}
          {list.length > 5 && (
            <button className="link-btn" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Mostra meno' : `Mostra tutte (${list.length})`}
            </button>
          )}
        </div>
      )}

      <p className="muted small note">I dati del profilo restano solo su questo dispositivo e sono inclusi nel backup.</p>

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
}
