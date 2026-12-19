import { Check } from 'lucide-react'
import { SubHeader } from '../components.jsx'
import BackupSection from './BackupSection.jsx'
import { restSoundOn, restSoundLoud, hasAudioSession, canVibrate, unlockRestSound, playRestSound } from '../restSound.js'
import { pushAvailable, pushSupported, restPushOn, permission, enablePush, disablePush, saveRestInfo, scheduleRestPush } from '../restPush.js'
import { useState } from 'react'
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

// Notifica di fine recupero anche fuori dall'app (Web Push tramite il server in worker/)
function PushRow({ data, setData }) {
  const on = restPushOn(data)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const supported = pushSupported()
  const denied = permission() === 'denied'
  const set = (v) => setData((d) => ({ ...d, settings: { ...(d.settings || {}), restPush: v } }))
  const toggle = async () => {
    if (busy) return
    setBusy(true)
    setMsg(null)
    try {
      if (on) {
        await disablePush()
        set(false)
      } else if (await enablePush()) set(true)
      else setMsg(permission() === 'denied' ? 'denied' : 'error')
    } catch {
      setMsg('error')
    }
    setBusy(false)
  }
  const test = async () => {
    const at = Date.now() + 10000
    await saveRestInfo({ at, title: tr('Recupero finito', 'Rest is over'), body: tr('Prova riuscita: la notifica funziona.', 'Test passed: notifications work.') })
    await scheduleRestPush(at)
    setMsg('test')
  }
  let status = null
  let ok = false
  if (!supported) status = tr("Disponibile aprendo Gym Bro dall'icona sulla Home (iPhone con iOS 16.4 o successivo).", 'Available when you open Gym Bro from its Home Screen icon (iPhone with iOS 16.4 or later).')
  else if (denied || msg === 'denied') status = tr('Notifiche bloccate: attivale in Impostazioni iPhone > Notifiche > Gym Bro.', 'Notifications are blocked: turn them on in iPhone Settings > Notifications > Gym Bro.')
  else if (msg === 'error') status = tr('Attivazione non riuscita. Controlla la connessione e riprova.', "Couldn't turn it on. Check your connection and try again.")
  else if (msg === 'test') status = tr('La notifica arriva tra 10 secondi: blocca lo schermo o passa a un\'altra app.', 'The notification arrives in 10 seconds: lock the screen or switch to another app.')
  else if (on) {
    status = tr('Notifiche attive su questo dispositivo.', 'Notifications are on for this device.')
    ok = true
  }
  return (
    <>
      <div className="settings-row static push-row">
        <span className="settings-text">
          <strong>{tr("Notifica fuori dall'app", 'Notify outside the app')}</strong>
          <span className="muted small">
            {tr(
              "Ti avvisa anche se usi altre app o lo schermo è bloccato. Al server arriva solo l'orario di fine, nessun dato di allenamento.",
              'Alerts you even when you use other apps or the screen is locked. The server only gets the end time, no workout data.'
            )}
          </span>
        </span>
        <button
          className={`switch ${on ? 'on' : ''}`}
          onClick={toggle}
          disabled={!supported || busy}
          role="switch"
          aria-checked={on}
          aria-label={tr("Notifica fuori dall'app", 'Notify outside the app')}
        >
          <span />
        </button>
      </div>
      {status && <p className={`muted small push-status${ok ? ' ok' : ''}`}>{status}</p>}
      {ok && (
        <button className="btn small settings-test" onClick={test}>
          {tr('Prova la notifica', 'Test the notification')}
        </button>
      )}
    </>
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
        {pushAvailable() && <PushRow data={data} setData={setData} />}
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
