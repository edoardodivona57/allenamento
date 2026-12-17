import { Dumbbell, ClipboardList, ChartLine, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useData, autoCloseIfIdle } from './store.js'
import Train from './screens/Train.jsx'
import Programs from './screens/Programs.jsx'
import ProgramEditor from './screens/ProgramEditor.jsx'
import Session from './screens/Session.jsx'
import History from './screens/History.jsx'
import WorkoutDetail from './screens/WorkoutDetail.jsx'
import Profile from './screens/Profile.jsx'
import Compare from './screens/Compare.jsx'
import ImportSheet from './screens/ImportSheet.jsx'

const TABS = [
  { id: 'train', icon: Dumbbell, label: 'Allenati' },
  { id: 'programs', icon: ClipboardList, label: 'Programmi' },
  { id: 'history', icon: ChartLine, label: 'Storico' },
  { id: 'profile', icon: UserRound, label: 'Profilo' },
]

export default function App() {
  const [data, setData] = useData()
  // view: { name, ...params }
  const [view, setView] = useState({ name: 'train' })
  // Orologio: ogni 30 s ridisegna i tempi e controlla l'inattività
  const [, setTick] = useState(0)
  const [autoClosed, setAutoClosed] = useState(null)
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
            ? 'Nessuna attività per 10 minuti: l\'ho salvato nello storico, con la fine all\'ultima serie.'
            : 'Nessuna attività per 10 minuti e nessuna serie fatta: non è stato salvato.'}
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

  // Import da link: #import=<codice>, oppure apertura manuale da Programmi
  const [importing, setImporting] = useState(() => {
    const m = window.location.hash.match(/import=([zj][A-Za-z0-9_-]+)/)
    return m ? { code: m[1] } : null
  })
  useEffect(() => {
    const onHash = () => {
      const m = window.location.hash.match(/import=([zj][A-Za-z0-9_-]+)/)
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
      content = <WorkoutDetail data={data} setData={setData} go={go} workoutId={view.workoutId} />
      break
    case 'compare':
      content = <Compare data={data} go={go} />
      break
    case 'profile':
      content = <Profile data={data} setData={setData} />
      break
    default:
      content = <Train data={data} setData={setData} go={go} />
  }

  const activeTab = { program: 'programs', compare: 'programs', workout: 'history' }[view.name] || view.name

  return (
    <div className="app">
      <main className="content">{content}</main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={activeTab === t.id ? 'tab active' : 'tab'} onClick={() => go(t.id)}>
            <span className="tab-icon"><t.icon size={22} strokeWidth={activeTab === t.id ? 2.4 : 1.9} aria-hidden /></span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {importSheet}
      {toast}
    </div>
  )
}
