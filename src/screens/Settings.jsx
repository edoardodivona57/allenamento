import { Check } from 'lucide-react'
import { SubHeader } from '../components.jsx'
import { prefsOf, tr } from '../i18n.js'

const LANGS = [
  { id: 'it', label: 'Italiano', sub: 'Italiano' },
  { id: 'en', label: 'English', sub: 'Inglese' },
]

function Seg({ value, options, onChange }) {
  return (
    <div className="segmented small-seg settings-seg">
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export default function Settings({ data, setData, onBack }) {
  const p = prefsOf(data)
  const set = (patch) => setData((d) => ({ ...d, settings: { ...(d.settings || {}), ...patch } }))
  const ex = (kg) => (p.weight === 'lb' ? `${(kg * 2.20462262).toLocaleString(p.lang === 'en' ? 'en-GB' : 'it-IT', { maximumFractionDigits: 1 })} lb` : `${kg} kg`)
  const exL = (cm) => (p.length === 'in' ? `${(cm / 2.54).toLocaleString(p.lang === 'en' ? 'en-GB' : 'it-IT', { maximumFractionDigits: 1 })} in` : `${cm} cm`)

  return (
    <>
      <SubHeader title={tr('Impostazioni', 'Settings')} onBack={onBack} />

      <h2 className="section-title">{tr('Lingua', 'Language')}</h2>
      <div className="card settings-card">
        {LANGS.map((l) => (
          <button key={l.id} className="settings-row" onClick={() => set({ lang: l.id })}>
            <span className="settings-text">
              <strong>{l.label}</strong>
              <span className="muted small">{p.lang === 'en' ? (l.id === 'it' ? 'Italian' : 'English') : l.sub}</span>
            </span>
            {p.lang === l.id && (
              <span className="settings-check"><Check size={18} strokeWidth={2.6} aria-hidden /></span>
            )}
          </button>
        ))}
      </div>

      <h2 className="section-title">{tr('Unità di misura', 'Units')}</h2>
      <div className="card settings-card">
        <div className="settings-row static">
          <span className="settings-text">
            <strong>{tr('Pesi', 'Weight')}</strong>
            <span className="muted small">{tr('Carichi e peso corporeo', 'Loads and body weight')}</span>
          </span>
          <Seg value={p.weight} options={[['kg', 'kg'], ['lb', 'lb']]} onChange={(v) => set({ weightUnit: v })} />
        </div>
        <div className="settings-row static">
          <span className="settings-text">
            <strong>{tr('Lunghezze', 'Length')}</strong>
            <span className="muted small">{tr('Altezza e circonferenze', 'Height and circumferences')}</span>
          </span>
          <Seg value={p.length} options={[['cm', 'cm'], ['in', 'in']]} onChange={(v) => set({ lengthUnit: v })} />
        </div>
        <div className="settings-example">
          <span className="eyebrow">{tr('Anteprima', 'Preview')}</span>
          <div className="settings-example-row">
            <span>{tr('Panca piana', 'Bench press')}</span>
            <b>{ex(100)} × 8</b>
          </div>
          <div className="settings-example-row">
            <span>{tr('Altezza', 'Height')}</span>
            <b>{exL(180)}</b>
          </div>
        </div>
      </div>
      <p className="muted small note">
        {tr(
          'I dati restano salvati in kg e cm: cambiare unità non modifica lo storico, cambia solo come i valori vengono mostrati e inseriti.',
          'Your data is always stored in kg and cm: changing units never alters your history, only how values are shown and entered.'
        )}
      </p>
    </>
  )
}
