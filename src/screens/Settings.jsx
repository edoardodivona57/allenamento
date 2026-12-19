import { Check } from 'lucide-react'
import { SubHeader } from '../components.jsx'
import BackupSection from './BackupSection.jsx'
import { restSoundOn, restSoundLoud, hasAudioSession, canVibrate, unlockRestSound, playRestSound } from '../restSound.js'
import { LANGS, prefs, applyPrefs, tr, fmtNum, toW, toL, fmtDate, locale } from '../i18n.js'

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
    <div className={`segmented small-seg settings-seg${options.length > 2 ? ' wide' : ''}`}>
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => value !== v && onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

const SAMPLE = new Date(2026, 11, 16, 18, 30)

export default function Settings({ data, setData, onBack }) {
  const p = prefs()
  const soundOn = restSoundOn(data)
  const vib = canVibrate()
  const loud = restSoundLoud(data)
  const mon = SAMPLE.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')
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

      <h2 className="section-title">{tr('Data e ora', 'Date and time')}</h2>
      <div className="card settings-card">
        <div className="settings-row static">
          <span className="settings-text">
            <strong>{tr('Data', 'Date')}</strong>
            <span className="muted small">{tr('Giorno o mese per primo', 'Day or month first')}</span>
          </span>
          <Seg value={p.dateOrder} options={[['auto', tr('Auto', 'Auto')], ['dmy', `16 ${mon}`], ['mdy', `${mon} 16`]]} onChange={(v) => applyPrefs({ dateOrder: v })} />
        </div>
        <div className="settings-row static">
          <span className="settings-text">
            <strong>{tr('Orologio', 'Clock')}</strong>
            <span className="muted small">{tr('Formato delle ore', 'Time format')}</span>
          </span>
          <Seg value={p.clock} options={[['auto', tr('Auto', 'Auto')], ['24', '24 h'], ['12', '12 h']]} onChange={(v) => applyPrefs({ clock: v })} />
        </div>
        <div className="settings-example">
          <span className="eyebrow">{tr('Anteprima', 'Preview')}</span>
          <div className="settings-example-row">
            <span>{tr('Allenamento', 'Workout')}</span>
            <b className="settings-date">{fmtDate(SAMPLE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b>
          </div>
          <div className="settings-example-row">
            <span>{tr('Inizio', 'Start')}</span>
            <b className="settings-date">{fmtDate(SAMPLE, { hour: '2-digit', minute: '2-digit' })}</b>
          </div>
        </div>
      </div>

      <h2 className="section-title">{tr('Allenamento', 'Workout')}</h2>
      <div className="card settings-card">
        <div className="settings-row static">
          <span className="settings-text">
            <strong>{tr('Avviso a fine recupero', 'End of rest alert')}</strong>
            <span className="muted small">
              {vib
                ? tr('Suono e vibrazione quando finisce il timer', 'Sound and vibration when the timer ends')
                : tr('Suono quando finisce il timer', 'Sound when the timer ends')}
            </span>
          </span>
          <button
            className={`switch ${soundOn ? 'on' : ''}`}
            onClick={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), restSound: !restSoundOn(d) } }))}
            role="switch"
            aria-checked={soundOn}
            aria-label={tr('Avviso a fine recupero', 'End of rest alert')}
          >
            <span />
          </button>
        </div>
        {soundOn && hasAudioSession() && (
          <div className="settings-row static">
            <span className="settings-text">
              <strong>{tr('Anche in silenzioso', 'Even when silenced')}</strong>
              <span className="muted small">
                {tr('Suona anche con il tasto silenzioso attivo. La musica di altre app può fermarsi un attimo.', 'Plays even with the silent switch on. Music from other apps may pause briefly.')}
              </span>
            </span>
            <button
              className={`switch ${loud ? 'on' : ''}`}
              onClick={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), restSoundSilent: !restSoundLoud(d) } }))}
              role="switch"
              aria-checked={loud}
              aria-label={tr('Anche in silenzioso', 'Even when silenced')}
            >
              <span />
            </button>
          </div>
        )}
        {soundOn && (
          <button
            className="btn small settings-test"
            onClick={() => {
              unlockRestSound()
              playRestSound(loud)
            }}
          >
            {tr('Prova il suono', 'Test the sound')}
          </button>
        )}
      </div>
      {!vib && (
        <p className="muted small note">
          {tr(
            hasAudioSession()
              ? "Su iPhone l'avviso è solo sonoro: le app web non possono far vibrare il telefono. A schermo bloccato il suono non si sente."
              : "Su iPhone l'avviso è solo sonoro: le app web non possono far vibrare il telefono. Il suono non si sente se il tasto silenzioso è attivo o se lo schermo è bloccato.",
            hasAudioSession()
              ? "On iPhone the alert is sound only: web apps can't make the phone vibrate. You won't hear it while the screen is locked."
              : "On iPhone the alert is sound only: web apps can't make the phone vibrate. You won't hear it if the silent switch is on or the screen is locked."
          )}
        </p>
      )}

      <div className="settings-backup">
        <BackupSection data={data} setData={setData} />
      </div>
    </>
  )
}
