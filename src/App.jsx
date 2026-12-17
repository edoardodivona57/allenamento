import { useEffect, useState } from 'react'
import { useData } from './store.js'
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
  { id: 'train', icon: '🏋️', label: 'Allenati' },
  { id: 'programs', icon: '📋', label: 'Programmi' },
  { id: 'history', icon: '📈', label: 'Storico' },
  { id: 'profile', icon: '👤', label: 'Profilo' },
]

export default function App() {
  const [data, setData] = useData()
  // view: { name, ...params }
  const [view, setView] = useState({ name: 'train' })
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
            <span className="tab-icon">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {importSheet}
    </div>
  )
}
