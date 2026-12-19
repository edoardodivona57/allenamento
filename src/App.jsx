import { tr } from './i18n.js'
import { TrainIcon, ProgramsIcon, HistoryIcon, ProfileIcon } from './tabIcons.jsx'
import { useEffect, useState } from 'react'
import ErrorBoundary from './ErrorBoundary.jsx'
import { useData, useSaveFailed, autoBackupOn, autoCloseIfIdle, dataSignature, hasUserData, exportBackup } from './store.js'
import Train from './screens/Train.jsx'
import Programs from './screens/Programs.jsx'
import ProgramEditor from './screens/ProgramEditor.jsx'
import Session from './screens/Session.jsx'
import History from './screens/History.jsx'
import WorkoutDetail from './screens/WorkoutDetail.jsx'
import Profile from './screens/Profile.jsx'
import Settings from './screens/Settings.jsx'
import Compare from './screens/Compare.jsx'
import ImportSheet from './screens/ImportSheet.jsx'
import { watchUpdates, reloadApp } from './updates.js'
import { useRestTimer, useRestTimerTicker } from './restTimer.js'
import { restSoundOn, restSoundLoud } from './restSound.js'
import { restPushOn } from './restPush.js'
import { Timer } from 'lucide-react'
import WelcomeRestore from './screens/WelcomeRestore.jsx'
import { takeInitialIntent, driveConnected, useDrive } from './drive.js'
import { useDriveSync, runDriveIntent } from './driveSync.js'

const TABS = [
  { id: 'train', icon: TrainIcon, label: tr('Allenati', 'Train') },
  { id: 'programs', icon: ProgramsIcon, label: tr('Programmi', 'Programs') },
  { id: 'history', icon: HistoryIcon, label: tr('Storico', 'History') },
  { id: 'profile', icon: ProfileIcon, label: tr('Profilo', 'Profile') },
]

