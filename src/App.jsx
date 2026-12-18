import { TrainIcon, ProgramsIcon, HistoryIcon, ProfileIcon } from './tabIcons.jsx'
import { useEffect, useState } from 'react'
import { useData, autoBackupOn, autoCloseIfIdle, dataSignature, hasUserData, exportBackup } from './store.js'
import Train from './screens/Train.jsx'
import Programs from './screens/Programs.jsx'
import ProgramEditor from './screens/ProgramEditor.jsx'
import Session from './screens/Session.jsx'
import History from './screens/History.jsx'
import WorkoutDetail from './screens/WorkoutDetail.jsx'
import Profile from './screens/Profile.jsx'
import Settings from './screens/Settings.jsx'
import { prefsOf, setPrefs } from './i18n.js'
import Compare from './screens/Compare.jsx'
import Recap from './screens/Recap.jsx'
import ImportSheet from './screens/ImportSheet.jsx'
import { watchUpdates, reloadApp } from './updates.js'
import WelcomeRestore from './screens/WelcomeRestore.jsx'
import { takeInitialIntent, driveConnected } from './drive.js'
import { useDriveSync, runDriveIntent } from './driveSync.js'

const TABS = [
  { id: 'train', icon: TrainIcon, label: 'Allenati' },
  { id: 'programs', icon: ProgramsIcon, label: 'Programmi' },
  { id: 'history', icon: HistoryIcon, label: 'Storico' },
  { id: 'profile', icon: ProfileIcon, label: 'Profilo' },
]

export default function App() {
  const [data, setData] = useData()
  setPrefs(prefsOf(data))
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
    if (intent) setTimeout(() => runDriveIntent(intent, data, setData), 300)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Orologio: ogni 30 s ridisegna i tempi e controlla l'inattività
  const [, setTick] = useState(0)
  const [autoClosed, setAutoClosed] = useState(null)
  // Nuova versione pubblicata mentre l'app è in uso
  const [updateReady, setUpdateReady] = useState(false)
  useEffect(() => watchUpdates(() => setUpdateReady(true)), [])
  const updateBar = updateReady && (
    <div className="update-bar">
      <span className="small">
        <strong>Nuova versione disponibile.</strong> I tuoi dati restano salvati.
      </span>
      <button className="btn small primary" onClick={reloadApp}>
        Aggiorna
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
        <strong>Allenamento chiuso</strong>
        <span className="small">
          {autoClosed.saved
            ? 'Nessuna attività per 10 minuti: l\'ho salvato nello storico, con la fine all\'ultima attività.'
            : 'Nessuna attività per 10 minuti e nessun dato inserito: non è stato salvato.'}
        </span>
      </div>
      <div className="toast-actions">
        <button className="btn small primary" onClick={resumeAutoClosed}>
          Riprendi
        </button>
        <button className="btn small ghost" onClick={() => setAutoClosed(null)}>
          OK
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
        <strong>Salva un backup delle modifiche</strong>
        <span className="small">
          Hai modificato programmi, profilo o misure dopo l'ultimo backup. Scarica una copia sul telefono, così puoi
          ripristinarla se cambi dispositivo o cancelli i dati di Safari.
        </span>
      </div>
      <div className="toast-actions">
        <button
          className="btn small ghost"
          onClick={() => setData((d) => ({ ...d, settings: { ...(d.settings || {}), backupPromptSnooze: { sig } } }))}
        >
          Più tardi
        </button>
        <button className="btn small primary" onClick={() => exportBackup(data, setData)}>
          Scarica backup
        </button>
      </div>
    </div>
  )

  // Import da link: #import=<codice>, oppure apertura manuale da Programmi
  const [importing, setImporting] = useState(() => {
    const m = window.location.hash.match(/import=([zjd][A-Za-z0-9_-]+)/)
    return m ? { code: m[1] } : null
  })
  useEffect(() => {
    const onHash = () => {
      const m = window.location.hash.match(/import=([zjd][A-Za-z0-9_-]+)/)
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

  if (view.name === 'session' && data.active) {
    return (
      <>
        <Session data={data} setData={setData} go={go} />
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
      content = <History data={data} setData={setData} go={go} />
      break
    case 'workout':
      content = <WorkoutDetail data={data} setData={setData} go={go} workoutId={view.workoutId} back={view.back} />
      break
    case 'compare':
      content = <Compare data={data} go={go} />
      break
    case 'recap':
      content = <Recap data={data} go={go} initial={view} />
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

  const activeTab = { program: 'programs', compare: 'programs', workout: view.back?.name === 'train' || view.back?.name === 'recap' ? 'train' : 'history', recap: 'train', settings: 'profile' }[view.name] || view.name

  return (
    <div className="app">
      <main className="content">{content}</main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={activeTab === t.id ? 'tab active' : 'tab'} onClick={() => go(t.id)}>
            <span className="tab-icon"><t.icon /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {importSheet}
      {toast}
      {updateBar}
      {welcome}
      {backupToast}
    </div>
  )
}
