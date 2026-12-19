import { tr } from '../i18n.js'
import { Check, Link2, Lock, Mail, RefreshCw, Share, ShieldCheck, UserCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { encodeProgram, shareUrl, programFile } from '../share.js'
import { InfoBtn, InfoSheet } from './Analysis.jsx'
import { useDrive, driveAvailable, uploadSharedFile, startAuth, hashOf, sharePrivately, updateSharedFile, deleteSharedFile, DEFAULT_FOLDER } from '../drive.js'
import { fmtDate } from '../i18n.js'

// Link corti già creati: { [programId]: { id, hash } }, così non ricarico la stessa scheda su Drive a ogni condivisione
const LINKS_KEY = 'gym-bro-share-links'
const readLinks = () => {
  try {
    return JSON.parse(localStorage.getItem(LINKS_KEY)) || {}
  } catch {
    return {}
  }
}

// Condivisioni private: { [programId]: [{ email, fileId, hash, at }] }. Un file per atleta, riscritto con "Aggiorna"
const PRIVATE_KEY = 'gym-bro-private-shares'
const readPrivate = () => {
  try {
    return JSON.parse(localStorage.getItem(PRIVATE_KEY)) || {}
  } catch {
    return {}
  }
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Testo della mail che Google manda all'atleta (Google aggiunge intestazione e riquadro del file)
function inviteText(program, coach, url) {
  const detail = [
    program.meso?.weeks ? tr('mesociclo di {0} settimane', '{0}-week mesocycle', [program.meso.weeks]) + (program.meso.deload ? tr(' con scarico finale', ' with a final deload', []) : '') : '',
    program.days.length === 1 ? tr('1 giorno', '1 day') : tr('{0} giorni', '{0} days', [program.days.length]),
  ]
    .filter(Boolean)
    .join(' · ')
  const intro = coach
    ? tr('{0} ti ha preparato il programma di allenamento "{1}" ({2}).', '{0} has prepared the training program "{1}" for you ({2}).', [coach, program.name, detail])
    : tr('Ecco il tuo programma di allenamento "{0}" ({1}).', 'Here is your training program "{0}" ({1}).', [program.name, detail])
  return [
    intro,
    tr('Aprilo con Gym Bro: {0}', 'Open it with Gym Bro: {0}', [url]),
    tr('Al primo accesso entra con questo account Google e approva la scheda: serve una volta sola. Quando il programma viene aggiornato, riapri lo stesso link.', 'The first time, sign in with this Google account and approve the program: you only need to do it once. When the program is updated, open the same link again.'),
  ].join('\n\n')
}

export default function ShareSheet({ program, coachName = '', onClose }) {
  const ds = useDrive()
  const useShort = driveAvailable() && !!ds.folderId
  const [longUrl, setLongUrl] = useState('')
  const [short, setShort] = useState({ state: 'idle' }) // idle | making | ready | auth | error
  const [status, setStatus] = useState('')
  const [info, setInfo] = useState(null)
  const [mode, setMode] = useState(driveAvailable() ? 'private' : 'public')
  const [email, setEmail] = useState('')
  const [shares, setShares] = useState(() => readPrivate()[program.id] || [])
  const [priv, setPriv] = useState({ state: 'idle' }) // idle | working | done | auth | error
  const [busyEmail, setBusyEmail] = useState('')
  const [hash, setHash] = useState('')
  useEffect(() => {
    programFile(program)
      .text()
      .then((t) => setHash(hashOf(t)))
  }, [program])
  const saveShares = (list) => {
    setShares(list)
    localStorage.setItem(PRIVATE_KEY, JSON.stringify({ ...readPrivate(), [program.id]: list }))
  }
  const privFail = (e) => {
    if (e.code === 401) return setPriv({ state: 'auth' })
    setPriv({
      state: 'error',
      error:
        e.code === 'badEmail'
          ? tr('Google non accetta questo indirizzo: controlla l\'email dell\'atleta.', 'Google doesn\'t accept this address: check the athlete\'s email.')
          : navigator.onLine === false
            ? tr('Nessuna connessione: riprova quando sei online.', 'No connection: try again when you\'re online.')
            : tr('Condivisione su Drive non riuscita. Riprova.', 'Sharing on Drive failed. Try again.'),
    })
  }
  const privateUrl = (fileId) => shareUrl('p' + fileId)
  const shareTo = async () => {
    const to = email.trim().toLowerCase()
    if (!EMAIL_RE.test(to)) return setPriv({ state: 'error', error: tr('Scrivi un indirizzo email valido.', 'Enter a valid email address.') })
    const existing = shares.find((x) => x.email === to)
    if (existing) {
      if (existing.hash !== hash && !(await update(existing))) return
      return setPriv({ state: 'done', email: to, url: privateUrl(existing.fileId) })
    }
    setPriv({ state: 'working' })
    const file = programFile(program)
    const text = await file.text()
    try {
      const fileId = await sharePrivately({
        text,
        name: file.name.replace(/\.json$/, ' – Gym Bro.json'),
        email: to,
      })
      saveShares([...shares, { email: to, fileId, hash: hashOf(text), at: new Date().toISOString() }])
      setPriv({ state: 'done', email: to, url: privateUrl(fileId) })
      setEmail('')
    } catch (e) {
      privFail(e)
    }
  }
  const update = async (sh) => {
    setBusyEmail(sh.email)
    setPriv({ state: 'idle' })
    const text = await programFile(program).text()
    try {
      await updateSharedFile(sh.fileId, text)
      saveShares(shares.map((x) => (x.email === sh.email ? { ...x, hash: hashOf(text), at: new Date().toISOString() } : x)))
      setBusyEmail('')
      return true
    } catch (e) {
      if (e.code === 404) saveShares(shares.filter((x) => x.email !== sh.email)) // file cancellato su Drive
      privFail(e)
    }
    setBusyEmail('')
    return false
  }
  const unshare = async (sh) => {
    if (!confirm(tr('Rimuovere la condivisione con {0}? Non potrà più scaricare la scheda (quella già aggiunta nella sua app resta).', 'Remove the program from {0}? They won\'t be able to download it anymore (the copy already in their app stays).', [sh.email]))) return
    setBusyEmail(sh.email)
    try {
      await deleteSharedFile(sh.fileId)
      saveShares(shares.filter((x) => x.email !== sh.email))
    } catch (e) {
      privFail(e)
    }
    setBusyEmail('')
  }
  // Invito completo (testo professionale + link cliccabile), da mandare per mail o con un'altra app
  const invite = (url) => inviteText(program, coachName.trim(), url)
  const subject = tr('Il tuo programma "{0}" su Gym Bro', 'Your program "{0}" on Gym Bro', [program.name])
  const mailHref = (email, url) => `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(invite(url))}`
  const sendLink = async (url) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: subject, text: invite(url) })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    copyText(url)
  }

  useEffect(() => {
    encodeProgram(program).then((code) => setLongUrl(shareUrl(code)))
  }, [program])

  const text = tr('Ti condivido la mia scheda "{0}". Aprila con l\'app Gym Bro:', 'Here\'s my program "{0}". Open it with the Gym Bro app:', [program.name])

  // Link corto: la scheda va in un file pubblico nella cartella Gym Bro del tuo Drive, il link contiene solo il suo id
  const getShortUrl = async () => {
    if (short.state === 'ready') return short.url
    const file = programFile(program)
    const hash = hashOf(await file.text())
    const saved = readLinks()[program.id]
    let id = saved?.hash === hash ? saved.id : null
    if (!id) {
      setShort({ state: 'making' })
      try {
        id = (await uploadSharedFile(file)).id
      } catch (e) {
        if (e.code === 401) setShort({ state: 'auth' })
        else setShort({ state: 'error', error: navigator.onLine === false ? tr('Nessuna connessione: riprova quando sei online.', 'No connection: try again when you\'re online.') : tr('Non sono riuscito a creare il link corto. Riprova.', 'I couldn\'t create the short link. Try again.') })
        return null
      }
      localStorage.setItem(LINKS_KEY, JSON.stringify({ ...readLinks(), [program.id]: { id, hash } }))
    }
    const url = shareUrl('d' + id)
    setShort({ state: 'ready', url })
    return url
  }
  const linkToShare = async () => (useShort ? getShortUrl() : longUrl)

  const shareLink = async () => {
    const url = await linkToShare()
    if (!url) return
    if (navigator.share) {
      try {
        await navigator.share({ title: program.name, text, url })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    copyText(url)
  }
  const copy = async () => {
    const url = await linkToShare()
    if (url) copyText(url)
  }
  const copyText = async (url) => {
    try {
      await navigator.clipboard.writeText(url)
      setStatus(tr('Link copiato', 'Link copied'))
    } catch {
      setStatus(tr('Copia non riuscita: tieni premuto sul link qui sotto per copiarlo.', 'Copy failed: press and hold the link below to copy it.'))
    }
  }
  const shareFile = async () => {
    const file = programFile(program)
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: program.name })
        return
      } catch (e) {
        if (e.name === 'AbortError') return
      }
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000) // subito dopo il clic Safari può perdere il download
  }

  const exCount = program.days.reduce((n, d) => n + d.exercises.length, 0)
  const busy = short.state === 'making'
  const shownUrl = useShort ? short.url : longUrl

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose}>
        <div className="sheet" onClick={(e) => e.stopPropagation()}>
          <div className="grabber" />
          <div className="sheet-head">
            <h2 className="head-with-info">
              {tr('Condividi scheda', 'Share program')} <InfoBtn k="coachDrive" onInfo={setInfo} />
            </h2>
            <button className="icon-btn" onClick={onClose} aria-label={tr("Chiudi", 'Close')}>
              <X size={20} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
          <div className="card">
            <strong>{program.name}</strong>
            <span className="muted small">
              {program.days.length} {tr('giorni ·', 'days ·')} {exCount} {tr('esercizi', 'exercises')}
            </span>
            <span className="small share-note">
              <Lock size={14} strokeWidth={2.2} aria-hidden /> {tr('Condividi solo la struttura della scheda: giorni, esercizi, serie, reps, recuperi e note. Pesi, storico e profilo restano sul tuo telefono.', 'Share only the structure of the program: days, exercises, sets, reps, rest and notes. Weights, history and profile stay on your phone.')}
            </span>
          </div>
          {driveAvailable() && (
            <div className="segmented">
              <button className={mode === 'private' ? 'on' : ''} onClick={() => setMode('private')}>
                <UserCheck size={15} strokeWidth={2.2} aria-hidden /> {tr('Solo a una persona', 'One person only')}
              </button>
              <button className={mode === 'public' ? 'on' : ''} onClick={() => setMode('public')}>
                <Link2 size={15} strokeWidth={2.2} aria-hidden /> {tr('Link pubblico', 'Public link')}
              </button>
            </div>
          )}
          {mode === 'private' ? (
            <>
              {!ds.folderId ? (
                <div className="card hint-card">
                  <span className="small">{tr('Per condividere la scheda solo con il tuo atleta collega Google Drive: la scheda va nella tua cartella Gym Bro e la può aprire solo il suo account Google.', 'To share the program with your athlete only, connect Google Drive: the program goes in your Gym Bro folder and only their Google account can open it.')}</span>
                  <button className="btn small" onClick={() => startAuth({ type: 'connect', folderName: DEFAULT_FOLDER })}>
                    {tr('Collega Google Drive', 'Connect Google Drive')}
                  </button>
                </div>
              ) : (
                <>
                  <label className="field">
                    <span>{tr('Email Google dell\'atleta', 'Athlete\'s Google email')}</span>
                    <input type="email" inputMode="email" autoComplete="off" autoCapitalize="off" value={email} placeholder="nome@gmail.com" onChange={(e) => setEmail(e.target.value)} />
                  </label>
                  <button className="btn primary wide" disabled={priv.state === 'working' || !email.trim()} onClick={shareTo}>
                    <UserCheck size={17} strokeWidth={2.2} aria-hidden /> {priv.state === 'working' ? tr('Condivido…', 'Sharing…') : tr('Condividi in privato', 'Share privately')}
                  </button>
                  {priv.state === 'done' && (
                    <div className="card hint-card">
                      <strong>
                        <Check size={16} strokeWidth={2.6} aria-hidden /> {tr('Condivisa con {0}', 'Shared with {0}', [priv.email])}
                      </strong>
                      <span className="small">{tr('Ora mandagli l\'invito: contiene il link a Gym Bro, lo apre e approva la scheda una sola volta.', 'Now send them the invite: it contains the Gym Bro link, they open it and approve the program just once.')}</span>
                      {!coachName.trim() && <span className="muted small">{tr('Scrivi il tuo nome nel Profilo: compare nell\'invito come autore del programma.', 'Add your name in Profile: it appears in the invite as the author of the program.')}</span>}
                      <div className="row">
                        <a className="btn small primary" href={mailHref(priv.email, priv.url)}>
                          <Mail size={15} strokeWidth={2.2} aria-hidden /> {tr('Invia per mail', 'Send by email')}
                        </a>
                        <button className="btn small" onClick={() => sendLink(priv.url)}>
                          <Share size={15} strokeWidth={2.2} aria-hidden /> {tr('Altre app', 'Other apps')}
                        </button>
                      </div>
                    </div>
                  )}
                  {status && <p className="muted small">{status}</p>}
                  {priv.state === 'auth' && (
                    <div className="card hint-card">
                      <span className="small">{tr('L\'accesso a Google è scaduto: ricollegati e poi riprova.', 'Google access has expired: reconnect, then try again.')}</span>
                      <button className="btn small" onClick={() => startAuth({ type: 'sync' })}>
                        {tr('Ricollega Google', 'Reconnect Google')}
                      </button>
                    </div>
                  )}
                  {priv.error && <p className="error-text">{priv.error}</p>}
                  {shares.length > 0 && (
                    <>
                      <div className="eyebrow">{tr('Già condivisa con', 'Already shared with')}</div>
                      <div className="card private-shares">
                        {shares.map((sh) => (
                          <div key={sh.email} className="private-share">
                            <span className="small">
                              <b>{sh.email}</b>
                              <br />
                              <span className="muted">{sh.hash === hash ? tr('aggiornata', 'up to date') : tr('versione del {0}', 'version of {0}', [fmtDate(sh.at, { day: 'numeric', month: 'short' })])}</span>
                            </span>
                            {sh.hash !== hash && (
                              <button className="btn small" disabled={busyEmail === sh.email} onClick={() => update(sh)}>
                                <RefreshCw size={14} strokeWidth={2.2} aria-hidden /> {tr('Aggiorna', 'Update')}
                              </button>
                            )}
                            <a className="btn small" href={mailHref(sh.email, privateUrl(sh.fileId))}>
                              <Mail size={14} strokeWidth={2.2} aria-hidden /> {tr('Mail', 'Email')}
                            </a>
                            <button className="btn small" onClick={() => sendLink(privateUrl(sh.fileId))}>
                              <Share size={14} strokeWidth={2.2} aria-hidden /> {tr('Altre app', 'Other apps')}
                            </button>
                            <button className="btn small" disabled={busyEmail === sh.email} onClick={() => unshare(sh)}>
                              {tr('Rimuovi', 'Remove')}
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="muted small">{tr('Quando modifichi la scheda tocca Aggiorna: il file resta lo stesso, quindi l\'atleta non deve approvarla di nuovo. Per avere la nuova versione riapre il link.', 'When you edit the program tap Update: the file stays the same, so the athlete doesn\'t need to approve it again. To get the new version they open the link again.')}</p>
                    </>
                  )}
                  <p className="muted small share-short-note">
                    <ShieldCheck size={14} strokeWidth={2.2} aria-hidden />
                    {tr(' La scheda va nella cartella {0} del tuo Drive e la può aprire solo l\'account Google indicato. Nessun link pubblico.', ' The program goes in the {0} folder of your Drive and only the Google account you enter can open it. No public link.', [ds.folderName || 'Gym Bro'])}
                  </p>
                </>
              )}
            </>
          ) : (
            <>
          <button className="btn primary wide" disabled={busy || (!useShort && !longUrl)} onClick={shareLink}>
            <Share size={17} strokeWidth={2.2} aria-hidden /> {busy ? tr('Preparo il link…', 'Preparing the link…') : tr('Condividi link', 'Share link')}
          </button>
          <div className="row">
            <button className="btn grow" disabled={busy || (!useShort && !longUrl)} onClick={copy}>
              {tr('Copia link', 'Copy link')}
            </button>
            <button className="btn grow" onClick={shareFile}>
              {tr('Invia come file', 'Send as file')}
            </button>
          </div>
          {status && <p className="muted small">{status}</p>}
          {short.state === 'auth' && (
            <div className="card hint-card">
              <span className="small">{tr('L\'accesso a Google è scaduto: ricollegati e poi tocca di nuovo "Condividi link".', 'Google access has expired: reconnect, then tap "Share link" again.')}</span>
              <button className="btn small" onClick={() => startAuth({ type: 'sync' })}>
                {tr('Ricollega Google', 'Reconnect Google')}
              </button>
            </div>
          )}
          {short.error && <p className="error-text">{short.error}</p>}
          <p className="muted small share-short-note">
            <Link2 size={14} strokeWidth={2.2} aria-hidden />
            {useShort
              ? tr(' Link corto: la scheda viene salvata nella cartella {0} del tuo Google Drive, visibile solo a chi ha il link.', ' Short link: the program is saved in the {0} folder of your Google Drive, visible only to people with the link.', [ds.folderName || 'Gym Bro'])
              : driveAvailable()
                ? tr(' Collega Google Drive dal Profilo per avere un link corto al posto di quello lungo.', ' Connect Google Drive from Profile to get a short link instead of the long one.')
                : ''}
          </p>
          <p className="muted small">{tr('Chi lo riceve lo apre e tocca "Aggiungi ai miei programmi". Se usa l\'app dalla schermata Home, può anche incollare il link in Programmi → Importa.', 'The recipient opens it and taps "Add to my programs". If they use the app from the Home Screen, they can also paste the link in Programs → Import.')}</p>
          {shownUrl && <p className="share-url">{shownUrl}</p>}
            </>
          )}
        </div>
      </div>
      {info && <InfoSheet k={info} onClose={() => setInfo(null)} />}
    </>
  )
}