export default function App() {
  const [data, setData] = useData()
  const saveFailed = useSaveFailed()
  useRestTimerTicker({ soundOn: restSoundOn(data), loud: restSoundLoud(data), active: !!data.active, push: restPushOn(data) })
  const rest = useRestTimer()
  // view: { name, ...params }
  // Dopo un aggiornamento riapro la stessa schermata (salvata da reloadApp)
  const [view, setView] = useState(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem('gym-bro-view'))
      sessionStorage.removeItem('gym-bro-view')
      return v?.name ? v : { name: 'train' }
    } catch {
      return { name: 'train' }
    }
  })
  useEffect(() => {
    window.__gymBroView = view
  }, [view])
  // Google Drive: salvataggio automatico e azione da completare dopo il login Google
  useDriveSync(data)
  useEffect(() => {
    const intent = takeInitialIntent()
    // ritorno dall'accesso Google per approvare una scheda privata: riapro l'import
    if (intent?.type === 'approve') setImporting({ code: intent.code, afterAuth: true })
    else if (intent) setTimeout(() => runDriveIntent(intent, data, setData), 300)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Orologio: ogni 30 s ridisegna i tempi e controlla l'inattività
  const [, setTick] = useState(0)
  const [autoClosed, setAutoClosed] = useState(null)
  // Nuova versione pubblicata mentre l'app è in uso
  const [updateReady, setUpdateReady] = useState(false)
  useEffect(() => watchUpdates(() => setUpdateReady(true)), [])
  // Backup su Drive cambiato da un altro dispositivo: avviso ovunque, la scelta si fa in Impostazioni
  const ds = useDrive()
  const driveBar = (ds.status === 'conflict' || ds.status === 'otherAccount') && view.name !== 'settings' && (
    <div className="update-bar">
      <span className="small">
        <strong>{tr('Backup su Drive in pausa.', 'Drive backup paused.')}</strong>{' '}
        {ds.status === 'conflict' ? tr('Su Drive c\'è una versione salvata da un altro dispositivo.', 'There\'s a version on Drive saved from another device.') : tr('Sei collegato con un altro account Google.', 'You\'re signed in with another Google account.')}
      </span>
      <button className="btn small primary" onClick={() => go('settings')}>
        {tr('Scegli', 'Choose')}
      </button>
    </div>
  )
  const updateBar = updateReady && (
    <div className="update-bar">
      <span className="small">
        <strong>{tr('Nuova versione disponibile.', 'New version available.')}</strong> {tr('I tuoi dati restano salvati.', 'Your data stays saved.')}
      </span>
      <button className="btn small primary" onClick={reloadApp}>
        {tr('Aggiorna', 'Update')}
      </button>
    </div>
  )
  useEffect(() => {
    const check = () => {
      setTick((t) => t + 1)
      setData((d) => {
        const r = autoCloseIfIdle(d)
        if (!r) return d
        setAutoClosed({ workout: r.workout, saved: r.saved })
        return r.data
      })
    }
    check()
    const t = setInterval(check, 30000)
    const onVis = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [setData])
  const resumeAutoClosed = () => {
    const w = autoClosed.workout
    setData((d) => ({
      ...d,
      history: d.history.filter((h) => h.id !== w.id),
      active: { ...w, finishedAt: null, autoClosed: false, lastActivityAt: new Date().toISOString() },
    }))
    setAutoClosed(null)
    setView({ name: 'session' })
  }
  const toast = autoClosed && (
    <div className="toast">
      <div className="toast-text">
        <strong>{tr('Allenamento chiuso', 'Workout closed')}</strong>
        <span className="small">
          {autoClosed.saved
            ? tr('Nessuna attività per 10 minuti: l\'ho salvato nello storico, con la fine all\'ultima attività.', 'No activity for 10 minutes: I saved it to your history, ending at the last activity.')
            : tr('Nessuna attività per 10 minuti e nessun dato inserito: non è stato salvato.', 'No activity for 10 minutes and no data entered: it was not saved.')}
        </span>
      </div>
      <div className="toast-actions">
        <button className="btn small primary" onClick={resumeAutoClosed}>
          {tr('Riprendi', 'Resume')}
        </button>
        <button className="btn small ghost" onClick={() => setAutoClosed(null)}>
          {tr('OK', 'OK')}
        </button>
      </div>
    </div>
  )

  // Richiesta di backup dopo modifiche a programmi, mesocicli, profilo o misure
  // (solo nelle schermate principali e dopo qualche secondo senza modifiche)
  const sig = dataSignature(data)
  const [settledSig, setSettledSig] = useState(sig)
  useEffect(() => {
    const t = setTimeout(() => setSettledSig(sig), 2500)
    return () => clearTimeout(t)
  }, [sig])
  const st = data.settings || {}
  const snoozed = st.backupPromptSnooze && st.backupPromptSnooze.sig === sig
  const askBackup =
    !autoClosed &&
    settledSig === sig &&
    ['train', 'programs', 'history', 'profile'].includes(view.name) &&
    hasUserData(data) &&
    !autoBackupOn(data) &&
    !driveConnected() &&
    st.backupSig !== sig &&
    !snoozed
  const backupToast = askBackup && (
    <div className="toast backup-toast">
      <div className="toast-text">
        <strong>{tr('Salva un backup delle modifiche', 'Back up your changes')}</strong>
        <span className="small">
          {tr('Hai modificato programmi, profilo o misure dopo l\'ultimo backup. Scarica una copia sul telefono, così puoi ripristinarla se cambi dispositivo o cancelli i dati di Safari.', 'You changed programs, profile or measurements since the last backup. Download a copy to your phone so you can restore it if you switch devices or clear Safari data.')}
        </span>
      </div>
      <div className="toast-actions">
        <button
          className="btn small ghost"
          onClick={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), backupPromptSnooze: { sig } } }))}
        >
          {tr('Più tardi', 'Later')}
        </button>
        <button className="btn small primary" onClick={() => exportBackup(data, setData)}>
          {tr('Scarica backup', 'Download backup')}
        </button>
      </div>
    </div>
  )

  // Import da link: #import=<codice>, oppure apertura manuale da Programmi
  const [importing, setImporting] = useState(() => {
    const m = window.location.hash.match(/import=([zjdp][A-Za-z0-9_-]+)/)
    return m ? { code: m[1] } : null
  })
  useEffect(() => {
    const onHash = () => {
      const m = window.location.hash.match(/import=([zjdp][A-Za-z0-9_-]+)/)
      if (m) setImporting({ code: m[1] })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const closeImport = () => {
    setImporting(null)
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
  }
  const importSheet = importing && (
    <ImportSheet
      data={data}
      setData={setData}
      initialCode={importing.code}
      afterAuth={importing.afterAuth}
      onClose={closeImport}
      onImported={(p) => {
        closeImport()
        go('program', { programId: p.id })
      }}
    />
  )

  // Primo avvio con memoria vuota (nuova icona sulla Home, Safari, dati cancellati): propongo il ripristino
  const welcome = data.settings?.welcomePending && (
    <WelcomeRestore
      data={data}
      setData={setData}
      onClose={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), welcomePending: false } }))}
    />
  )

  const go = (name, params = {}) => {
    setView({ name, ...params })
    window.scrollTo(0, 0)
  }
  // Una schermata in errore non blocca il resto: cambiando schermata la rete di sicurezza si azzera
  const boundaryKey = JSON.stringify(view)
  const saveBar = saveFailed && (
    <div className="update-bar save-error" role="alert">
      <span className="small">
        <strong>{tr('Memoria del telefono piena.', 'Phone storage is full.')}</strong>{' '}
        {tr('Le ultime modifiche non sono salvate: libera spazio o togli la foto del profilo.', 'Your latest changes aren\'t saved: free up space or remove the profile photo.')}
      </span>
    </div>
  )

  if (view.name === 'session' && data.active) {
    return (
      <>
        <ErrorBoundary key={boundaryKey} onHome={() => go('train')}>
          <Session data={data} setData={setData} go={go} />
        </ErrorBoundary>
        {saveBar}
        {importSheet}
        {toast}
        {updateBar}
        {welcome}
      </>
    )
  }

  let content
  switch (view.name) {
    case 'programs':
      content = <Programs data={data} setData={setData} go={go} onImport={() => setImporting({ code: null })} />
      break
    case 'program':
      content = <ProgramEditor data={data} setData={setData} go={go} programId={view.programId} />
      break
    case 'history':
      content = <History key={view.tab || 'list'} data={data} setData={setData} go={go} initial={view} />
      break
    case 'workout':
      content = <WorkoutDetail data={data} setData={setData} go={go} workoutId={view.workoutId} back={view.back} />
      break
    case 'compare':
      content = <Compare data={data} go={go} />
      break
    case 'recap':
      content = <History key="analysis" data={data} setData={setData} go={go} initial={{ ...view, tab: 'analysis' }} />
      break
    case 'profile':
      content = <Profile data={data} setData={setData} go={go} />
      break
    case 'settings':
      content = <Settings data={data} setData={setData} onBack={() => go('profile')} />
      break
    default:
      content = <Train data={data} setData={setData} go={go} />
  }

  const activeTab = { program: 'programs', compare: 'programs', workout: view.back?.name === 'train' ? 'train' : 'history', recap: 'history', settings: 'profile' }[view.name] || view.name

  return (
    <div className="app">
      <main className="content">
        <ErrorBoundary key={boundaryKey} onHome={() => go('train')}>{content}</ErrorBoundary>
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={activeTab === t.id ? 'tab active' : 'tab'} onClick={() => go(t.id)}>
            <span className="tab-icon"><t.icon /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {rest.running && data.active && (
        <button className="rest-pill" onClick={() => go('session')}>
          <Timer size={16} strokeWidth={2.4} aria-hidden />
          <span>{tr('Recupero', 'Rest')}</span>
          <b>{Math.floor(rest.left / 60)}:{String(rest.left % 60).padStart(2, '0')}</b>
        </button>
      )}
      {importSheet}
      {toast}
      {updateBar || driveBar}
      {saveBar}
      {welcome}
      {backupToast}
    </div>
  )
}
