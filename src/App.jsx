import { useState } from 'react'
import { useData } from './store.js'
import Train from './screens/Train.jsx'
import Programs from './screens/Programs.jsx'
import ProgramEditor from './screens/ProgramEditor.jsx'
import Session from './screens/Session.jsx'
import History from './screens/History.jsx'
import WorkoutDetail from './screens/WorkoutDetail.jsx'
import Profile from './screens/Profile.jsx'
import Compare from './screens/Compare.jsx'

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
  const go = (name, params = {}) => {
    setView({ name, ...params })
    window.scrollTo(0, 0)
  }

  if (view.name === 'session' && data.active) {
    return <Session data={data} setData={setData} go={go} />
  }

  let content
  switch (view.name) {
    case 'programs':
      content = <Programs data={data} setData={setData} go={go} />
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
    </div>
  )
}
