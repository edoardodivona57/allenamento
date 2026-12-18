import { Check } from 'lucide-react'
import { SubHeader } from '../components.jsx'
import { LANGS, prefs, applyPrefs, tr, fmtNum, toW, toL } from '../i18n.js'

// Nome di ogni lingua nella lingua attuale (sotto al nome nella lingua stessa)
const langName = (id) =>
  ({
    it: tr('Italiano', 'Italian'),
    en: tr('Inglese', 'English'),
    de: tr('Tedesco', 'German'),
    fr: tr('Francese', 'French'),
    es: tr('Spagnolo', 'Spanish'),
  })[id]

function Seg({ value, options, onChange }) {
  return (
    <div className="segmented small-seg settings-seg">
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => value !== v && onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export default function Settings({ onBack }) {
  const p = prefs()
  return (
    <>
      <SubHeader title={tr('Impostazioni', 'Settings')} onBack={onBack} />

      <h2 className="section-title">{tr('Lingua', 'Language')}</h2>
      <div className="card settings-card">
        {LANGS.map((l) => (
          <button key={l.id} className="settings-row" onClick={() => p.lang !== l.id && applyPrefs({ lang: l.id })}>
            <span className="settings-text">
              <strong>{l.name}</strong>
              {langName(l.id) !== l.name && <span className="muted small">{langName(l.id)}</span>}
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
          <Seg value={p.weight} options={[['kg', 'kg'], ['lb', 'lb']]} onChange={(v) => applyPrefs({ weightUnit: v })} />
        </div>
        <div className="settings-row static">
          <span className="settings-text">
            <strong>{tr('Lunghezze', 'Length')}</strong>
            <span className="muted small">{tr('Altezza e circonferenze', 'Height and circumferences')}</span>
          </span>
          <Seg value={p.length} options={[['cm', 'cm'], ['in', 'in']]} onChange={(v) => applyPrefs({ lengthUnit: v })} />
        </div>
        <div className="settings-example">
          <span className="eyebrow">{tr('Anteprima', 'Preview')}</span>
          <div className="settings-example-row">
            <span>{tr('Panca piana', 'Bench press')}</span>
            <b>{fmtNum(toW(100))} {p.weight} × 8</b>
          </div>
          <div className="settings-example-row">
            <span>{tr('Altezza', 'Height')}</span>
            <b>{fmtNum(toL(180))} {p.length}</b>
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
